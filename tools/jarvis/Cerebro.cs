// Vibe Island: Jarvis. El "pensamiento" lo hace tu propio Claude: Claude Code (la misma cuenta que la
// app de escritorio) en modo de una sola respuesta, con un sistema corto, sin servidores MCP ni skills
// y solo la herramienta Read, para gastar pocos tokens. Corre en su propia carpeta, así "Jarvis,
// seguí" continúa la charla de Jarvis y nunca toca la sesión en la que estás programando.
// También: la isla (webhook local), la ventana de Claude ("llevalo al chat") y la configuración.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

static class Cerebro {
  const string Sistema =
    "Sos Jarvis, el asistente de voz de la PC de quien te habla. Respondé en español rioplatense, en una a tres " +
    "oraciones cortas, sin markdown, listas ni código, porque tu respuesta se lee en voz alta. Si te pasan una " +
    "captura, mirala con Read. Si contestar bien necesita mucho más, decilo en una oración y sugerí llevarlo al chat de Claude.";

  public class Respuesta { public string Texto = ""; public bool Error; public string Uso; }

  /// <summary>claude.exe: el de la configuración, el del PATH o el que trae la app de Claude (el más nuevo).</summary>
  public static string Ruta() {
    var c = Jarvis.C.Claude;
    if (!string.IsNullOrEmpty(c) && File.Exists(Environment.ExpandEnvironmentVariables(c))) return Environment.ExpandEnvironmentVariables(c);
    var lugares = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';').Where(d => d.Trim() != "").ToList();
    lugares.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".local", "bin"));
    foreach (var d in lugares) {
      try { var f = Path.Combine(d.Trim(), "claude.exe"); if (File.Exists(f)) return f; } catch { }
    }
    var datos = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Claude-Data");
    if (!Directory.Exists(datos)) return null;
    return Directory.GetDirectories(datos, "claude_*")
      .Select(d => Path.Combine(d, "claude-code")).Where(Directory.Exists)
      .SelectMany(Directory.GetDirectories)
      .OrderByDescending(v => { Version n; return Version.TryParse(Path.GetFileName(v), out n) ? n : new Version(0, 0); })
      .Select(v => Directory.GetFiles(v, "claude.exe", SearchOption.AllDirectories).FirstOrDefault())
      .FirstOrDefault(f => f != null);
  }

  public static Respuesta Preguntar(Pedido p) {
    var exe = Ruta();
    if (exe == null) return new Respuesta { Error = true, Texto = "No encontré Claude Code en esta PC." };
    var args = new List<string> {
      "-p", "--output-format", "json", "--model", p.AFondo ? Jarvis.C.ModeloAFondo : Jarvis.C.Modelo,
      "--system-prompt", Sistema, "--tools", "Read", "--allowedTools", "Read",
      "--strict-mcp-config", "--disable-slash-commands",
      // Sin la configuración del usuario: sus hooks son los de la isla, y cada respuesta de Jarvis
      // dejaría el punto en amarillo ("respondió, sin mirar") sin ventana a la que volver.
      "--setting-sources", "project,local",
    };
    if (p.Seguir) args.Add("--continue");
    var salida = Correr(exe, args, p.Mensaje(), 180000);
    if (salida == null) return new Respuesta { Error = true, Texto = "Claude tardó demasiado y lo corté." };
    return Leer(salida);
  }

  static Respuesta Leer(string salida) {
    Dictionary<string, object> d;
    try { d = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(salida.Trim()); }
    catch { return new Respuesta { Error = true, Texto = "Claude no contestó bien: " + Jarvis.Recortar(salida.Trim(), 160) }; }
    var r = new Respuesta { Texto = Texto(d, "result") };
    r.Error = d.ContainsKey("is_error") && d["is_error"] is bool && (bool)d["is_error"];
    if (Texto(d, "api_error") == "no_credential" || r.Texto.IndexOf("Not logged in", StringComparison.OrdinalIgnoreCase) >= 0)
      r.Texto = "Primero tenés que iniciar sesión en Claude una vez: corré jarvis con la opción login.";
    var u = d.ContainsKey("usage") ? d["usage"] as Dictionary<string, object> : null;
    if (u != null) {
      Func<string, long> n = k => u.ContainsKey(k) && u[k] != null ? Convert.ToInt64(u[k]) : 0;
      r.Uso = string.Format("entrada {0} + caché {1}/{2} · salida {3}", n("input_tokens"), n("cache_creation_input_tokens"),
        n("cache_read_input_tokens"), n("output_tokens"));
    }
    if (r.Texto == "") { r.Error = true; r.Texto = "Claude no dijo nada."; }
    return r;
  }

  static string Texto(Dictionary<string, object> d, string k) {
    return d.ContainsKey(k) && d[k] != null ? d[k].ToString() : "";
  }

  /// <summary>Corre un programa con la entrada en UTF-8 y devuelve su salida, o null si se pasó del tiempo.</summary>
  public static string Correr(string exe, IEnumerable<string> args, string entrada, int ms) {
    var psi = new ProcessStartInfo(exe, string.Join(" ", args.Select(Citar))) {
      UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Jarvis.Home,
      RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
      StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
    };
    // Lanzado desde adentro de una sesión de Claude (pruebas), no heredar la conexión de esa sesión.
    if (psi.EnvironmentVariables["CLAUDECODE"] != null)
      foreach (var k in psi.EnvironmentVariables.Keys.Cast<string>().Where(k => k.StartsWith("CLAUDE", StringComparison.OrdinalIgnoreCase) || k.Equals("ANTHROPIC_BASE_URL", StringComparison.OrdinalIgnoreCase)).ToList())
        psi.EnvironmentVariables.Remove(k);
    using (var pr = Process.Start(psi)) {
      var salida = pr.StandardOutput.ReadToEndAsync();
      var errores = pr.StandardError.ReadToEndAsync();
      var bytes = new UTF8Encoding(false).GetBytes(entrada ?? "");
      pr.StandardInput.BaseStream.Write(bytes, 0, bytes.Length);
      pr.StandardInput.Close();
      if (!pr.WaitForExit(ms)) { try { pr.Kill(); } catch { } return null; }
      pr.WaitForExit();
      if (errores.Result.Trim() != "") Jarvis.Log("claude (stderr): " + Jarvis.Recortar(errores.Result.Trim(), 300));
      return salida.Result;
    }
  }

  static string Citar(string a) {
    if (a.Length > 0 && a.IndexOfAny(new[] { ' ', '\t', '"' }) < 0) return a;
    var s = new StringBuilder("\"");
    var barras = 0;
    foreach (var c in a) {
      if (c == '\\') { barras++; continue; }
      s.Append('\\', c == '"' ? barras * 2 + 1 : barras).Append(c);
      barras = 0;
    }
    return s.Append('\\', barras * 2).Append('"').ToString();
  }
}

