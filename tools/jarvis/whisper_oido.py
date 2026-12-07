# Vibe Island: Jarvis. Pasa a texto lo que le dijiste después de "Jarvis", con Whisper y sin internet
# (el dictado en línea de Windows falla apenas detecta voz en esta PC).
# Lo arranca Dictado.cs con el Python de tools\jarvis\voces\piper (lo instala voces.cmd).
# Por stdin llega una línea JSON por grabación: {"modelo", "audio", "idioma"}; sin "audio" solo carga el modelo.
# Por stdout contesta una línea JSON: {"texto": "..."} o {"error": "..."}.
import json
import os
import sys

import wave

import numpy as np
from faster_whisper import WhisperModel

modelos = {}


def leer(ruta):
    """El .wav (PCM de 16 bits) como lo quiere Whisper: mono, 16 kHz, de -1 a 1. Sin PyAV ni ffmpeg."""
    with wave.open(ruta, "rb") as w:
        if w.getsampwidth() != 2:
            raise ValueError("el audio no es PCM de 16 bits")
        canales, ritmo = w.getnchannels(), w.getframerate()
        a = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768.0
    if canales > 1:
        a = a.reshape(-1, canales).mean(axis=1)
    if ritmo != 16000 and len(a):
        a = np.interp(np.arange(0, len(a), ritmo / 16000.0), np.arange(len(a)), a).astype(np.float32)
    return a


for linea in sys.stdin:
    try:
        p = json.loads(linea.lstrip("\ufeff"))
        modelo = modelos.get(p["modelo"])
        if modelo is None:
            hilos = max(2, min(8, (os.cpu_count() or 4) // 2))
            modelo = modelos[p["modelo"]] = WhisperModel(p["modelo"], device="cpu", compute_type="int8", cpu_threads=hilos)
        texto = ""
        if p.get("audio"):
            # vad_filter saca los silencios y los ruidos: de una grabación sin voz sale texto vacío.
            tramos, _ = modelo.transcribe(leer(p["audio"]), language=p.get("idioma", "es"), beam_size=3, vad_filter=True,
                                          condition_on_previous_text=False, without_timestamps=True)
            # Con ruido y sin voz Whisper inventa frases sueltas ("Adiós.", "Gracias."): no pasan los
            # tramos que él mismo marca como probable silencio o que le salieron muy inseguros.
            texto = " ".join(t.text.strip() for t in tramos if t.no_speech_prob < 0.6 and t.avg_logprob > -1.0).strip()
        print(json.dumps({"texto": texto}, ensure_ascii=False), flush=True)
    except Exception as ex:  # una grabación rota no apaga el dictado
        print(json.dumps({"error": " ".join(str(ex).split())}, ensure_ascii=False), flush=True)
