"""Master the private Sound takes for the postgame room."""
from pathlib import Path
import subprocess
import wave
import numpy as np

source = Path.home() / ".codex" / "terminalok-audio" / "desk3d"
output = Path(__file__).resolve().parents[3] / "web/desk3d/public/audio"

def read(name):
    with wave.open(str(source / (name + ".wav")), "rb") as w:
        assert w.getframerate() == 48000 and w.getnchannels() == 2 and w.getsampwidth() == 2
        return np.frombuffer(w.readframes(w.getnframes()), "<i2").astype("f4").reshape(-1, 2) / 32768

def render(samples, name, peak):
    data = samples.copy()
    # Keep the tactile attacks intact. The last 10 ms are already quiet.
    data[:144] *= np.linspace(0, 1, 144)[:, None]
    data[-480:] *= np.linspace(1, 0, 480)[:, None]
    data *= peak / np.max(np.abs(data))
    fmt = ["-b:a", "160k"] if name.endswith(".mp3") else ["-ar", "24000", "-ac", "1"]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", "48000", "-ac", "2",
                    "-i", "-", *fmt, "-map_metadata", "-1", str(output / name)],
                   input=data.astype("<f4").tobytes(), check=True)

# 16 bars at 120 BPM. The final pickup and rest belong to the phrase.
render(read("cats-band")[:32 * 48000], "cats.mp3", .82)
fx = read("cats-paws")
for name, start, stop in [("tap", 0, .23), ("bat", 1.24, 1.51),
                          ("hop", 2.54, 2.9), ("kiss", 3.70, 4.18)]:
    render(fx[round(start * 48000):round(stop * 48000)], "cats-" + name + ".wav", .65)
