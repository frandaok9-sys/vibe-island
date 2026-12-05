//! A deliberately small HTTP/1.1 listener on 127.0.0.1: one request per connection, bounded
//! sizes and short timeouts. Anything a web page could send (an Origin header, a foreign Host)
//! is refused, and every write needs the token, so only local tools the user set up get through.
use crate::Event;
use fly_island_plugin_sdk::{json, Value};
use std::{collections::HashMap, io::{Read, Write}, net::{TcpListener, TcpStream}, sync::mpsc::Sender, time::Duration};

const MAX_HEAD: usize = 16 * 1024;
const MAX_BODY: usize = 64 * 1024;

pub struct Request {
    pub method: String,
    pub path: String,
    pub query: HashMap<String, String>,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
}

pub struct Incoming {
    pub title: String,
    pub body: String,
    pub app: String,
    pub url: Option<String>,
}

pub struct TaskUpdate {
    pub id: String,
    pub title: String,
    pub status: String,
    pub failed: bool,
    pub cwd: Option<String>,
    pub url: Option<String>,
    pub notify: Option<bool>,
}

pub fn serve(listener: TcpListener, port: u16, token: String, tx: Sender<Event>) {
    for stream in listener.incoming() {
        let Ok(mut stream) = stream else { continue };
        let _ = stream.set_read_timeout(Some(Duration::from_secs(3)));
        let _ = stream.set_write_timeout(Some(Duration::from_secs(3)));
        let (code, body) = match read_request(&mut stream) {
            Ok(request) => route(&request, port, &token, &tx),
            Err(code) => (code, json!({"ok": false, "error": "bad request"})),
        };
        respond(&mut stream, code, &body);
    }
}

fn read_request(stream: &mut TcpStream) -> Result<Request, u16> {
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 4096];
    let head_end = loop {
        if let Some(pos) = find(&buf, b"\r\n\r\n") { break pos; }
        if buf.len() > MAX_HEAD { return Err(431); }
        let n = stream.read(&mut chunk).map_err(|_| 408u16)?;
        if n == 0 { return Err(400); }
        buf.extend_from_slice(&chunk[..n]);
    };
    let head = std::str::from_utf8(&buf[..head_end]).map_err(|_| 400u16)?;
    let mut lines = head.split("\r\n");
    let mut first = lines.next().unwrap_or_default().split(' ');
    let method = first.next().unwrap_or_default().to_ascii_uppercase();
    let target = first.next().unwrap_or_default();
    let (path, query) = match target.split_once('?') {
        Some((path, query)) => (path.to_owned(), parse_query(query)),
        None => (target.to_owned(), HashMap::new()),
    };
    let headers: HashMap<String, String> = lines
        .filter_map(|line| line.split_once(':'))
        .map(|(k, v)| (k.trim().to_ascii_lowercase(), v.trim().to_owned()))
        .collect();
    let length: usize = headers.get("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
    if length > MAX_BODY { return Err(413); }
    let mut body = buf[head_end + 4..].to_vec();
    while body.len() < length {
        let n = stream.read(&mut chunk).map_err(|_| 408u16)?;
        if n == 0 { break; }
        body.extend_from_slice(&chunk[..n]);
    }
    body.truncate(length);
    Ok(Request { method, path, query, headers, body })
}

