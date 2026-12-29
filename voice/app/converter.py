"""Conversión de timbre: audio de Piper → el mismo audio con el timbre de una muestra.

Solo lo importa el proceso de clonación, que es el único que carga torch.
"""
import json
import subprocess
import wave
from pathlib import Path

import torch

from .openvoice.models import SynthesizerTrn


def load_wav(path, rate):
    """Cualquier audio → tensor mono float a `rate`, con FFmpeg."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-i", str(path), "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"],
                         capture_output=True, check=True, timeout=60).stdout
    return torch.frombuffer(bytearray(raw), dtype=torch.float32)


class Converter:
    def __init__(self, model_dir):
        model_dir = Path(model_dir)
        config = json.loads((model_dir / "config.json").read_text())
        self.data = config["data"]
        self.rate = self.data["sampling_rate"]
        self.model = SynthesizerTrn(0, self.data["filter_length"] // 2 + 1, n_speakers=self.data["n_speakers"], **config["model"]).eval()
        state = torch.load(model_dir / "checkpoint.pth", map_location="cpu", weights_only=True)
        self.model.load_state_dict(state["model"], strict=False)
        self.window = torch.hann_window(self.data["win_length"])

    def spectrogram(self, audio):
        n_fft, hop = self.data["filter_length"], self.data["hop_length"]
        pad = (n_fft - hop) // 2
        y = torch.nn.functional.pad(audio[None, None], (pad, pad), mode="reflect")[0]
        spec = torch.stft(y, n_fft, hop_length=hop, win_length=self.data["win_length"], window=self.window,
                          center=False, return_complex=True)
        return torch.sqrt(spec.real ** 2 + spec.imag ** 2 + 1e-6)

    @torch.inference_mode()
    def embedding(self, audio):
        return self.model.ref_enc(self.spectrogram(audio).transpose(1, 2)).unsqueeze(-1)

    def chunks(self, audio, longest=8.0, shortest=4.0):
        """Trozos de como mucho `longest` s, cortados en el punto más silencioso: la memoria no crece con el texto."""
        window = self.rate // 50  # 20 ms
        while len(audio) > longest * self.rate:
            low = int(shortest * self.rate)
            part = audio[low:int(longest * self.rate)]
            energy = part[: len(part) // window * window].reshape(-1, window).pow(2).mean(1)
            cut = low + int(energy.argmin()) * window + window // 2
            yield audio[:cut]
            audio = audio[cut:]
        yield audio

    @torch.inference_mode()
    def convert(self, source, target_embedding, out, tau=0.3):
        parts = list(self.chunks(load_wav(source, self.rate)))
        source_embedding = self.embedding(parts[0])
        torch.manual_seed(0)  # mismo texto y voz → mismo audio
        with wave.open(str(out), "wb") as wav:
            wav.setnchannels(1)
            wav.setsampwidth(2)
            wav.setframerate(self.rate)
            for part in parts:
                spec = self.spectrogram(part)
                result = self.model.voice_conversion(spec, torch.LongTensor([spec.size(-1)]), sid_src=source_embedding,
                                                     sid_tgt=target_embedding, tau=tau)[0][0, 0]
                wav.writeframes((result.clamp(-1, 1) * 32767).short().numpy().tobytes())
