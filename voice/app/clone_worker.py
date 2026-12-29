"""Proceso de clonación: el único que carga torch. Mismo protocolo que worker.py.

{"op": "embed", "audio": …, "out": …}              muestra → timbre
{"op": "convert", "source": …, "embedding": …, "out": …}  audio de Piper → mismo audio con ese timbre
"""
import json
import os
import sys


def main():
    import torch

    from .converter import Converter, load_wav

    torch.set_num_threads(int(os.environ.get("VOICE_THREADS") or 2))
    out = sys.stdout
    sys.stdout = sys.stderr
    converter = None
    for line in sys.stdin:
        try:
            req = json.loads(line)
            converter = converter or Converter(os.environ.get("VOICE_CLONE_MODEL_DIR") or "/opt/railboard-clone")
            if req["op"] == "embed":
                torch.save(converter.embedding(load_wav(req["audio"], converter.rate)), req["out"])
            else:
                converter.convert(req["source"], torch.load(req["embedding"], weights_only=True), req["out"])
            reply = {"ok": True}
        except Exception as err:
            reply = {"ok": False, "error": str(err)}
        out.write(json.dumps(reply) + "\n")
        out.flush()


if __name__ == "__main__":
    main()
