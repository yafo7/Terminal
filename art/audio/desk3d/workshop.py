"""Cut the approved local 1228 takes. Masters stay private, only game MP3s ship."""
import argparse
import json
import subprocess
import wave
from pathlib import Path
import numpy as np

root = Path(__file__).resolve().parents[3] / "web" / "desk3d"
raw = Path.home() / ".codex" / "terminalok-audio" / "desk3d"
out = root / "public/audio/workshop"
out.mkdir(parents=True, exist_ok=True)
lines = json.loads((root / "workshop-script.json").read_text("utf8"))["lines"]
parser = argparse.ArgumentParser()
parser.add_argument("--take", help="Only cut this master, leaving all other clips untouched")
selected = parser.parse_args().take
table = root / "workshop-tracks.json"
timing = json.loads(table.read_text("utf8")) if selected else {}

def master(name, samples, hz, role):
    filt = "highpass=f=85,lowpass=f=10100"
    if role == "p":
        filt += ",equalizer=f=400:t=q:w=0.8:g=3,equalizer=f=6200:t=q:w=1:g=-3"
    else:
        filt += ",atempo=1.055"
    if role == "f":
        filt += ",highpass=f=300,lowpass=f=3500"
    filt += ",acompressor=threshold=0.14:ratio=2.1:attack=6:release=95:makeup=1.45,alimiter=limit=0.85:level=0"
    data = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "f32le", "-ar", str(hz), "-ac", "1",
                           "-i", "-", "-af", filt, "-ar", "24000", "-f", "s16le", "-"],
                          input=samples.astype("<f4").tobytes(), capture_output=True, check=True).stdout
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", "24000", "-ac", "1",
                    "-i", "-", "-b:a", "96k", "-map_metadata", "-1", str(out / (name+".mp3"))], input=data, check=True)
    timing[name] = round(len(data)/48)

masters = {"i":"inv", "r":"res2", "p":"soft", "f":"fyykana"}
for take in dict.fromkeys(row.get("take",masters[row["role"]]) for row in lines.values()):
    if selected and take != selected:
        continue
    src = raw / ("wk1228-" + take + ".wav")
    with wave.open(str(src), "rb") as wav:
        hz = wav.getframerate()
        assert wav.getsampwidth() == 2
        x = np.frombuffer(wav.readframes(wav.getnframes()), "<i2").astype("f4").reshape(-1,wav.getnchannels()).mean(1)/32768
    step = hz//100
    amp = np.sqrt(np.square(x[:len(x)//step*step]).reshape(-1, step).mean(1))
    smooth = np.convolve(amp, np.ones(14)/14, "same")
    rows = [(k,r) for k,r in lines.items() if r.get("take",masters[r["role"]]) == take]
    # The continuation starts with 83 ms of the previous utterance.
    cuts = [20 if take == "review" else 0]
    for (_, a), (_, b) in zip(rows,rows[1:]):
        mid = round((a["end"]+b["start"])*50)
        choices = np.arange(mid-40,mid+41)
        index = choices[np.argmin(smooth[choices]+np.abs(choices-mid)*.000003)]
        if smooth[index] > .001: print("Check boundary", a["zh"][:12], index/100, smooth[index])
        cuts.append(index)
    cuts.append(len(amp))
    for (name, row), begin, end in zip(rows, cuts, cuts[1:]):
        soft = row["role"]=="p"
        active = np.where(amp[begin:end] > max(.00002 if soft else .001,amp[begin:end].max()*.01))[0] + begin
        assert len(active)>15, name
        start = max(begin,int(active[0])-11)
        stop = min(end,int(active[-1])+19)
        if soft:
            # Breathing is close to the noise floor of this quiet take.
            # Use the auditioned phrase boundaries and leave the tail intact.
            start=max(begin,round(row["start"]*100)-14)
            stop=min(end,round(row["end"]*100)+17)
        part = x[start*step:stop*step].copy()
        part *= (.072 if soft else .096) / np.sqrt((part*part).mean())
        part[:step] *= np.linspace(0,1,step)
        part[-step:] *= np.linspace(1,0,step)
        master(name, part, hz, row["role"])
        print(name, start/100, stop/100, timing[name], flush=True)
table.write_text(json.dumps(timing,indent=2)+"\n",encoding="utf8",newline="\n")