fn route(req: &Request, port: u16, token: &str, tx: &Sender<Event>) -> (u16, Value) {
    let path = req.path.trim_end_matches('/');
    if req.method == "GET" && (path.is_empty() || path == "/health") {
        return (200, json!({"ok": true, "name": "island-webhook", "version": env!("CARGO_PKG_VERSION")}));
    }
    // DNS rebinding sends a foreign Host; a browser page always sends Origin on a POST.
    let host_ok = req.headers.get("host").is_some_and(|h| {
        [format!("127.0.0.1:{port}"), format!("localhost:{port}"), format!("[::1]:{port}")].iter().any(|ok| h.eq_ignore_ascii_case(ok))
    });
    if !host_ok || req.headers.contains_key("origin") {
        return (403, json!({"ok": false, "error": "forbidden"}));
    }
    if !authorized(req, token) { return (401, json!({"ok": false, "error": "missing or wrong token"})); }
    if req.method != "POST" { return (405, json!({"ok": false, "error": "use POST"})); }
    let fields = fields(req);
    let text = |key: &str| fields.get(key).and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty()).map(str::to_owned);
    let url = text("url").filter(|u| u.starts_with("https://") || u.starts_with("http://"));
    let event = match path {
        "/notify" => {
            let title = text("title");
            let body = text("body").or_else(|| text("message")).or_else(|| text("text"));
            if title.is_none() && body.is_none() { return (400, json!({"ok": false, "error": "send a title or a body"})); }
            let app = text("app").or_else(|| text("source")).unwrap_or_else(|| "Webhook".into());
            Event::Notify(Incoming { title: title.unwrap_or_else(|| app.clone()), body: body.unwrap_or_default(), app, url })
        }
        "/task" => {
            let Some(title) = text("title").or_else(|| text("id")) else { return (400, json!({"ok": false, "error": "send a title"})) };
            let raw = text("status").unwrap_or_else(|| "running".into()).to_ascii_lowercase();
            let failed = matches!(raw.as_str(), "failed" | "fail" | "error" | "errored");
            let status = match raw.as_str() {
                "waiting" | "input" | "blocked" => "waiting",
                "running" | "start" | "started" | "progress" => "running",
                _ => "completed",
            };
            Event::Task(TaskUpdate {
                id: text("id").unwrap_or_else(|| slug(&title)),
                title,
                status: status.into(),
                failed,
                cwd: text("cwd"),
                url,
                notify: fields.get("notify").and_then(Value::as_bool),
            })
        }
        "/clear" => Event::Clear,
        _ => return (404, json!({"ok": false, "error": "unknown path; use /notify, /task or /clear"})),
    };
    if tx.send(event).is_err() { return (503, json!({"ok": false, "error": "island is closing"})); }
    (200, json!({"ok": true}))
}

fn authorized(req: &Request, token: &str) -> bool {
    let given = req.headers.get("x-island-token").cloned()
        .or_else(|| req.headers.get("authorization").and_then(|v| v.strip_prefix("Bearer ").map(str::to_owned)))
        .or_else(|| req.query.get("token").cloned())
        .unwrap_or_default();
    given.len() == token.len() && given.bytes().zip(token.bytes()).fold(0u8, |acc, (a, b)| acc | (a ^ b)) == 0
}

/// A JSON object body, or plain text as the body; query parameters fill in what is missing.
fn fields(req: &Request) -> serde_json::Map<String, Value> {
    let raw = String::from_utf8_lossy(&req.body);
    let mut map = match serde_json::from_str::<Value>(&raw) {
        Ok(Value::Object(map)) => map,
        _ if !raw.trim().is_empty() => [("body".to_owned(), Value::String(raw.into_owned()))].into_iter().collect(),
        _ => serde_json::Map::new(),
    };
    for (k, v) in &req.query {
        if k != "token" { map.entry(k.clone()).or_insert_with(|| Value::String(v.clone())); }
    }
    map
}

fn respond(stream: &mut TcpStream, code: u16, body: &Value) {
    let reason = match code { 200 => "OK", 400 => "Bad Request", 401 => "Unauthorized", 403 => "Forbidden", 404 => "Not Found",
        405 => "Method Not Allowed", 408 => "Request Timeout", 413 => "Payload Too Large", 431 => "Headers Too Large", _ => "Error" };
    let text = body.to_string();
    let _ = write!(stream, "HTTP/1.1 {code} {reason}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}", text.len());
    let _ = stream.flush();
}

fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|w| w == needle)
}

fn parse_query(query: &str) -> HashMap<String, String> {
    query.split('&').filter_map(|pair| {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        (!k.is_empty()).then(|| (decode(k), decode(v)))
    }).collect()
}

fn decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => out.push(b' '),
            b'%' if i + 2 < bytes.len() => {
                match u8::from_str_radix(std::str::from_utf8(&bytes[i + 1..i + 3]).unwrap_or("zz"), 16) {
                    Ok(b) => { out.push(b); i += 2; }
                    Err(_) => out.push(b'%'),
                }
            }
            b => out.push(b),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

pub fn slug(text: &str) -> String {
    let s: String = text.to_lowercase().chars().map(|c| if c.is_alphanumeric() { c } else { '-' }).collect();
    let s = s.split('-').filter(|p| !p.is_empty()).collect::<Vec<_>>().join("-");
    if s.is_empty() { "task".into() } else { s.chars().take(60).collect() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_query_values() {
        let q = parse_query("title=Build+OK&body=100%25%20verde&bad=%zz&token=abc");
        assert_eq!(q["title"], "Build OK");
        assert_eq!(q["body"], "100% verde");
        assert_eq!(q["bad"], "%zz");
    }

    #[test]
    fn slugs_titles() {
        assert_eq!(slug("npm run build"), "npm-run-build");
        assert_eq!(slug("¡¡¡"), "task");
    }
}
