"""Build the desk3d sound bank from original Sound WAVs. Requires numpy and ffmpeg."""
from pathlib import Path
import json
import subprocess
import sys
import wave
import numpy as np

HERE = Path(__file__).resolve().parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home()/'.codex/terminalok-audio/desk3d'
WEB = HERE.parents[2]/'web/desk3d'
OUT = WEB/'public/audio'
OUT.mkdir(exist_ok=True, parents=True)
SR = 48000
rng = np.random.default_rng(71098)
n = lambda sec: round(sec*SR)
time = lambda sec: np.arange(n(sec))/SR


def write(path, a, sr=SR):
    assert np.isfinite(a).all() and abs(a).max() <= 1
    with wave.open(str(path), 'wb') as w:
        w.setparams((1 if a.ndim == 1 else a.shape[1], 2, sr, 0, 'NONE', ''))
        w.writeframes(np.rint(a*32767).astype('<i2').tobytes())


def source(name, filters='anull', channels=1):
    raw = subprocess.check_output(['ffmpeg','-v','error','-i',SRC/(name+'.wav'),
        '-af',filters,'-ar',str(SR),'-ac',str(channels),'-f','f32le','-'])
    return np.frombuffer(raw, dtype='<f4').astype(float).reshape(-1,channels).squeeze()


def rms(a):
    return np.sqrt(np.mean(a*a))


def norm(a, level=.10, peak=.78):
    return a * min(level/rms(a), peak/abs(a).max())


def fades(a, attack=.006, release=.022):
    b = a.copy()
    for end, length in ((b, n(attack)), (b[::-1], n(release))):
        if length:
            end[:length] *= np.linspace(0,1,length).reshape(end[:length].shape[:1]+(1,)*(b.ndim-1))
    return b


def join(a, cross):
    # Rotate at the end of the overlap. Both sides of the file boundary
    # now correspond to consecutive samples of the same recording.
    m = n(cross)
    u = np.linspace(0,np.pi/2,m)[:,None]
    mix = np.cos(u)*a[-m:]+np.sin(u)*a[:m]
    return np.concatenate([a[m:-m],mix])


def noise(sec, lo, hi):
    x = rng.normal(size=n(sec))
    f = np.fft.rfftfreq(len(x),1/SR)
    x = np.fft.irfft(np.fft.rfft(x) / np.sqrt(1+(lo/(f+.01))**6+(f/hi)**6),len(x))
    return x/rms(x)


def add(a, b, start=0, gain=1):
    i = n(start)
    a[i:i+len(b)] += b[:len(a)-i]*gain


def sine(t, f):
    return np.sin(np.pi*2*f*t)


def loop(name, a):
    a = norm(a)
    tracks[name] = a
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-',
                    '-codec:a','libmp3lame','-b:a','160k',OUT/(name+'.mp3')],
                   check=True,input=a.astype('<f4').tobytes())


tracks = {}
for name, overlap in [('room',4),('studio',4.5),('lab',4),('flat',2),('hum',2),('rain',2.5)]:
    a = source(name,'highpass=f=45',2)
    if name == 'rain':
        # A scattered high layer of droplets follows the fine animated window rain.
        a = norm(a)
        for channel in a.T:
            channel += noise(30,900,4700)*.027
            for i in range(990):
                t = time(.06)
                pitch = rng.uniform(700,3700)
                drop = (sine(t,pitch*(1-.9*t)) + .72*rng.normal(size=len(t))) * np.exp(-t*rng.uniform(76,290))
                add(channel,drop,rng.uniform(0,29.94),.015+.25*rng.random()**6)
    loop(name,join(a,overlap))

# Repeated attacks in the jazz master are 24.2 seconds apart, in phase.
a = source('station','highpass=f=200,lowpass=f=4700',2)
start = n(.5)
stop = start+n(24.2)
u = np.linspace(0,1,start)[:,None]
loop('station',np.concatenate([a[start:stop-start],a[stop-start:stop]*(1-u)+a[:start]*u]))
a = source('record','highpass=f=65,lowpass=f=11000',2)[:n(42.5)]
for channel in a.T:
    channel += noise(42.5,330,7200)*.0007
    for i in range(140):
        t = time(.023)
        add(channel,rng.normal(size=len(t))*np.exp(-t*560),rng.uniform(.06,42.4),rng.uniform(.001,.015))
loop('record',fades(a,.006,.7))

