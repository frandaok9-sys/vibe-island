// Vibe Island: Jarvis, el asistente de voz. Escucha "Jarvis" sin internet (gramática local de
// Windows), toma lo que le pedís, mira la ventana que tenés al frente solo si hace falta y se lo pasa
// a tu propio Claude (Claude Code). Te responde en voz y en la isla. Un solo proceso chico: casi todo
// el tiempo espera al reconocedor de Windows; Claude corre solo cuando le pedís algo.
// Se compila con el C# que trae Windows (build.cmd): no instala nada.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Media;
using System.Speech.Synthesis;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Windows.Media.SpeechRecognition;
using Lang = Windows.Globalization.Language;

enum Intento { Escuchar, Analizar, Ver, Explicar, Resumir, Seguir, Chat, Callar }

/// <summary>Lo que le pediste a Jarvis, con lo que hay que mirar para contestarlo.</summary>
class Pedido {
  public string Texto = "";
  public bool Seguir, AFondo, AlChat, ConTexto, ConImagen;
  public Contexto.Ventana Ventana;
  public string TextoPantalla, Imagen;

  /// <summary>El mensaje para Claude: la ventana, lo que se lee o la captura, y el pedido.</summary>
  public string Mensaje(bool rutaImagen = true) {
    var m = new StringBuilder();
    if (Ventana != null && Ventana.Titulo != "") m.AppendLine("Ventana al frente: " + Ventana.Titulo + " (" + Ventana.Proceso + ")");
    if (!string.IsNullOrEmpty(TextoPantalla)) m.AppendLine("Texto que se ve en esa ventana:\n<<<\n" + TextoPantalla + "\n>>>");
    if (rutaImagen && !string.IsNullOrEmpty(Imagen)) m.AppendLine("Captura de esa ventana: " + Imagen);
    m.Append("Pedido: " + Texto);
    return m.ToString();
  }
}

static class Jarvis {
  public static Config C;
  public static readonly string Base = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VibeIsland");
  public static readonly string Home = Path.Combine(Base, "jarvis");

  static readonly Dictionary<Intento, string[]> Frases = new Dictionary<Intento, string[]> {
    { Intento.Analizar, new[] { "analizá esto", "analiza esto", "analizá la pantalla", "analiza la pantalla", "qué estoy haciendo" } },
    { Intento.Ver, new[] { "qué ves", "mirá la pantalla", "mira la pantalla", "mirá esto", "mira esto" } },
    { Intento.Explicar, new[] { "explicame esto", "explícame esto", "explicame el error", "explícame el error", "qué significa este error" } },
    { Intento.Resumir, new[] { "resumí esto", "resume esto", "resumilo", "resúmelo" } },
    { Intento.Seguir, new[] { "seguí", "sigue", "seguimos", "otra pregunta" } },
    { Intento.Chat, new[] { "llevalo al chat", "llévalo al chat", "mandalo al chat", "mándalo al chat", "pasalo al chat", "pásalo al chat" } },
    { Intento.Callar, new[] { "callate", "cállate", "silencio", "basta" } },
  };

  static readonly Dictionary<Intento, string> Fijos = new Dictionary<Intento, string> {
    { Intento.Analizar, "Mirá lo que estoy haciendo en esta ventana y decime lo más importante o qué haría a continuación." },
    { Intento.Ver, "Contame qué ves en la pantalla." },
    { Intento.Explicar, "Explicame lo que muestra esta ventana; si hay un error, qué significa y cómo lo arreglo." },
    { Intento.Resumir, "Resumí lo que hay en esta ventana." },
  };

  static SpeechRecognizer oido, dictado;
  static SpeechSynthesizer voz;
  static int trabajando;
  static volatile bool pausado;
  static Pedido ultimo;
  static readonly EventWaitHandle salir = new EventWaitHandle(false, EventResetMode.ManualReset, "VibeIslandJarvisSalir");