/// <summary>La isla: el webhook local (plugin "Webhook local"). Es opcional: si no está, Jarvis solo habla.</summary>
static class Isla {
  static string fase = "";
  static readonly object cerrojo = new object();

  /// <summary>
  /// Lo que hace Jarvis ("escuchando", "pensando", "hablando"; "" en reposo), como la tarea reservada
  /// "jarvis-voz": la isla no la lista y con ella ilumina su borde (src/features/voice/voicePhase.ts).
  /// </summary>
  public static void Voz(string nueva, bool siempre = false) {
    lock (cerrojo) {
      if (nueva == fase && !siempre) return;
      fase = nueva;
      Enviar("/task", new Dictionary<string, object> { { "id", "jarvis-voz" }, { "title", nueva == "" ? "en reposo" : nueva },
        { "status", nueva == "" ? "completed" : "running" }, { "notify", false } });
    }
  }

  public static void Tarea(string titulo, string estado) {
    Enviar("/task", new Dictionary<string, object> { { "id", "jarvis" }, { "title", Jarvis.Recortar(titulo, 120) }, { "status", estado }, { "notify", false } });
  }

  public static void Aviso(string titulo, string cuerpo) {
    Enviar("/notify", new Dictionary<string, object> { { "app", "Jarvis" }, { "title", titulo }, { "body", cuerpo } });
  }

