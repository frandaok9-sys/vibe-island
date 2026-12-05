//! Island Webhook: local scripts, builds and automations push notifications and tasks to the
//! island through http://127.0.0.1:<port>. Speaks the island's plugin protocol (JSON-RPC over
//! stdio) directly instead of the SDK's polling loop, so a webhook shows up the moment it lands.
mod files;
mod http;

use fly_island_plugin_sdk::{json, now, send, Value};
use http::{Incoming, TaskUpdate};
use std::{collections::{HashMap, VecDeque}, io::BufRead, net::TcpListener, sync::mpsc};

const MAX_NOTES: usize = 50;
const MAX_TASKS: usize = 30;
const DEFAULT_PORT: u16 = 47321;

pub enum Event {
    Rpc(String),
    Eof,
    Notify(Incoming),
    Task(TaskUpdate),
    Clear,
}

struct Task { id: String, title: String, status: String, cwd: Option<String>, updated: i64, url: Option<String> }

#[derive(Default)]
struct State {
    notes: VecDeque<Value>,
    tasks: Vec<Task>,
    urls: HashMap<String, String>,
    seq: u64,
    task_alerts: bool,
    address: String,
}

impl State {
    fn note(&mut self, app: &str, title: &str, body: &str, url: Option<String>) {
        self.seq += 1;
        let received = now();
        let id = format!("{received}-{}", self.seq);
        let action = url.map(|u| {
            let key = format!("open:{id}");
            self.urls.insert(key.clone(), u);
            key
        });
        self.notes.push_front(json!({
            "id": id, "sourceId": http::slug(app), "appName": clip(app, 60), "icon": "plugin",
            "title": clip(title, 200), "body": clip(body, 1000), "receivedAt": received, "action": action,
        }));
        while self.notes.len() > MAX_NOTES {
            if let Some(old) = self.notes.pop_back() {
                if let Some(key) = old["action"].as_str() { self.urls.remove(key); }
            }
        }
    }

    fn task(&mut self, update: TaskUpdate) {
        let previous = self.tasks.iter().position(|t| t.id == update.id).map(|i| self.tasks.remove(i));
        let finished = update.status == "completed" && previous.as_ref().is_none_or(|p| p.status != "completed");
        if finished && update.notify.unwrap_or(self.task_alerts) {
            let (title, body) = if update.failed { (format!("❌ Falló: {}", update.title), "La tarea terminó con error") }
                else { (format!("✅ Listo: {}", update.title), "La tarea terminó") };
            self.note("Tareas", &title, body, update.url.clone());
        }
        if let Some(url) = &update.url { self.urls.insert(format!("open:task:{}", update.id), url.clone()); }
        self.tasks.insert(0, Task {
            id: update.id, title: clip(&update.title, 200), status: update.status,
            cwd: update.cwd.map(|c| clip(&c, 400)), updated: now(), url: update.url,
        });
        self.tasks.truncate(MAX_TASKS);
        let tasks = &self.tasks;
        self.urls.retain(|key, _| key.strip_prefix("open:task:").is_none_or(|id| tasks.iter().any(|t| t.id == id && t.url.is_some())));
    }

    fn snapshot(&self) -> Value {
        let sessions: Vec<Value> = self.tasks.iter().map(|t| json!({
            "id": t.id, "title": t.title, "cwd": t.cwd, "status": t.status, "updatedAt": t.updated,
            "action": t.url.as_ref().map(|_| format!("open:task:{}", t.id)),
        })).collect();
        json!({"quota": [], "sessions": sessions, "notifications": self.notes})
    }

    fn clear(&mut self) {
        self.notes.clear();
        self.tasks.clear();
        self.urls.clear();
    }
}

fn clip(text: &str, max_chars: usize) -> String {
    text.replace('\0', "").chars().take(max_chars).collect()
}

fn publish(state: &State) {
    let _ = send(json!({"jsonrpc": "2.0", "method": "publish", "params": state.snapshot()}));
}

fn start_server(settings: &Value, state: &mut State, tx: mpsc::Sender<Event>) {
    let port = settings["port"].as_str().and_then(|p| p.parse::<u16>().ok())
        .or_else(|| settings["port"].as_u64().and_then(|p| u16::try_from(p).ok()))
        .filter(|p| *p >= 1024).unwrap_or(DEFAULT_PORT);
    let token = files::resolve_token(settings["token"].as_str().unwrap_or_default());
    state.task_alerts = settings["task_alerts"].as_bool().unwrap_or(true);
    state.address = format!("http://127.0.0.1:{port}");
    if let Err(err) = files::write_config(port, &token) {
        eprintln!("island-webhook: could not write config: {err}");
    }
    match TcpListener::bind(("127.0.0.1", port)) {
        Ok(listener) => { std::thread::spawn(move || http::serve(listener, port, token, tx)); }
        Err(err) => {
            eprintln!("island-webhook: port {port} unavailable: {err}");
            state.note("Webhook", "No pude abrir el puerto", &format!("El puerto {port} está ocupado. Cambialo en Ajustes → Webhook local."), None);
        }
    }
}