  static int Main(string[] args) {
    Consola.Preparar(args.Length > 0);
    Contexto.Preparar();
    Directory.CreateDirectory(Home);
    C = Config.Cargar(Path.Combine(Base, "jarvis.json"));
    Grabadora.Voz = (float)C.UmbralVoz;
    if (args.Length > 0) return Comandos.Ejecutar(args);

    bool primero;
    using (var unico = new Mutex(true, "VibeIslandJarvis", out primero)) {
      if (!primero) return 0;
      salir.Reset();
      try {
        Contexto.Limpiar();
        Relevar();
        new Thread(Vigia) { IsBackground = true }.Start();
        Piper.Preparar();
        Isla.Voz("", true);
        Log("escuchando: di \"" + C.Palabras[0] + "\"");
      } catch (Exception ex) {
        Log("no pude arrancar: " + ex);
        Isla.Aviso("No pude arrancar", "Jarvis no pudo usar el reconocimiento de voz de Windows: " + ex.Message);
        return 1;
      }
      salir.WaitOne();
      Isla.Voz("");
      Piper.Apagar();
      Whisper.Apagar();
      Log("chau");
      return 0;
    }
  }

  // ---------- oído ----------
  public static SpeechRecognizer CrearOido() {
    var r = new SpeechRecognizer(new Lang(C.Idioma));
    r.Constraints.Add(new SpeechRecognitionListConstraint(C.Palabras, Intento.Escuchar.ToString()));
    foreach (var par in Frases)
      r.Constraints.Add(new SpeechRecognitionListConstraint(
        C.Palabras.SelectMany(p => par.Value.Select(f => p + " " + f)).ToArray(), par.Key.ToString()));
    var compilado = Winrt.Esperar(r.CompileConstraintsAsync());
    if (compilado.Status != SpeechRecognitionResultStatus.Success)
      throw new InvalidOperationException("la gramática no compiló (" + compilado.Status + ")");
    try { r.ContinuousRecognitionSession.AutoStopSilenceTimeout = TimeSpan.FromHours(12); } catch { }
    try { r.Timeouts.InitialSilenceTimeout = TimeSpan.FromHours(12); } catch { }
    return r;
  }

  // ---------- relevo de oídos ----------
  // El reconocedor de Windows (compilación 26300) se queda sordo sin avisar: a veces a los pocos
  // segundos de arrancar, a veces justo después de detectar voz. Sigue en "Capturing", no da
  // resultados y su StopAsync no vuelve; un oído recién armado sí oye. Por eso Jarvis no retoma el
  // mismo oído: tras QuietoMs sin novedades arma uno nuevo, lo prende y recién después suelta el
  // anterior (conviven SolapeMs, así no queda hueco). Medido el 7/12/2026 con voz real: 6 de 8
  // "Jarvis" oídos así; el oído único de antes llevaba 29 horas prendido sin oír nada.
  const int QuietoMs = 3000, SolapeMs = 1200;
  static readonly object cerrojoOido = new object(), cerrojoResultado = new object();
  static readonly System.Diagnostics.Stopwatch reloj = System.Diagnostics.Stopwatch.StartNew();
  static long ultimoSonido, hablaDesde, finDesde, ultimoResultado;
  static string ultimoTexto = "";

  static void Sono() { Interlocked.Exchange(ref ultimoSonido, reloj.ElapsedMilliseconds); }

  /// <summary>Arma un oído, lo prende y suelta el anterior. Tira si Windows no deja escuchar.</summary>
  static void Relevar() {
    var nuevo = CrearOido();
    try {
      nuevo.StateChanged += (s, e) => AlCambiar(e.State);
      nuevo.ContinuousRecognitionSession.ResultGenerated += (s, e) => AlResultado(e.Result);
      if (!Winrt.Esperar(nuevo.ContinuousRecognitionSession.StartAsync(), 5000)) throw new TimeoutException("el oído no arrancó");
    } catch { Soltar(nuevo, 0); throw; }
    var viejo = oido;
    oido = nuevo;
    Interlocked.Exchange(ref hablaDesde, 0);
    Sono();
    if (viejo != null) Soltar(viejo, SolapeMs);
  }