  public static bool Viva() {
    var w = Webhook();
    if (w == null) return false;
    try {
      var req = (HttpWebRequest)WebRequest.Create(w[0] + "/health");
      req.Proxy = null; req.Timeout = 1500;
      using (var r = (HttpWebResponse)req.GetResponse()) return r.StatusCode == HttpStatusCode.OK;
    } catch { return false; }
  }

  static string[] Webhook() {
    try {
      var d = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(Path.Combine(Jarvis.Base, "webhook.json")));
      var url = d.ContainsKey("url") ? (d["url"] ?? "").ToString().TrimEnd('/') : "";
      var token = d.ContainsKey("token") ? (d["token"] ?? "").ToString() : "";
      return url == "" || token == "" ? null : new[] { url, token };
    } catch { return null; }
  }

  static DateTime callada = DateTime.MinValue;

  static void Enviar(string ruta, Dictionary<string, object> datos) {
    var w = Webhook();
    // Si la isla no contestó hace poco, no esperarla de nuevo en cada aviso.
    if (w == null || DateTime.Now < callada) return;
    try {
      var req = (HttpWebRequest)WebRequest.Create(w[0] + ruta);
      req.Method = "POST"; req.Proxy = null; req.Timeout = 1200;
      req.ContentType = "application/json; charset=utf-8";
      req.Headers["X-Island-Token"] = w[1];
      var bytes = Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(datos));
      using (var s = req.GetRequestStream()) s.Write(bytes, 0, bytes.Length);
      using (req.GetResponse()) { }
    } catch (Exception ex) {
      callada = DateTime.Now.AddMinutes(1);
      Jarvis.Log("la isla no contestó (" + ruta + "): " + ex.Message);
    }
  }
}

/// <summary>"Llevalo al chat": pega el pedido (y la captura) en la ventana de la app de Claude.</summary>
static class Chat {
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool unir);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();

  public static IntPtr Ventana() {
    foreach (var pr in Process.GetProcessesByName("claude")) {
      try {
        if (pr.MainWindowHandle == IntPtr.Zero) continue;
        var ruta = "";
        try { ruta = pr.MainModule.FileName; } catch { }
        if (ruta.IndexOf("claude-code", StringComparison.OrdinalIgnoreCase) >= 0) continue;
        return pr.MainWindowHandle;
      } catch { }
    }
    return IntPtr.Zero;
  }

  public static bool Pegar(Pedido p) {
    var h = Ventana();
    if (h == IntPtr.Zero) return false;
    var texto = p.Mensaje(false);
    var listo = false;
    var hilo = new Thread(() => {
      var anterior = Clipboard.ContainsText() ? Clipboard.GetText() : null;
      Traer(h);
      Thread.Sleep(400);
      if (GetForegroundWindow() != h) return;
      if (p.Imagen != null && File.Exists(p.Imagen)) {
        using (var img = System.Drawing.Image.FromFile(p.Imagen)) Clipboard.SetImage(img);
        SendKeys.SendWait("^v");
        Thread.Sleep(800);
      }
      Clipboard.SetText(texto);
      SendKeys.SendWait("^v");
      Thread.Sleep(200);
      if (Jarvis.C.ChatEnviar) SendKeys.SendWait("{ENTER}");
      Thread.Sleep(500);
      if (anterior != null) Clipboard.SetText(anterior);
      listo = true;
    });
    hilo.SetApartmentState(ApartmentState.STA);
    hilo.Start();
    hilo.Join(15000);
    return listo;
  }

  static void Traer(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    var otro = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
    var yo = GetCurrentThreadId();
    AttachThreadInput(yo, otro, true);
    SetForegroundWindow(h);
    BringWindowToTop(h);
    AttachThreadInput(yo, otro, false);
  }
}