# Speech is mixed separately. Level the quieter last plea before the handset bandpass.
call = source('call','highpass=f=315,lowpass=f=3300,equalizer=f=1360:t=q:w=1.3:g=3')
call *= np.interp(np.arange(len(call))/SR,[0,3.1,3.56,6.4,6.9,11],[1,1,1.56,1.56,2.15,2.15])
call = np.tanh(call*(.18/rms(call)))
call += noise(11.5,390,3200)*.006
tracks['call'] = norm(fades(call[n(.09):n(10.95)],.035,.26),.145)
# Preserve the word boundary in "Draw your | dream" for a slow GLB load.
voice = source('broadcast','atrim=start=1.69:end=2.78,asetpts=PTS-STARTPTS,atempo=0.77,highpass=f=100')
breakpoint = np.argmin(np.convolve(voice**2,np.ones(360),'same')[n(.59):n(.67)])+n(.59)
first = fades(voice[:breakpoint],.025,.004)
last = voice[breakpoint:]
freq = np.fft.rfftfreq(len(last),1/SR)
last = np.fft.irfft(np.fft.rfft(last)/np.sqrt(1+(320/(freq+.01))**6+(freq/3500)**8),len(last))
last = fades(last,.004,.04)
tracks['send'] = norm(first,.145)
tracks['receive'] = norm(last,.125)
for name in ('call','send','receive'):
    write(OUT/(name+'.wav'),tracks[name])

# Transient designer. All mechanical and paper cues share one mono PCM atlas.
bank = {}
for take, cuts in {
    'keys': [('key1',.31,.61),('key2',1.8,2.08),('key3',3.45,3.78),('enter',4.94,5.31)],
    'paper': [('peel',.98,1.47),('card',2.08,2.53),('leaf',2.67,3.6),('leather',4.07,5.38),
              ('folio',6.35,7.24),('turn',8.13,9.1),('cover',10.35,11.4)],
    'hardware': [('lift',.74,1.31),('hang',2.03,2.83),('lock',4.34,4.99),('shut',6.22,6.9),
                 ('brass',8.28,9.3),('switch',.925,1.14)],
    'work': [('slide',.11,1.58),('drawer',1.9,3.58),('case',4.2,5.96),('brush',7.11,8.55),('sleeve',8.71,10.12)]
}.items():
    raw = source(take,'highpass=f=85')
    for label, begin, end in cuts:
        x = fades(raw[n(begin):n(end)],.003,.05)
        bank[label] = norm(np.tanh(x*.25/rms(x)),.135,.78)

# Small diegetic sounds: mechanical resonances, radio, digital clock, tray servo.
t = time(.82)
bank['air'] = norm(noise(.82,110,880)*np.sin(np.pi*t/.82)**2)
bank['tray'] = norm(fades((.62*sine(t,530+24*sine(t,3)+64*t)+noise(.82,300,1940))*np.sin(t*np.pi/.82)**.55))
t = time(.96)
bank['scan'] = norm(fades((noise(.96,180,4200)+.38*sine(t,90+270*t))*(.66+.29*sine(t,56)),.025,.17))
t = time(.6)
bank['ceramic'] = norm(fades((sine(t,970)+.65*sine(t,2114)+.24*sine(t,3155))*np.exp(-t*14),.001))
t = time(.33)
bank['stylus'] = norm(fades(noise(.33,210,6100)*(.1+np.exp(-t*73)),.002,.08))
t = time(.85)
bell = np.zeros(n(1.22))
for i in range(13):
    tap = (sine(t,933+(i%2)*216)+.36*sine(t,1789+(i%2)*359)+.25*sine(t,3280))*np.exp(-t*11)
    add(bell,tap,i*.045,.74+rng.random()*.24)
bank['bell'] = norm(fades(bell,.002,.08))
t = time(4)
bank['static'] = norm(noise(4,440,4800)*(.88+.12*sine(t,2.25)+.05*sine(t,13)))
bank['motor'] = norm(.45*noise(4,110,550)+sine(t,91)+.25*sine(t,183))
bank['cloth'] = norm(noise(4,290,1600)*(.65+.35*sine(t,.5)))
bank['tune'] = norm(fades((noise(.6,370,3200)+sine(time(.6),450+1270*time(.6))*.31),.03,.19))
for label, duration, freq in [('tick',.078,1390),('beep',.11,1560),('long',1.5,1110),('busy',.21,440)]:
    t = time(duration)
    bank[label] = norm(fades(sine(t,freq)+.12*sine(t,freq*2),.006,min(.07,duration*.27)))
for d in range(10):
    row, col = divmod(d-1,3) if d else (3,1)
    t = time(.083)
    bank['digit'+str(d)] = norm(fades(sine(t,[697,770,852,941][row])+sine(t,[1209,1336,1477][col]),.006,.008))

atlas = []
cues = {}
cursor = 0
for key,a in bank.items():
    cues[key] = [round(cursor/SR,6),round(len(a)/SR,6)]
    atlas.extend([a,np.zeros(n(.035))])
    cursor += len(a)+n(.035)
write(OUT/'foley.wav',np.concatenate(atlas))
(WEB/'sound-cues.ts').write_text('// Generated by art/audio/desk3d/master.py. [offset, duration] in seconds.\n'
    +'export const cues = {\n'+''.join(f'  {key}: {json.dumps(value)},\n' for key,value in cues.items())
    +'} as const;\nexport type Cue = keyof typeof cues;\n',encoding='utf-8')
print(len(cues),'cues', {k:round(len(v)/SR,3) for k,v in tracks.items()})
