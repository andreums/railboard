"""Proceso de inferencia: el único que carga onnxruntime y Piper.

Recibe una petición JSON por línea en stdin y responde otra en stdout. El proceso
principal lo mata cuando está inactivo, que es la forma fiable de devolver la RAM.
"""
import gc
import json
import os
import sys
import wave
from collections import OrderedDict


def main():
    import onnxruntime
    try:
        from piper_tts import PiperVoice, SynthesisConfig
    except ImportError:  # versiones anteriores a 1.5
        from piper import PiperVoice
        from piper.config import SynthesisConfig

    max_models = int(os.environ.get("VOICE_MAX_MODELS") or 2)
    threads = int(os.environ.get("VOICE_THREADS") or 2)
    original = onnxruntime.SessionOptions

    def options():
        o = original()
        o.intra_op_num_threads = threads
        o.inter_op_num_threads = 1
        o.enable_cpu_mem_arena = False  # menos memoria retenida en equipos modestos
        return o

    onnxruntime.SessionOptions = options
    out = sys.stdout
    sys.stdout = sys.stderr  # nada ajeno al protocolo por stdout
    models = OrderedDict()

    for line in sys.stdin:
        try:
            req = json.loads(line)
            path = req["model"]
            if path not in models:
                while len(models) >= max_models:
                    models.popitem(last=False)
                    gc.collect()
                models[path] = PiperVoice.load(path)
            models.move_to_end(path)
            config = SynthesisConfig(length_scale=req.get("length_scale"), speaker_id=req.get("speaker_id"))
            with wave.open(req["out"], "wb") as wav:
                first = True
                for chunk in models[path].synthesize(req["text"], config):
                    if first:
                        wav.setnchannels(chunk.sample_channels)
                        wav.setsampwidth(chunk.sample_width)
                        wav.setframerate(chunk.sample_rate)
                        first = False
                    else:
                        wav.writeframes(bytes(int(chunk.sample_rate * req.get("sentence_silence", 0.25)) * chunk.sample_width))
                    wav.writeframes(chunk.audio_int16_bytes)
                if first:
                    raise ValueError("Piper no generó audio para ese texto")
            reply = {"ok": True}
        except Exception as err:  # el proceso sigue vivo para la siguiente petición
            reply = {"ok": False, "error": str(err)}
        out.write(json.dumps(reply) + "\n")
        out.flush()


if __name__ == "__main__":
    main()