/// <summary>%LOCALAPPDATA%\VibeIsland\jarvis.json. Si no existe se crea con esto.</summary>
class Config {
  public string[] Palabras = { "Jarvis", "Yarvis", "Sharvis" };
  public string Idioma = "es-MX", Modelo = "haiku", ModeloAFondo = "sonnet", Voz = "", Claude = "";
  // "auto": Whisper local si está instalado (voces.cmd) y, si no, el dictado en línea de Windows. "windows": siempre el de Windows.
  public string Dictado = "auto";
  // 0: vale todo lo que Windows no descarta. Un "Jarvis" bien dicho puntúa entre 0,01 y 0,86.
  public double Confianza = 0, UmbralVoz = 0.045;
  public bool Hablar = true, ChatEnviar = false;
  public int MaxTextoPantalla = 3000, Velocidad = 1;

  const string Plantilla = @"{
  ""palabras"": [""Jarvis"", ""Yarvis"", ""Sharvis""],
  ""idioma"": ""es-MX"",
  ""confianza_minima"": 0,
  ""dictado"": ""auto"",
  ""modelo"": ""haiku"",
  ""modelo_a_fondo"": ""sonnet"",
  ""voz"": """",
  ""velocidad_voz"": 1,
  ""hablar"": true,
  ""max_texto_pantalla"": 3000,
  ""chat_enviar"": false,
  ""claude"": """"
}
";

  public static Config Cargar(string ruta) {
    var c = new Config();
    try {
      if (!File.Exists(ruta)) { File.WriteAllText(ruta, Plantilla, new UTF8Encoding(false)); return c; }
      var d = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(ruta, Encoding.UTF8));
      object v;
      if (d.TryGetValue("palabras", out v) && v is IEnumerable && !(v is string)) {
        var p = ((IEnumerable)v).Cast<object>().Select(o => (o ?? "").ToString().Trim()).Where(s => s != "").ToArray();
        if (p.Length > 0) c.Palabras = p;
      }
      c.Idioma = Cadena(d, "idioma", c.Idioma);
      c.Modelo = Cadena(d, "modelo", c.Modelo);
      c.ModeloAFondo = Cadena(d, "modelo_a_fondo", c.ModeloAFondo);
      c.Voz = Cadena(d, "voz", c.Voz);
      c.Claude = Cadena(d, "claude", c.Claude);
      c.Dictado = Cadena(d, "dictado", c.Dictado).Trim().ToLowerInvariant();
      if (d.TryGetValue("confianza_minima", out v)) c.Confianza = Convert.ToDouble(v);
      if (d.TryGetValue("umbral_voz", out v)) c.UmbralVoz = Convert.ToDouble(v);
      if (d.TryGetValue("hablar", out v) && v is bool) c.Hablar = (bool)v;
      if (d.TryGetValue("chat_enviar", out v) && v is bool) c.ChatEnviar = (bool)v;
      if (d.TryGetValue("max_texto_pantalla", out v)) c.MaxTextoPantalla = Convert.ToInt32(v);
      if (d.TryGetValue("velocidad_voz", out v)) c.Velocidad = Convert.ToInt32(v);
    } catch (Exception ex) { Jarvis.Log("no pude leer jarvis.json, uso lo de fábrica: " + ex.Message); }
    return c;
  }

  static string Cadena(Dictionary<string, object> d, string k, string porDefecto) {
    object v;
    return d.TryGetValue(k, out v) && v is string ? (string)v : porDefecto;
  }
}
