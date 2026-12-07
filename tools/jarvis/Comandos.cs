// Vibe Island: Jarvis. Lo que se puede hacer desde la consola (jarvis.cmd --estado, --oir, ...),
// para probarlo y calibrarlo sin tener que hablarle.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using Microsoft.Win32;
using Windows.Media.Ocr;
using Windows.Media.SpeechRecognition;
using Lang = Windows.Globalization.Language;

static class Comandos {
  public static int Ejecutar(string[] a) {
    var resto = a.Skip(1).ToList();
    switch (a[0].TrimStart('-', '/').ToLowerInvariant()) {
      case "estado": return Estado();
      case "decir": return Decir(resto);
      case "voces": return Voces();
      case "pregunta": return Pregunta(resto);
      case "dictar": return Dictar(resto);
      case "oir": return Oir(resto.Count > 0 ? int.Parse(resto[0]) : 20);
      case "login": return Login();
      case "salir": return Salir();
      default: Ayuda(); return 2;
    }
  }

  static void Ayuda() {
    Escribir("Jarvis para Vibe Island. Sin argumentos queda escuchando, sin ventana.");
    Escribir("  --estado             qué tiene listo y qué falta");
    Escribir("  --oir [segundos]     muestra lo que oye y con qué confianza (para calibrar)");
    Escribir("  --dictar [umbral]    graba una pregunta y muestra cómo la pasó a texto y qué tan fuerte llegó tu voz");
    Escribir("  --pregunta TEXTO     le pregunta a Claude como si se lo dijeras (--leer, --pantalla, --a-fondo,");
    Escribir("                       --seguir, --chat, --esperar N para cambiar de ventana antes, --hablar)");
    Escribir("  --decir TEXTO        prueba la voz (--voz NOMBRE para probar otra sin cambiarla)");
    Escribir("  --voces              las voces que hay y cómo elegir una");
    Escribir("  --login              inicia sesión en Claude Code (una vez)");
    Escribir("  --salir              apaga el Jarvis que está escuchando");
  }

  static int Estado() {
    var c = Jarvis.C;
    Escribir("Configuración:  " + System.IO.Path.Combine(Jarvis.Base, "jarvis.json"));
    Escribir("Registro:       " + System.IO.Path.Combine(Jarvis.Home, "jarvis.log"));
    Escribir("Palabras:       " + string.Join(", ", c.Palabras) + "  (confianza mínima " + c.Confianza + ")");
    var gramaticas = SpeechRecognizer.SupportedGrammarLanguages.Select(l => l.LanguageTag).ToList();
    Escribir("Oído (" + c.Idioma + "):   " + (gramaticas.Contains(c.Idioma) ? "listo, sin internet" : "falta el paquete de voz; hay: " + string.Join(", ", gramaticas)));
    Escribir("Dictado libre:  " + (Whisper.Estado() ?? (DictadoEnLinea()
      ? "listo (Windows, en línea; solo después de \"Jarvis\")"
      : "apagado: corré voces.cmd (Whisper, sin internet) o prendé Configuración > Privacidad y seguridad > Voz > Reconocimiento de voz en línea. Sin eso andan los comandos fijos.")));
    var ocr = OcrEngine.TryCreateFromLanguage(new Lang(c.Idioma)) ?? OcrEngine.TryCreateFromUserProfileLanguages();
    Escribir("Leer ventana:   " + (ocr != null ? "listo (" + ocr.RecognizerLanguage.LanguageTag + ", sin internet)" : "no hay OCR de Windows para " + c.Idioma));
    var exe = Cerebro.Ruta();
    Escribir("Claude Code:    " + (exe ?? "no lo encontré (poné la ruta en \"claude\")"));
    if (exe != null) {
      var estado = Cerebro.Correr(exe, new[] { "auth", "status" }, "", 20000) ?? "";
      Escribir("Sesión:         " + (estado.Contains("\"loggedIn\": true") ? "iniciada" : "sin iniciar: corré jarvis.cmd --login"));
    }
    Escribir("Modelo:         " + c.Modelo + " (a fondo: " + c.ModeloAFondo + ")");
    Escribir("Voz:            " + Piper.Estado());
    Escribir("Isla:           " + (Isla.Viva() ? "conectada" : "sin conectar (falta el plugin Webhook local); igual habla"));
    Escribir("Ventana Claude: " + (Chat.Ventana() != IntPtr.Zero ? "abierta" : "cerrada"));
    return 0;
  }

