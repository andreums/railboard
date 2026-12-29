"""Mediciones de railboard-voice. Se ejecuta contra un contenedor en marcha:

    python3 voice/scripts/benchmark.py <nombre-del-contenedor>

Usa solo la biblioteca estándar y habla con el servicio desde dentro del contenedor.
Vacía la caché de audio de ese contenedor.
"""
import json
import subprocess
import sys
import time

PROBE = r'''
import json, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
def call(path, body=None, method=None):
    req = urllib.request.Request("http://localhost:5050" + path, data=json.dumps(body).encode() if body else None, method=method, headers={"Content-Type": "application/json"})
    start = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            return res.status, int((time.perf_counter() - start) * 1000)
    except urllib.error.HTTPError as err:
        return err.code, int((time.perf_counter() - start) * 1000)
say = lambda text, voice="es_ES-davefx-medium": call("/synthesize", {"voice": voice, "text": text})
phrase = "El tren regional con destino a València Nord va a efectuar su entrada por la vía número dos."
call("/cache", method="DELETE")
out = {"primera síntesis (carga del modelo) ms": say(phrase)[1], "desde la caché ms": say(phrase)[1]}
warm = sorted(say(f"{phrase} Sector {i}.")[1] for i in range(9))
out["modelo cargado, mediana ms"], out["modelo cargado, máximo ms"] = warm[4], warm[-1]
out["perfil con efectos (moderna.es) ms"] = say(phrase, "moderna.es")[1]
with ThreadPoolExecutor(20) as pool:
    codes = [c for c, _ in pool.map(lambda i: say(f"Prueba simultánea {i}."), range(20))]
out["20 peticiones a la vez"] = {str(c): codes.count(c) for c in set(codes)}
call("/cache", method="DELETE")
print(json.dumps(out, ensure_ascii=False))
'''


def docker(*args):
    return subprocess.check_output(["docker", *args], text=True)


def memory(name):
    def read(file):
        return docker("exec", name, "cat", f"/sys/fs/cgroup/{file}")

    anon = dict(line.split() for line in read("memory.stat").splitlines())["anon"]
    return f"total {int(read('memory.current')) // 1048576} MB, propia {int(anon) // 1048576} MB"


if __name__ == "__main__":
    name = sys.argv[1]
    docker("restart", name)
    time.sleep(8)
    print("en reposo, sin modelo:", memory(name))
    for key, value in json.loads(docker("exec", name, "python", "-c", PROBE)).items():
        print(f"{key}: {value}")
    print("con el modelo cargado:", memory(name))
    print("pico:", int(docker("exec", name, "cat", "/sys/fs/cgroup/memory.peak")) // 1048576, "MB")