  /// <summary>Apaga un oído en segundo plano y sin esperarlo de más: uno sordo no contesta al StopAsync.</summary>
  static void Soltar(SpeechRecognizer viejo, int enMs) {
    ThreadPool.QueueUserWorkItem(_ => {
      if (enMs > 0) Thread.Sleep(enMs);
      try { Winrt.Esperar(viejo.ContinuousRecognitionSession.StopAsync(), 3000); } catch { }
      try { viejo.Dispose(); } catch { }
    });
  }

  static void AlCambiar(SpeechRecognizerState estado) {
    Sono();
    if (estado == SpeechRecognizerState.SpeechDetected) {
      Interlocked.Exchange(ref finDesde, 0);
      Interlocked.Exchange(ref hablaDesde, reloj.ElapsedMilliseconds);
    } else if (estado == SpeechRecognizerState.SoundEnded && Interlocked.Read(ref hablaDesde) != 0) {
      Interlocked.Exchange(ref finDesde, reloj.ElapsedMilliseconds);
    }
  }

  static void AlResultado(SpeechRecognitionResult r) {
    Sono();
    Interlocked.Exchange(ref hablaDesde, 0);
    lock (cerrojoResultado) { // durante el solape los dos oídos pueden dar la misma frase
      var ahora = reloj.ElapsedMilliseconds;
      var texto = r.Text ?? "";
      if (texto != "" && texto == ultimoTexto && ahora - ultimoResultado < 1500) return;
      ultimoTexto = texto;
      ultimoResultado = ahora;
    }
    AlOir(r);
  }

  static void Pausar() {
    lock (cerrojoOido) {
      pausado = true;
      var viejo = oido;
      oido = null;
      if (viejo == null) return;
      // Si contesta, queda apagado del todo antes de que arranque el dictado; uno sordo se suelta aparte.
      var apagado = false;
      try { apagado = Winrt.Esperar(viejo.ContinuousRecognitionSession.StopAsync(), 1500); } catch { }
      if (!apagado) { Soltar(viejo, 0); return; }
      try { viejo.Dispose(); } catch { }
    }
  }

  static void Reanudar() {
    lock (cerrojoOido) {
      pausado = false;
      try { Relevar(); }
      catch (Exception ex) { Log("no pude volver a escuchar: " + ex.Message); Sono(); }
    }
  }

  static void Vigia() {
    var fallas = 0;
    while (!salir.WaitOne(fallas > 0 ? 10000 : 250)) {
      if (pausado) continue;
      var ahora = reloj.ElapsedMilliseconds;
      var habla = Interlocked.Read(ref hablaDesde);
      var fin = Interlocked.Read(ref finDesde);
      // Trabado: detectó voz y no dio ningún resultado, ni siquiera un descarte.
      var trabado = habla != 0 && ((fin != 0 && ahora - fin > 2000) || ahora - habla > 6000);
      if (!trabado && ahora - Interlocked.Read(ref ultimoSonido) < QuietoMs) continue;
      lock (cerrojoOido) {
        if (pausado) continue;
        try { Relevar(); fallas = 0; }
        catch (Exception ex) {
          if (fallas++ == 0) Log("no pude armar un oído nuevo (" + ex.Message + "); sigo probando");
          Sono();
        }
      }
    }
  }

  public static Intento? Intencion(SpeechRecognitionResult r) {
    if (r.Constraint == null || r.Confidence == SpeechRecognitionConfidence.Rejected || r.RawConfidence < C.Confianza) return null;
    Intento i;
    return Enum.TryParse(r.Constraint.Tag, out i) ? i : (Intento?)null;
  }

