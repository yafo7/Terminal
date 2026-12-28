"""Build the desk3d sound bank from original Sound WAVs. Requires numpy and ffmpeg."""
from pathlib import Path
import json
import subprocess
import sys
import wave
import numpy as np

HERE = Path(__file__).resolve().parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else Path.home()/'.codex/terminalok-audio/desk3d'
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


def noise(sec, lo, hi, generator=rng):
    x = generator.normal(size=n(sec))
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


def opening_calls():
    # One dry take, three separate calls. Cut the ad-lib between "bill" and "anyway".
    raw = source('opening-1227','highpass=f=315,lowpass=f=3300,equalizer=f=1360:t=q:w=1.3:g=3')
    line_rng = np.random.default_rng(1227)
    for name, cuts in {
        'call': [(0.25,7.55)],
        'call2': [(9.15,15.65)],
        'call3': [(17.24,18.91),(19.81,23.54)],
    }.items():
        voice = np.concatenate([fades(raw[n(a):n(b)],.015,.03) for a,b in cuts])
        voice = np.tanh(voice*(.18/rms(voice)))
        voice += noise(len(voice)/SR,390,3200,line_rng)*.006
        write(OUT/(name+'.wav'),norm(fades(voice,.035,.19),.145))


def handoff_calls():
    # Preserve the two actors' pauses but trim the dead air ahead of each cue.
    line_rng = np.random.default_rng(271227)
    for name, take, start, end, tempo in (
        ('investigator','room-investigator-1227',.73,3.32,1.0),
        ('researcher','room-researcher-alt-1227',2.10,3.49,.86),
    ):
        filters = f'atrim=start={start}:end={end},asetpts=PTS-STARTPTS,atempo={tempo},highpass=f=315,lowpass=f=3300,equalizer=f=1360:t=q:w=1.3:g=3'
        voice = source(take,filters)
        voice = np.tanh(voice*(.18/rms(voice)))
        voice += noise(len(voice)/SR,390,3200,line_rng)*.006
        write(OUT/(name+'.wav'),norm(fades(voice,.035,.14),.145))


def lab_lines():
    # These takes continue the same two voices as the first phone call.
    hiss = np.random.default_rng(27121711)
    def band(a, low, high):
        f = np.fft.rfftfreq(len(a),1/SR)
        rolloff = np.sqrt(1+(low/(f+.01))**6+(f/high)**8)
        return np.fft.irfft(np.fft.rfft(a)/rolloff,len(a))
    def take(name,start,end,tempo):
        filters=f'atrim=start={start}:end={end},asetpts=PTS-STARTPTS,atempo={tempo},highpass=f=95'
        return source('lab-'+name+'-1227',filters)
    def emit(name,a,level=.145):
        write(OUT/(name+'.wav'),norm(fades(a,.026,.09),level))
    researcher=take('researcher',1.30,2.51,.87)
    emit('researcher-return',researcher)
    def line(a,low,high,amount):
        b=band(a,low,high)
        b=np.tanh(b*(.20/rms(b)))
        return b+noise(len(b)/SR,low,high,hiss)*amount
    emit('researcher-received',line(researcher,315,3280,.006))
    # Never splice the word at the cut. The receiving set plays the complete take.
    voice=take('broadcast',1.54,2.90,.9)
    emit('send',voice)
    emit('receive',line(voice,430,2900,.012),.125)
    studio_lines()


def studio_lines():
    # The caller speaks in Lab only. The two responses in the studio are
    # mutually exclusive. Keep the pauses outside each take controllable.
    def export(name, a, level):
        a=np.tanh(a*(level/rms(a)))
        write(OUT/(name+'.wav'),norm(fades(a,.020,.10),level))
    speaker=source('evening-investigator-1227','highpass=f=95')
    reply=np.concatenate([fades(speaker[n(1.12):n(1.82)],.02,.05),
                          fades(speaker[n(2.30):n(3.13)],.02,.08)])
    export('investigator-return',reply,.14)
    painter_lines()


def painter_lines():
    # Return visits use the same quiet performance as the full conversation.
    painter=source('wk1228-soft','highpass=f=85,lowpass=f=10100,equalizer=f=400:t=q:w=0.8:g=3,equalizer=f=6200:t=q:w=1:g=-3')
    for name,start,end in [('echo',.28,1.82),('puzzled',20.01,21.64)]:
        line=painter[n(start):n(end)]
        write(OUT/('painter-'+name+'.wav'),norm(fades(line,.018,.07),.077))


def title_and_lab():
    # The title take ends on a hard stop at 60 s. Exclude the silent tail.
    title = source('title-1229','highpass=f=48',2)[:n(60)]
    loop('title',join(title,1))

    # Three 8-bar phrases at 72 bpm. Preserve the clock across the seam.
    # The plucked bass is nearly sinusoidal: parallel saturation gives it
    # a little presence even on small notebook speakers.
    take = source('lab-1229','highpass=f=76,equalizer=f=380:t=q:w=.7:g=2.5',2)
    a = norm(join(take[:n(84)],4),.19)
    warm = np.tanh(4*a+.28)
    a += .092*(warm-warm.mean(axis=0))
    a += .095*np.roll(a[:,::-1],n(60/72/4),axis=0)
    loop('lab',a)
    for key in ('title','lab'):
        write(SRC/(key+'-master-1229.wav'),tracks[key])

    # Bring up the quiet rush separately from the relay transient. The
    # clock beeps are sampled from the game's clock on the Web Audio bus.
    raw = source('fly-in-1229','highpass=f=90,lowpass=f=6800',2)
    rush = raw[:n(1.54)]
    x = np.linspace(0,len(rush)-1,n(2))
    fx = np.zeros((n(2.24),2))
    air = np.column_stack([np.interp(x,np.arange(len(ch)),ch) for ch in rush.T])
    add(fx,norm(fades(air,.25,.16),.082,.50))
    add(fx,norm(fades(raw[n(1.55):n(1.77)],.009,.075),.07,.42),1.97)
    write(OUT/'approach.wav',fx)


tracks = {}
if '--title-only' in sys.argv:
    title_and_lab()
    sys.exit(0)
if '--painter-only' in sys.argv:
    painter_lines()
    sys.exit(0)
if '--studio-only' in sys.argv:
    studio_lines()
    sys.exit(0)
if '--lab-only' in sys.argv:
    lab_lines()
    sys.exit(0)
if '--handoff-only' in sys.argv:
    handoff_calls()
    sys.exit(0)
opening_calls()
if '--calls-only' in sys.argv:
    sys.exit(0)
handoff_calls()

title_and_lab()
for name, overlap in [('room',4),('studio',4.5),('flat',2),('hum',2),('rain',2.5)]:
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

# Preserve the original foley seed after separating the telephone noise.
rng.normal(size=n(11.5))
lab_lines()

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
