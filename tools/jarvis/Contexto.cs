// Vibe Island: Jarvis. Lo que Jarvis mira de tu PC, solo cuando se lo pedís: el título de la ventana
// que tenés al frente siempre (unas pocas palabras), el texto que se lee en ella (OCR de Windows, sin
// internet) si le pedís que analice o explique algo, y una captura chica solo si le preguntás por la
// pantalla o una imagen. Así gasta pocos tokens.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Windows.Foundation;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage;
using Lang = Windows.Globalization.Language;

static class Contexto {
  public class Ventana { public IntPtr Hwnd; public string Titulo = "", Proceso = ""; }

  [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out RECT r, int size);
  [DllImport("user32.dll")] static extern IntPtr SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();

  /// <summary>Medidas en píxeles reales, para que la captura caiga justo sobre la ventana.</summary>
  public static void Preparar() {
    try { if (SetProcessDpiAwarenessContext(new IntPtr(-4)) != IntPtr.Zero) return; } catch { }
    try { SetProcessDPIAware(); } catch { }
  }

  public static Ventana AlFrente() {
    var v = new Ventana { Hwnd = GetForegroundWindow() };
    if (v.Hwnd == IntPtr.Zero) return v;
    var s = new StringBuilder(512);
    GetWindowText(v.Hwnd, s, s.Capacity);
    v.Titulo = s.ToString().Trim();
    uint pid;
    GetWindowThreadProcessId(v.Hwnd, out pid);
    try { v.Proceso = Process.GetProcessById((int)pid).ProcessName; } catch { }
    return v;
  }

  /// <summary>Agrega al pedido el texto de la ventana o su captura, según lo que pidió.</summary>
  public static void Completar(Pedido p) {
    if (p.Ventana == null || (!p.ConTexto && !p.ConImagen)) return;
    using (var foto = Capturar(p.Ventana.Hwnd)) {
      if (foto == null) return;
      if (p.ConImagen) {
        p.Imagen = Path.Combine(Jarvis.Home, "pantalla.jpg");
        using (var chica = Reducir(foto, 1280, 1280)) GuardarJpeg(chica, p.Imagen, 80L);
      } else {
        try { p.TextoPantalla = Leer(foto); }
        catch (Exception ex) { Jarvis.Log("no pude leer la ventana: " + ex.Message); }
      }
    }
  }

  /// <summary>Borra la captura del pedido cuando ya se usó: la imagen de tu ventana no queda en el disco.</summary>
  public static void Olvidar(Pedido p) {
    if (p == null || p.Imagen == null) return;
    Borrar(p.Imagen);
    p.Imagen = null;
  }

  /// <summary>Al arrancar: lo que una versión anterior o un cierre a medias haya dejado.</summary>
  public static void Limpiar() {
    foreach (var nombre in new[] { "pantalla.jpg", "lectura.png", "dictado.wav", "diag.log" }) Borrar(Path.Combine(Jarvis.Home, nombre));
  }

  static void Borrar(string ruta) {
    try { if (File.Exists(ruta)) File.Delete(ruta); }
    catch (Exception ex) { Jarvis.Log("no pude borrar " + Path.GetFileName(ruta) + ": " + ex.Message); }
  }

