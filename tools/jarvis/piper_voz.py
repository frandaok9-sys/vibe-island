# Vibe Island: Jarvis. Arma con Piper el .wav de cada frase sin volver a cargar la voz cada vez.
# Lo arranca Voz.cs con el Python de tools\jarvis\voces\piper (lo instala voces.cmd).
# Por stdin llega una línea JSON por frase: {"modelo", "texto", "salida", "lento", "hablante"};
# "lento" multiplica el ritmo propio de la voz (1 = como viene).
# Por stdout contesta una línea por frase: "ok" o "error: ...".
import json
import sys
import wave

from piper_tts import PiperVoice, SynthesisConfig

voces = {}

for linea in sys.stdin:
    try:
        p = json.loads(linea.lstrip("\ufeff"))  # .NET antepone un BOM si la consola está en UTF-8
        voz = voces.get(p["modelo"])
        if voz is None:
            voz = voces[p["modelo"]] = PiperVoice.load(p["modelo"])
        ajuste = SynthesisConfig(length_scale=voz.config.length_scale * p.get("lento", 1), speaker_id=p.get("hablante"))
        with wave.open(p["salida"], "wb") as wav:
            voz.synthesize_wav(p["texto"], wav, syn_config=ajuste)
        print("ok", flush=True)
    except Exception as ex:  # una frase rota no apaga la voz: Jarvis la dice con la de Windows
        print("error: " + " ".join(str(ex).split()), flush=True)