  static void AlOir(SpeechRecognitionResult r) {
    var i = Intencion(r);
    if (i == null) {
      // Oyó una de sus frases pero no se animó: queda en el registro para calibrar la confianza.
      if (r.Constraint != null && !string.IsNullOrEmpty(r.Text))
        Log("oí \"" + r.Text + "\" pero lo ignoré (" + r.RawConfidence.ToString("0.00") + (r.Confidence == SpeechRecognitionConfidence.Rejected
          ? ", Windows lo descartó)" : " < " + C.Confianza.ToString("0.00") + ")"));
      return;
    }
    Log("oí \"" + r.Text + "\" (" + r.RawConfidence.ToString("0.00") + ")");
    if (i == Intento.Callar) { Silenciar(); Isla.Voz(""); return; }
    if (Interlocked.CompareExchange(ref trabajando, 1, 0) != 0) return;
    var ventana = Contexto.AlFrente();
    var intento = i.Value;
    ThreadPool.QueueUserWorkItem(_ => {
      try { Atender(intento, ventana); }
      catch (Exception ex) { Log("falló: " + ex); Decir("Algo falló. Fijate en el registro de Jarvis."); }
      finally { if (pausado) Reanudar(); Interlocked.Exchange(ref trabajando, 0); }
    });
  }

  static void Atender(Intento i, Contexto.Ventana ventana) {
    Silenciar();
    Piper.Preparar();
    var escucha = i == Intento.Escuchar || i == Intento.Seguir;
    if (escucha) Whisper.Preparar();
    Isla.Voz(escucha ? "escuchando" : "pensando");
    Sonar("Speech On");
    Pedido p;
    if (escucha) {
      Pausar();
      var dicho = Dictar();
      Reanudar();
      if (string.IsNullOrWhiteSpace(dicho)) { Isla.Voz(""); Sonar("Speech Off"); return; }
      p = Interpretar(dicho, i == Intento.Seguir, ventana);
    } else if (i == Intento.Chat) {
      if (ultimo == null) { Decir("Todavía no me pediste nada."); return; }
      p = ultimo;
      p.AlChat = true;
    } else {
      p = new Pedido { Texto = Fijos[i], Ventana = ventana, ConTexto = i != Intento.Ver, ConImagen = i == Intento.Ver };
    }
    Responder(p);
  }

  /// <summary>Junta lo que hace falta, se lo da a Claude (o a la ventana de Claude) y contesta.</summary>
  public static string Responder(Pedido p) {
    Log("pedido: " + p.Texto);
    Isla.Voz("pensando");
    ultimo = p;
    Isla.Tarea("Jarvis: " + p.Texto, "running");
    if (p.TextoPantalla == null && p.Imagen == null) Contexto.Completar(p);
    string dicho;
    try {
      if (p.AlChat) {
        dicho = Chat.Pegar(p)
          ? (C.ChatEnviar ? "Listo, se lo mandé a Claude." : "Te lo dejé en el chat de Claude.")
          : "No encontré la ventana de Claude abierta.";
      } else {
        var r = Cerebro.Preguntar(p);
        Log("respuesta" + (r.Error ? " (error)" : "") + ": " + r.Texto + (r.Uso != null ? "  [" + r.Uso + "]" : ""));
        dicho = r.Texto;
        if (!r.Error) Isla.Aviso(Recortar(p.Texto, 80), r.Texto);
      }
    } finally { Contexto.Olvidar(p); }
    Isla.Tarea("Jarvis: " + p.Texto, "completed");
    Decir(dicho);
    return dicho;
  }