  static Bitmap Capturar(IntPtr h) {
    RECT r;
    if (h == IntPtr.Zero || (DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0 && !GetWindowRect(h, out r))) return null;
    var zona = Rectangle.Intersect(Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom), System.Windows.Forms.SystemInformation.VirtualScreen);
    if (zona.Width < 40 || zona.Height < 40) return null;
    var foto = new Bitmap(zona.Width, zona.Height, PixelFormat.Format24bppRgb);
    using (var g = Graphics.FromImage(foto)) g.CopyFromScreen(zona.Location, System.Drawing.Point.Empty, zona.Size);
    return foto;
  }

  static Bitmap Reducir(Bitmap foto, int anchoMax, int altoMax) {
    var escala = Math.Min(1.0, Math.Min((double)anchoMax / foto.Width, (double)altoMax / foto.Height));
    var chica = new Bitmap(Math.Max(1, (int)(foto.Width * escala)), Math.Max(1, (int)(foto.Height * escala)), PixelFormat.Format24bppRgb);
    using (var g = Graphics.FromImage(chica)) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.DrawImage(foto, 0, 0, chica.Width, chica.Height);
    }
    return chica;
  }

  static void GuardarJpeg(Bitmap foto, string ruta, long calidad) {
    var jpeg = ImageCodecInfo.GetImageEncoders().First(c => c.FormatID == ImageFormat.Jpeg.Guid);
    using (var p = new EncoderParameters(1)) {
      p.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, calidad);
      foto.Save(ruta, jpeg, p);
    }
  }

  /// <summary>OCR de Windows: lee el texto de la ventana sin mandar la imagen a ningún lado.</summary>
  public static string Leer(Bitmap foto) {
    var motor = OcrEngine.TryCreateFromLanguage(new Lang(Jarvis.C.Idioma)) ?? OcrEngine.TryCreateFromUserProfileLanguages();
    if (motor == null) return null;
    var max = (int)OcrEngine.MaxImageDimension;
    var ruta = Path.Combine(Jarvis.Home, "lectura.png");
    using (var chica = Reducir(foto, max, max)) chica.Save(ruta, ImageFormat.Png);
    try {
      var archivo = Winrt.Esperar(StorageFile.GetFileFromPathAsync(ruta));
      var flujo = Winrt.Esperar(archivo.OpenAsync(FileAccessMode.Read));
      try {
        var decodificador = Winrt.Esperar(BitmapDecoder.CreateAsync(flujo));
        var imagen = Winrt.Esperar(decodificador.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8, BitmapAlphaMode.Premultiplied));
        try {
          var leido = Winrt.Esperar(motor.RecognizeAsync(imagen));
          return Jarvis.Recortar(string.Join("\n", leido.Lines.Select(l => l.Text)), Jarvis.C.MaxTextoPantalla);
        } finally { imagen.Dispose(); }
      } finally { flujo.Dispose(); }
    } finally { Borrar(ruta); }
  }
}

/// <summary>Esperar operaciones de Windows sin "await" (el C# de Windows no las sabe esperar).</summary>
static class Winrt {
  public static T Esperar<T>(IAsyncOperation<T> op) {
    using (var listo = new ManualResetEvent(false)) {
      op.Completed = (o, s) => listo.Set();
      listo.WaitOne();
    }
    return op.GetResults();
  }

  /// <summary>Como Esperar, pero se rinde a los `ms`: false si la operación no terminó a tiempo.</summary>
  public static bool Esperar(IAsyncAction op, int ms) {
    var listo = new ManualResetEvent(false); // sin using: la operación puede terminar después de rendirse
    op.Completed = (o, s) => listo.Set();
    if (!listo.WaitOne(ms)) return false;
    op.GetResults();
    return true;
  }

  public static void Esperar(IAsyncAction op) {
    using (var listo = new ManualResetEvent(false)) {
      op.Completed = (o, s) => listo.Set();
      listo.WaitOne();
    }
    op.GetResults();
  }
}

/// <summary>Jarvis no abre ventana; con argumentos escribe en la consola desde la que lo llamaste.</summary>
static class Consola {
  [DllImport("kernel32.dll")] static extern bool AttachConsole(int pid);
  [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int n);
  static bool activa;

  public static void Preparar(bool conArgumentos) {
    if (!conArgumentos) return;
    var salida = GetStdHandle(-11);
    if (salida == IntPtr.Zero || salida == new IntPtr(-1)) AttachConsole(-1);
    // En UTF-8 siempre (jarvis.cmd pone la consola en 65001), así las tildes salen bien.
    try { Console.SetOut(new System.IO.StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true }); } catch { }
    activa = true;
  }

  public static void Escribir(string linea) {
    if (!activa) return;
    try { Console.WriteLine(linea); } catch { }
  }
}
