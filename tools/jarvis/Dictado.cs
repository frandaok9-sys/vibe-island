// Vibe Island: Jarvis. Dictado local: graba lo que decís después de "Jarvis" y lo pasa a texto con
// Whisper (faster-whisper, modelo "small"), sin internet. Reemplaza al dictado en línea de Windows,
// que en esta PC corta con "Unknown" apenas detecta voz. Usa el mismo Python que Piper (voces.cmd lo
// instala y baja el modelo a tools\jarvis\voces\whisper\small, unos 480 MB que no se suben al repo).
// La grabación va a un .wav en la carpeta de Jarvis y se borra apenas se pasó a texto.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

static class Whisper {
  static readonly object cerrojo = new object();
  static Process proceso;
  static DateTime usado, rotoHasta;

  static string Raiz { get { return Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "voces")); } }
  static string Python { get { return Path.Combine(Raiz, "piper", "Scripts", "python.exe"); } }
  static string Script { get { return Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "whisper_oido.py")); } }
  static string Modelo { get { return Path.Combine(Raiz, "whisper", "small"); } }
  static bool Instalado { get { return File.Exists(Python) && File.Exists(Script) && File.Exists(Path.Combine(Modelo, "model.bin")); } }

  /// <summary>Si el dictado va por Whisper: está instalado, no lo apagaste en jarvis.json y no se rompió hace un rato.</summary>
  public static bool Activo { get { return Jarvis.C.Dictado != "windows" && Instalado && DateTime.Now >= rotoHasta; } }

  public static string Estado() {
    if (Jarvis.C.Dictado == "windows") return null;
    return Instalado ? "listo (Whisper small, sin internet; solo después de \"Jarvis\")" : null;
  }

  /// <summary>Carga el modelo en segundo plano (al oír "Jarvis"): mientras hablás, Whisper ya está listo.</summary>
  public static void Preparar() {
    if (!Activo) return;
    ThreadPool.QueueUserWorkItem(_ => { lock (cerrojo) if (proceso == null || proceso.HasExited) Pedir(null); });
  }

  // Cargado ocupa cientos de MB: a los 5 minutos sin dictar lo suelta, y Preparar lo vuelve a cargar.
  static readonly Timer descanso = new Timer(_ => Descansar(), null, 60000, 60000);

  static void Descansar() {
    if (!Monitor.TryEnter(cerrojo)) return;
    try { if (proceso != null && DateTime.Now - usado > TimeSpan.FromMinutes(5)) Apagar(); }
    finally { Monitor.Exit(cerrojo); }
  }

  /// <summary>El texto de una grabación; "" si no había voz y null si Whisper no pudo.</summary>
  public static string Texto(string wav) {
    lock (cerrojo) { return Pedir(wav); }
  }

  static string Pedir(string wav) {
    usado = DateTime.Now;
    try {
      if (proceso == null || proceso.HasExited) Arrancar();
      proceso.StandardInput.WriteLine("{\"modelo\":" + Piper.Json(Modelo) + (wav != null ? ",\"audio\":" + Piper.Json(wav) : "") +
        ",\"idioma\":" + Piper.Json(Jarvis.C.Idioma.Split('-')[0]) + "}");
      proceso.StandardInput.Flush();
      var respuesta = proceso.StandardOutput.ReadLineAsync();
      if (!respuesta.Wait(90000)) throw new TimeoutException("no contestó en un minuto y medio");
      if (respuesta.Result == null) throw new IOException("se cerró");
      var d = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(respuesta.Result);
      object v;
      if (d.TryGetValue("error", out v)) { Jarvis.Log("whisper no pudo: " + v); return null; }
      usado = DateTime.Now;
      return d.TryGetValue("texto", out v) ? (v ?? "").ToString().Trim() : "";
    } catch (Exception ex) {
      Jarvis.Log("whisper " + ex.Message + "; dos minutos con el dictado de Windows");
      Apagar();
      rotoHasta = DateTime.Now.AddMinutes(2);
      return null;
    }
  }

  static void Arrancar() {
    // -I: sin variables PYTHON* ni la carpeta del script en el path; -X utf8 para devolver los tildes.
    proceso = Process.Start(new ProcessStartInfo(Python, "-I -X utf8 \"" + Script + "\"") {
      UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Jarvis.Home,
      RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
      StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
    });
    proceso.ErrorDataReceived += (s, e) => { if (!string.IsNullOrWhiteSpace(e.Data)) Jarvis.Log("whisper: " + e.Data); };
    proceso.BeginErrorReadLine();
  }

  /// <summary>Cierra Whisper: sin entrada termina solo; si está colgado, lo mata con su hijo (el Python del entorno).</summary>
  public static void Apagar() {
    lock (cerrojo) {
      if (proceso == null) return;
      try {
        proceso.StandardInput.Close();
        if (!proceso.WaitForExit(3000))
          Process.Start(new ProcessStartInfo("taskkill", "/PID " + proceso.Id + " /T /F") { UseShellExecute = false, CreateNoWindow = true }).WaitForExit(5000);
      } catch { }
      proceso = null;
    }
  }
}