  public static string Dictar() {
    if (Whisper.Activo) {
      var wav = Path.Combine(Home, "dictado.wav");
      try {
        if (!Grabadora.Grabar(wav, 7, 1.4, 25)) { Log("dictado: no oí ninguna pregunta"); return ""; }
        Isla.Voz("pensando");
        var texto = Whisper.Texto(wav);
        if (texto != null) { Log("dictado (Whisper): \"" + texto + "\""); return texto; }
        Decir("No pude pasar a texto lo que dijiste. Probá de nuevo.");
        return "";
      } finally { try { File.Delete(wav); } catch { } }
    }
    if (dictado == null) {
      dictado = new SpeechRecognizer(new Lang(C.Idioma));
      dictado.Constraints.Add(new SpeechRecognitionTopicConstraint(SpeechRecognitionScenario.Dictation, "dictado"));
      Winrt.Esperar(dictado.CompileConstraintsAsync());
      dictado.Timeouts.InitialSilenceTimeout = TimeSpan.FromSeconds(6);
      dictado.Timeouts.EndSilenceTimeout = TimeSpan.FromSeconds(1.2);
    }
    try {
      var r = Winrt.Esperar(dictado.RecognizeAsync());
      Log("dictado: " + r.Status + " \"" + r.Text + "\"");
      if (r.Status == SpeechRecognitionResultStatus.Success) return r.Text;
      // "Unknown" apenas detecta voz: el servicio de dictado en línea de Windows no contestó.
      if (r.Status != SpeechRecognitionResultStatus.TimeoutExceeded && r.Status != SpeechRecognitionResultStatus.UserCanceled)
        Decir("El dictado de Windows falló y no pude tomar tu pregunta. Las frases fijas sí andan, por ejemplo: Jarvis, analizá esto.");
      return "";
    } catch (Exception ex) {
      if (ex.HResult != unchecked((int)0x80045509)) throw;
      Decir("Para preguntas libres prendé el reconocimiento de voz en línea, en Configuración, Privacidad, Voz. " +
            "Mientras tanto podés decir: Jarvis, analizá esto.");
      return "";
    }
  }

  /// <summary>Lee del pedido dicho adónde va, cuánto pensar y qué mirar de la pantalla.</summary>
  public static Pedido Interpretar(string dicho, bool seguir, Contexto.Ventana ventana) {
    var t = SinTildes(dicho.ToLowerInvariant());
    var p = new Pedido { Texto = dicho.Trim(), Seguir = seguir, Ventana = ventana };
    var chat = new Regex(@"\b(al|en el|en mi) chat\b|\b(manda|pasa)(selo|le|lo) a claude\b");
    if (chat.IsMatch(t)) {
      p.AlChat = true;
      p.Texto = Regex.Replace(p.Texto, @"[,.]?\s*\b(al|en el|en mi) chat\b|\b(m[aá]nda|p[aá]sa)(selo|le|lo) a claude\b", "", RegexOptions.IgnoreCase).Trim(' ', ',', '.');
    }
    p.AFondo = Regex.IsMatch(t, @"\ba fondo\b|\bp[ie]nsalo bien\b|\ben detalle\b");
    p.ConImagen = Regex.IsMatch(t, @"\b(pantalla|imagen|foto|captura|diseno|que ves|como se ve)\b");
    p.ConTexto = !p.ConImagen && Regex.IsMatch(t,
      @"\b(esto|esta|este|aca|aqui|ventana|error|codigo|pagina|texto|lo que (estoy|tengo))\b|\b(analiz|mira|lee|revis|resum|explic|corregi)");
    return p;
  }

  // ---------- voz ----------
  static void Voz() {
    voz = new SpeechSynthesizer();
    voz.SetOutputToDefaultAudioDevice();
    var elegida = voz.GetInstalledVoices().Where(v => v.Enabled).Select(v => v.VoiceInfo)
      .OrderByDescending(v => C.Voz != "" && v.Name.IndexOf(C.Voz, StringComparison.OrdinalIgnoreCase) >= 0)
      .ThenByDescending(v => v.Culture.Name.StartsWith(C.Idioma.Substring(0, 2)))
      .FirstOrDefault();
    if (elegida != null) voz.SelectVoice(elegida.Name);
    voz.Rate = Math.Max(-10, Math.Min(10, C.Velocidad));
    // Solo lo que dice ahora apaga el borde: lo cortado por un pedido nuevo ya no es "hablando".
    voz.SpeakCompleted += (s, e) => { if (e.Prompt == hablando) Isla.Voz(""); };
  }