  static bool DictadoEnLinea() {
    using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Speech_OneCore\Settings\OnlineSpeechPrivacy")) {
      var v = k == null ? null : k.GetValue("HasAccepted");
      return v is int && (int)v == 1;
    }
  }

  static int Oir(int segundos) {
    var oido = Jarvis.CrearOido();
    oido.ContinuousRecognitionSession.ResultGenerated += (s, e) => {
      var r = e.Result;
      var i = Jarvis.Intencion(r);
      Escribir(string.Format("{0,-34} confianza {1} ({2:0.00})  {3}", "\"" + r.Text + "\"", r.Confidence, r.RawConfidence,
        i == null ? "ignorado" : "→ " + i));
    };
    oido.ContinuousRecognitionSession.Completed += (s, e) => Escribir("(el oído se cortó: " + e.Status + ")");
    Winrt.Esperar(oido.ContinuousRecognitionSession.StartAsync());
    Escribir("Escuchando " + segundos + " s. Decí \"" + Jarvis.C.Palabras[0] + "\" o \"" + Jarvis.C.Palabras[0] + " analizá esto\"...");
    Thread.Sleep(segundos * 1000);
    try { Winrt.Esperar(oido.ContinuousRecognitionSession.StopAsync(), 3000); } catch { }
    return 0;
  }

  static int Dictar(List<string> resto) {
    if (resto.Count > 0) Grabadora.Voz = float.Parse(resto[0].Replace(',', '.'), System.Globalization.CultureInfo.InvariantCulture);
    Escribir("Hablá ahora. Corta sola cuando terminás.");
    var reloj = System.Diagnostics.Stopwatch.StartNew();
    var texto = Jarvis.Dictar();
    Escribir("\"" + texto + "\"  (" + reloj.Elapsed.TotalSeconds.ToString("0.0") + " s en total; pico del micrófono " +
      Grabadora.PicoMaximo.ToString("0.000") + ", cuenta como voz desde " + Grabadora.Voz.ToString("0.000") + ")");
    Whisper.Apagar();
    return 0;
  }

  static int Decir(List<string> resto) {
    var v = resto.IndexOf("--voz");
    if (v >= 0 && v + 1 < resto.Count) { Jarvis.C.Voz = resto[v + 1]; resto.RemoveRange(v, 2); }
    Jarvis.Decir(string.Join(" ", resto));
    Jarvis.Callado();
    return 0;
  }

  static int Voces() {
    Escribir("Ahora: " + Piper.Estado());
    Escribir("Para cambiarla poné una de estas en \"voz\" de " + System.IO.Path.Combine(Jarvis.Base, "jarvis.json") + ":");
    foreach (var p in Piper.Instaladas()) Escribir("  " + p);
    using (var s = new System.Speech.Synthesis.SpeechSynthesizer())
      foreach (var w in s.GetInstalledVoices().Where(x => x.Enabled)) Escribir("  " + w.VoiceInfo.Name + "  (Windows, " + w.VoiceInfo.Culture.Name + ")");
    Escribir("Probala antes con: jarvis.cmd --decir --voz NOMBRE Hola, soy Jarvis.");
    return 0;
  }

  static int Pregunta(List<string> resto) {
    var banderas = new HashSet<string>(resto.Where(x => x.StartsWith("--")));
    var esperar = resto.IndexOf("--esperar");
    if (esperar >= 0 && esperar + 1 < resto.Count) { Thread.Sleep(int.Parse(resto[esperar + 1]) * 1000); resto.RemoveAt(esperar + 1); }
    var texto = string.Join(" ", resto.Where(x => !x.StartsWith("--")));
    if (texto == "") { Escribir("Falta la pregunta."); return 2; }
    Jarvis.C.Hablar = banderas.Contains("--hablar");
    var p = Jarvis.Interpretar(texto, banderas.Contains("--seguir"), Contexto.AlFrente());
    if (banderas.Contains("--leer")) { p.ConTexto = true; p.ConImagen = false; }
    if (banderas.Contains("--pantalla")) { p.ConImagen = true; p.ConTexto = false; }
    if (banderas.Contains("--a-fondo")) p.AFondo = true;
    if (banderas.Contains("--chat")) p.AlChat = true;
    Escribir("Ventana: " + p.Ventana.Titulo + " (" + p.Ventana.Proceso + ")" + (p.ConImagen ? " · con captura" : p.ConTexto ? " · leyendo la ventana" : ""));
    Contexto.Completar(p);
    if (p.TextoPantalla != null) Escribir("Leí " + p.TextoPantalla.Length + " caracteres de la ventana.");
    if (p.Imagen != null) Escribir("Captura: " + p.Imagen);
    Escribir(Jarvis.Responder(p));
    Jarvis.Callado();
    return 0;
  }

  static int Login() {
    var exe = Cerebro.Ruta();
    if (exe == null) { Escribir("No encontré Claude Code."); return 1; }
    System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(exe, "auth login") { UseShellExecute = true });
    Escribir("Se abrió una ventana para iniciar sesión en Claude (con tu cuenta de siempre).");
    return 0;
  }

  static int Salir() {
    EventWaitHandle e;
    if (!EventWaitHandle.TryOpenExisting("VibeIslandJarvisSalir", out e)) { Escribir("Jarvis no estaba escuchando."); return 0; }
    e.Set();
    Escribir("Listo, Jarvis dejó de escuchar.");
    return 0;
  }

  static void Escribir(string linea) { Consola.Escribir(linea); }
}