/// <summary>Graba el micrófono a un .wav (16 kHz, mono) y corta sola cuando dejás de hablar.</summary>
static class Grabadora {
  [DllImport("winmm.dll", CharSet = CharSet.Unicode)]
  static extern int mciSendString(string orden, StringBuilder respuesta, int largo, IntPtr ventana);

  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerador { }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator { int EnumAudioEndpoints(int flujo, int mascara, out IntPtr lista); int GetDefaultAudioEndpoint(int flujo, int rol, out IMMDevice aparato); }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice { int Activate(ref Guid iid, int contexto, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
  [Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioMeterInformation { int GetPeakValue(out float pico); }

  // Pico del micrófono de 0 a 1 ("umbral_voz" en jarvis.json). Medido el 7/12/2026: la voz a un brazo
  // de la notebook llega a 0,3-0,4 y lo que suena por el parlante a 0,04; el fondo queda en 0-0,005 y
  // las teclas sueltas en 0,05-0,2, pero duran un instante.
  public static float Voz = 0.045f;
  /// <summary>El pico más alto de la última grabación, para calibrar con --dictar.</summary>
  public static float PicoMaximo;
  const int PasoMs = 50;

  /// <summary>
  /// Graba hasta que pasan `finSeg` sin voz después de haber hablado, o `maxSeg` en total.
  /// false si en `esperaSeg` no empezó a hablar nadie (no queda archivo).
  /// </summary>
  public static bool Grabar(string salida, double esperaSeg, double finSeg, double maxSeg) {
    try { if (File.Exists(salida)) File.Delete(salida); } catch { }
    if (Mci("open new type waveaudio alias jarvisdictado") != 0) throw new InvalidOperationException("no pude abrir el micrófono para grabar");
    var hablo = false;
    try {
      Mci("set jarvisdictado bitspersample 16 channels 1 samplespersec 16000 bytespersec 32000 alignment 2");
      if (Mci("record jarvisdictado") != 0) throw new InvalidOperationException("no pude empezar a grabar");
      var medidor = Medidor();
      var reloj = Stopwatch.StartNew();
      var recientes = new Queue<bool>();
      long ultimaVoz = 0;
      PicoMaximo = 0;
      while (reloj.Elapsed.TotalSeconds < maxSeg) {
        Thread.Sleep(PasoMs);
        float pico;
        medidor.GetPeakValue(out pico);
        var ahora = reloj.ElapsedMilliseconds;
        if (ahora > 350 && pico > PicoMaximo) PicoMaximo = pico;
        var suena = pico >= Voz && ahora > 350; // los primeros instantes son el aviso sonoro de Jarvis
        recientes.Enqueue(suena);
        if (recientes.Count > 8) recientes.Dequeue();
        // Voz: suena en 3 de los últimos 8 pasos (400 ms). Una tecla o un golpe no alcanza.
        if (recientes.Count(x => x) >= 3) { hablo = true; ultimaVoz = ahora; }
        if (!hablo && reloj.Elapsed.TotalSeconds > esperaSeg) break;
        if (hablo && ahora - ultimaVoz > finSeg * 1000) break;
      }
      Mci("stop jarvisdictado");
      if (hablo) Mci("save jarvisdictado \"" + salida + "\"");
    } finally { Mci("close jarvisdictado"); }
    return hablo && File.Exists(salida);
  }

  static int Mci(string orden) { return mciSendString(orden, null, 0, IntPtr.Zero); }

  static IAudioMeterInformation Medidor() {
    IMMDevice aparato;
    ((IMMDeviceEnumerator)new Enumerador()).GetDefaultAudioEndpoint(1, 0, out aparato); // 1 = captura
    var iid = typeof(IAudioMeterInformation).GUID;
    object o;
    aparato.Activate(ref iid, 23, IntPtr.Zero, out o);
    return (IAudioMeterInformation)o;
  }
}