  public static void Decir(string texto) {
    if (string.IsNullOrWhiteSpace(texto) || !C.Hablar) { Isla.Voz(""); return; }
    if (voz == null) Voz();
    var mio = Silenciar();
    Isla.Voz("hablando");
    var leer = ParaLeer(texto);
    if (!Piper.Activa) { lock (cerrojoVoz) if (mio == turno) hablando = voz.SpeakAsync(leer); return; }
    // Piper arma un tramo mientras suena el anterior; la voz de Windows los reproduce en fila.
    Piper.Limpiar();
    foreach (var tramo in Piper.Tramos(leer)) {
      var wav = Piper.Wav(tramo);
      var pb = new PromptBuilder(voz.Voice.Culture);
      if (wav != null) pb.AppendAudio(new Uri(wav), tramo); else pb.AppendText(tramo);
      lock (cerrojoVoz) {
        if (mio != turno) return; // lo callaron o llegó otro pedido mientras armaba el tramo
        if (hablando != null && hablando.IsCompleted) Isla.Voz("hablando");
        hablando = voz.SpeakAsync(pb);
      }
    }
  }

  static Prompt hablando;
  static int turno;
  static readonly object cerrojoVoz = new object();

  /// <summary>Corta lo que estaba diciendo y lo que faltaba armar, sin tocar el borde de la isla:
  /// solo lo que dice ahora lo apaga al terminar (ver Voz()).</summary>
  static int Silenciar() {
    lock (cerrojoVoz) {
      hablando = null;
      if (voz != null) voz.SpeakAsyncCancelAll();
      return ++turno;
    }
  }

  /// <summary>Espera a que termine de hablar (para la línea de comandos).</summary>
  public static void Callado() {
    while (hablando != null && !hablando.IsCompleted) Thread.Sleep(100);
    Isla.Voz("");
  }

  static string ParaLeer(string texto) {
    var t = Regex.Replace(texto, @"```[\s\S]*?```", " ");
    t = Regex.Replace(t, @"\[([^\]]+)\]\([^)]+\)", "$1");
    t = Regex.Replace(t, @"[*_`#>|]+", "");
    return Regex.Replace(t, @"\s+", " ").Trim();
  }

  static void Sonar(string nombre) {
    try {
      var wav = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Media", nombre + ".wav");
      if (File.Exists(wav)) new SoundPlayer(wav).Play();
    } catch { }
  }

  // ---------- utilidades ----------
  public static string SinTildes(string s) {
    var d = s.Normalize(NormalizationForm.FormD);
    return new string(d.Where(c => System.Globalization.CharUnicodeInfo.GetUnicodeCategory(c) != System.Globalization.UnicodeCategory.NonSpacingMark).ToArray());
  }

  public static string Recortar(string s, int max) {
    if (s == null) return "";
    return s.Length <= max ? s : s.Substring(0, max - 1).TrimEnd() + "…";
  }

  static readonly object registro = new object();
  public static void Log(string linea) {
    lock (registro) {
      try {
        var f = Path.Combine(Home, "jarvis.log");
        if (File.Exists(f) && new FileInfo(f).Length > 256 * 1024) {
          var resto = File.ReadAllLines(f);
          File.WriteAllLines(f, resto.Skip(resto.Length / 2));
        }
        File.AppendAllText(f, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + "  " + linea + Environment.NewLine);
      } catch { }
    }
    Consola.Escribir(linea);
  }

  public static void Terminar() { salir.Set(); }
}
