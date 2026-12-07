// Vibe Island: Jarvis. Voces Piper (neuronales, sin internet) además de las de Windows.
// En jarvis.json, "voz": "piper:es_ES-davefx-medium" usa tools\jarvis\voces\modelos\es_ES-davefx-medium.onnx
// (las baja voces.cmd); "#1" al final elige el hablante en las voces que traen más de uno.
// Piper arma el .wav de cada frase y la voz de Windows lo reproduce: callarse, el borde de la isla y
// --decir siguen andando igual. Si Piper falla, esa frase la dice la voz de Windows.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class Piper {
  static readonly object cerrojo = new object();
  static Process proceso;
  static int numero;
  static DateTime rotaHasta;
  static bool avisado;

  static string Raiz { get { return Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "voces")); } }
  static string Python { get { return Path.Combine(Raiz, "piper", "Scripts", "python.exe"); } }
  static string Script { get { return Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", "piper_voz.py")); } }
  static string Carpeta { get { return Path.Combine(Jarvis.Home, "voz"); } }

  /// <summary>Lo que va después de "piper:" en "voz", o null si es una voz de Windows.</summary>
  static string Pedida {
    get {
      var v = (Jarvis.C.Voz ?? "").Trim();
      return v.StartsWith("piper:", StringComparison.OrdinalIgnoreCase) ? v.Substring(6).Trim() : null;
    }
  }

  static string Modelo(string pedida) {
    var n = pedida.Split('#')[0].Trim();
    return Path.IsPathRooted(n) ? n : Path.Combine(Raiz, "modelos", n + ".onnx");
  }

  static int? Hablante(string pedida) {
    var partes = pedida.Split('#');
    int h;
    return partes.Length > 1 && int.TryParse(partes[1], out h) ? h : (int?)null;
  }

  /// <summary>Si hay que hablar con Piper: está pedida, instalada y no se rompió hace un rato.</summary>
  public static bool Activa {
    get {
      var n = Pedida;
      if (n == null || DateTime.Now < rotaHasta) return false;
      if (File.Exists(Python) && File.Exists(Script) && File.Exists(Modelo(n))) return true;
      if (!avisado) { avisado = true; Jarvis.Log("no encontré la voz " + n + " (" + Modelo(n) + "): hablo con la de Windows. Corré voces.cmd"); }
      return false;
    }
  }

  public static string Estado() {
    var n = Pedida;
    if (n == null) return "de Windows" + (Jarvis.C.Voz != "" ? " (" + Jarvis.C.Voz + ")" : "") + (Instaladas().Any() ? "; hay voces Piper: jarvis.cmd --voces" : "");
    if (!File.Exists(Python)) return "Piper " + n + ", pero falta el motor: corré voces.cmd";
    if (!File.Exists(Modelo(n))) return "Piper " + n + ", pero no está bajada: corré voces.cmd";
    return "Piper " + n + " (sin internet)";
  }

  /// <summary>Las voces Piper bajadas, como van en "voz".</summary>
  public static IEnumerable<string> Instaladas() {
    var d = Path.Combine(Raiz, "modelos");
    if (!Directory.Exists(d)) return Enumerable.Empty<string>();
    return Directory.GetFiles(d, "*.onnx").Select(f => "piper:" + Path.GetFileNameWithoutExtension(f)).OrderBy(x => x);
  }

  /// <summary>Corta el texto en tramos de una o más frases: el primero suena sin esperar a los demás.</summary>
  public static IEnumerable<string> Tramos(string texto) {
    var tramo = new StringBuilder();
    foreach (var frase in Regex.Split(texto, @"(?<=[.!?…;:])\s+")) {
      if (tramo.Length > 0) tramo.Append(' ');
      tramo.Append(frase);
      if (tramo.Length >= 40) { yield return tramo.ToString(); tramo.Clear(); }
    }
    if (tramo.Length > 0) yield return tramo.ToString();
  }

  /// <summary>Carga la voz en segundo plano (al oír "Jarvis"): mientras piensa la respuesta, Piper ya está listo.</summary>
  public static void Preparar() {
    if (!Activa) return;
    ThreadPool.QueueUserWorkItem(_ => { lock (cerrojo) if (proceso == null || proceso.HasExited) Wav("Listo."); });
  }

  // Cargada ocupa unos 160 MB: a los 5 minutos sin hablar la suelta, y Preparar la vuelve a cargar.
  static DateTime usada;
  static readonly Timer descanso = new Timer(_ => Descansar(), null, 60000, 60000);

  static void Descansar() {
    if (!Monitor.TryEnter(cerrojo)) return;
    try { if (proceso != null && DateTime.Now - usada > TimeSpan.FromMinutes(5)) Apagar(); }
    finally { Monitor.Exit(cerrojo); }
  }

  /// <summary>Arma el .wav de un tramo; null si Piper no pudo (lo dice la voz de Windows).</summary>
  public static string Wav(string tramo) {
    lock (cerrojo) {
      if (!Activa) return null;
      var n = Pedida;
      usada = DateTime.Now;
      try {
        if (proceso == null || proceso.HasExited) Arrancar();
        Directory.CreateDirectory(Carpeta);
        var salida = Path.Combine(Carpeta, Process.GetCurrentProcess().Id + "-" + (++numero) + ".wav");
        var h = Hablante(n);
        proceso.StandardInput.WriteLine("{\"modelo\":" + Json(Modelo(n)) + ",\"texto\":" + Json(tramo) + ",\"salida\":" + Json(salida) +
          ",\"lento\":" + Lento().ToString("0.###", CultureInfo.InvariantCulture) + (h != null ? ",\"hablante\":" + h : "") + "}");
        proceso.StandardInput.Flush();
        var respuesta = proceso.StandardOutput.ReadLineAsync();
        if (!respuesta.Wait(60000)) throw new TimeoutException("no contestó en un minuto");
        if (respuesta.Result == null) throw new IOException("se cerró");
        if (respuesta.Result == "ok" && File.Exists(salida)) return salida;
        Jarvis.Log("piper no pudo con \"" + Jarvis.Recortar(tramo, 60) + "\": " + respuesta.Result);
        return null;
      } catch (Exception ex) {
        Jarvis.Log("piper " + ex.Message + "; dos minutos con la voz de Windows");
        Apagar();
        rotaHasta = DateTime.Now.AddMinutes(2);
        return null;
      }
    }
  }

  /// <summary>Borra los .wav viejos (los que se están reproduciendo siguen en uso y quedan).</summary>
  public static void Limpiar() {
    try {
      if (!Directory.Exists(Carpeta)) return;
      var mio = Process.GetCurrentProcess().Id + "-";
      foreach (var f in Directory.GetFiles(Carpeta, "*.wav"))
        if (Path.GetFileName(f).StartsWith(mio) || File.GetLastWriteTime(f) < DateTime.Now.AddMinutes(-10))
          try { File.Delete(f); } catch { }
    } catch { }
  }

  static void Arrancar() {
    // -I: sin variables PYTHON* ni la carpeta del script en el path; -X utf8 para leer los tildes.
    proceso = Process.Start(new ProcessStartInfo(Python, "-I -X utf8 \"" + Script + "\"") {
      UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Jarvis.Home,
      RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
      StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
    });
    proceso.ErrorDataReceived += (s, e) => { if (!string.IsNullOrWhiteSpace(e.Data)) Jarvis.Log("piper: " + e.Data); };
    proceso.BeginErrorReadLine();
  }

  /// <summary>Cierra Piper: sin entrada termina solo; si está colgado, lo mata con su hijo (el Python del entorno).</summary>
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

  /// <summary>velocidad_voz va de -10 a 10 como en las voces de Windows (10 = el triple de rápido).</summary>
  static double Lento() {
    return Math.Pow(3, -Math.Max(-10, Math.Min(10, Jarvis.C.Velocidad)) / 10.0);
  }

  /// <summary>Todo lo que no es ASCII va como \uXXXX: así no importa la codificación de la consola.</summary>
  public static string Json(string s) {
    var sb = new StringBuilder("\"");
    foreach (var c in s) {
      if (c == '"' || c == '\\') sb.Append('\\').Append(c);
      else if (c < 0x20 || c > 0x7e) sb.Append("\\u").Append(((int)c).ToString("x4"));
      else sb.Append(c);
    }
    return sb.Append('"').ToString();
  }
}