fn reply(id: &Value, result: Result<Value, String>) {
    let _ = send(match result {
        Ok(result) => json!({"jsonrpc": "2.0", "id": id, "result": result}),
        Err(message) => json!({"jsonrpc": "2.0", "id": id, "error": {"code": -32000, "message": message}}),
    });
}

fn action(state: &mut State, id: &str) -> Result<Value, String> {
    match id {
        "test" => {
            let body = format!("Escucho en {}. Probá: island \"Build listo\"", state.address);
            state.note("Webhook", "👋 Aviso de prueba", &body, None);
        }
        "clear" => state.clear(),
        "show-config" => files::shell_open(&files::config_path().display().to_string())?,
        other => {
            let url = state.urls.get(other).cloned().ok_or("Unknown action")?;
            files::shell_open(&url)?;
        }
    }
    Ok(json!(true))
}

fn main() {
    let (tx, rx) = mpsc::channel::<Event>();
    let stdin_tx = tx.clone();
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines() {
            let Ok(line) = line else { break };
            if line.len() > 256 * 1024 || stdin_tx.send(Event::Rpc(line)).is_err() { break; }
        }
        let _ = stdin_tx.send(Event::Eof);
    });
    let mut state = State { task_alerts: true, ..State::default() };
    let mut ready = false;
    while let Ok(event) = rx.recv() {
        let changed = match event {
            Event::Eof => return,
            Event::Rpc(line) => {
                let Ok(msg) = serde_json::from_str::<Value>(&line) else { std::process::exit(1) };
                let id = msg["id"].clone();
                match msg["method"].as_str() {
                    Some("shutdown") => return,
                    Some("initialize") if !ready && msg["params"]["apiVersion"] == 1 => {
                        start_server(&msg["params"]["settings"], &mut state, tx.clone());
                        reply(&id, Ok(json!({"apiVersion": 1})));
                        ready = true;
                        true
                    }
                    Some("action") if ready => {
                        let result = action(&mut state, msg["params"]["id"].as_str().unwrap_or_default());
                        reply(&id, result);
                        true
                    }
                    _ if !id.is_null() => {
                        let _ = send(json!({"jsonrpc": "2.0", "id": id, "error": {"code": -32601, "message": "Unknown method"}}));
                        false
                    }
                    _ => false,
                }
            }
            Event::Notify(n) => { state.note(&n.app, &n.title, &n.body, n.url); true }
            Event::Task(t) => { state.task(t); true }
            Event::Clear => { state.clear(); true }
        };
        if ready && changed { publish(&state); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn task(id: &str, status: &str, failed: bool) -> TaskUpdate {
        TaskUpdate { id: id.into(), title: id.into(), status: status.into(), failed, cwd: None, url: Some("https://example.com".into()), notify: None }
    }

    #[test]
    fn a_finished_task_alerts_once_and_keeps_its_link() {
        let mut state = State { task_alerts: true, ..State::default() };
        state.task(task("build", "running", false));
        assert!(state.notes.is_empty());
        state.task(task("build", "completed", true));
        state.task(task("build", "completed", true));
        assert_eq!(state.notes.len(), 1);
        assert!(state.notes[0]["title"].as_str().unwrap().contains("Falló"));
        let snap = state.snapshot();
        assert_eq!(snap["sessions"].as_array().unwrap().len(), 1);
        assert_eq!(snap["sessions"][0]["action"], "open:task:build");
        assert!(state.urls.contains_key("open:task:build"));
    }

    #[test]
    fn notes_are_bounded_and_drop_their_links() {
        let mut state = State::default();
        for i in 0..(MAX_NOTES + 5) { state.note("ci", &format!("n{i}"), "", Some("https://x.dev".into())); }
        assert_eq!(state.notes.len(), MAX_NOTES);
        assert_eq!(state.urls.len(), MAX_NOTES);
        let first = state.notes[0]["receivedAt"].as_i64().unwrap();
        assert_eq!(state.snapshot()["notifications"][0]["receivedAt"].as_i64().unwrap(), first);
    }
}
