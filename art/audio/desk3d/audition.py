"""Render a short stereo listening reel from the shipped game sounds only."""
from pathlib import Path
from functools import lru_cache
import re
import subprocess
import wave
import numpy as np

HERE = Path(__file__).resolve().parent
DESK = HERE.parents[2]/'web/desk3d'
FILES = DESK/'public/audio'
RATE = 48000
n = lambda s: round(s*RATE)
cues = {name: (float(start), float(length)) for name,start,length in
        re.findall(r'(\w+): \[([\d.]+), ([\d.]+)\]', (DESK/'sound-cues.ts').read_text('utf-8'))}
mix = np.zeros((n(48),2))


@lru_cache(None)
def decode(name):
    if name in cues:
        start, length = cues[name]
        return decode('foley')[n(start):n(start+length)]
    path = next(FILES.glob(name+'.*'))
    data = subprocess.check_output(['ffmpeg','-v','error','-i',path,'-ar','48000','-ac','2','-f','f32le','-'])
    return np.frombuffer(data,'<f4').reshape(-1,2)


def put(name, at, gain, pan=0, *, pitch=1, length=None, attack=.002, tail=.005, offset=0, automate=None):
    source = decode(name)[n(offset):]
    if pitch != 1:
        pos = np.arange(0,len(source)-1,pitch)
        source = np.column_stack([np.interp(pos,np.arange(len(source)),s) for s in source.T])
    count = min(n(length) if length else len(source), len(mix)-n(at))
    time = np.arange(count)/RATE
    env = np.minimum(1,np.minimum(time/attack,(count/RATE-time)/tail))
    if automate:
        env *= np.interp(time+at,*zip(*automate))
    stereo = np.sqrt([1-pan,1+pan])
    mix[n(at):n(at)+count] += source[np.arange(count)%len(source)]*stereo*(env*gain)[:,None]


# Room. The terminal and the handset are at different positions on the desk.
put('room',0,.29,length=21,attack=.75,tail=1.8,
    automate=[(2.2,1),(3.15,.22),(13.8,.22),(14.6,1),(20,1)])
put('flat',0,.21,length=20.9,attack=.75,tail=1.8)
for i,cue in enumerate(['key1','key3','key2','enter']):
    put(cue,.84+i*.154,.17 if i==3 else .11,-.1)
put('bell',2,.21,.32,pitch=.9)
put('lift',2.62,.35,.21)
put('call',3.08,.82,-.09)
put('hang',14.1,.31,.22)
put('air',15.18,.095)
put('card',15.2,.3,.26)
put('switch',16.21,.18,.18)
put('slide',16.245,.35,.18,pitch=1.65)
put('brass',17.21,.3,.16)
for i,digit in enumerate('11098'):
    put('digit'+digit,18.73+.108*i,.2,.17)
put('hang',19.33,.24,.2)
# Lab. The record and the tuner are independent sources.
put('hum',19.45,.24,.05,length=17.2,attack=1,tail=1)
put('lab',19.45,.27,length=17.2,attack=1,tail=1.25,
    automate=[(23,1),(23.6,.1),(28,.1),(28.6,1),(30,1),(30.4,.08)])
put('scan',20.13,.18,-.15)
put('tray',21.3,.18,.27)
put('card',21.94,.24,.27)
put('sleeve',22.55,.19,.25,pitch=1.5)
put('stylus',23.48,.21,.21)
put('record',23.52,.47,.22,length=4.75,attack=.17,tail=.32)
put('stylus',28.02,.17,.22)
put('tune',28.65,.2,.39)
put('static',28.66,.14,.39,length=2.22,attack=.19,tail=.52)
put('tune',30.22,.16,.39)
put('station',30.38,.47,.39,length=4.48,attack=.27,tail=.12)
put('switch',34.83,.24,-.38)
put('send',35.4,.89)
cut = 35.4+len(decode('send'))/RATE
put('tune',cut,.09,.34,pitch=1.45)
put('receive',cut+.018,.89,.28)
# Studio. Leave room after the last page for the rain to resolve.
put('rain',cut,.33,-.19,length=12,attack=.95,tail=1.8)
put('studio',cut,.27,length=12,attack=1.45,tail=2.15)
put('cloth',cut,.034,-.35,length=12,attack=.7,tail=2)
put('peel',38.46,.16,-.13,pitch=.78)
put('leather',38.58,.21,0,pitch=1.26)
put('turn',38.93,.22,.18,pitch=1.45)
put('turn',40.33,.23,.14,pitch=1.5)
put('brush',41.89,.27,-.42,pitch=1.55)
put('sleeve',42.27,.2,-.34,pitch=1.7)
put('folio',43.74,.22,-.18)

mix *= .83/np.max(abs(mix))
wav = HERE/'Terminal-OK.wav'
with wave.open(str(wav),'wb') as out:
    out.setparams((2,2,RATE,0,'NONE',''))
    out.writeframes(np.rint(mix*32767).astype('<i2').tobytes())
subprocess.run(['ffmpeg','-y','-v','error','-i',wav,'-codec:a','libmp3lame','-q:a','2',
                '-metadata','title=Terminal OK | Room, Lab, Studio',wav.with_suffix('.mp3')],check=True)

