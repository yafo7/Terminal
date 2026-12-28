import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { BINS, RadioSignal } from '../desk3d/radio-signal.ts';
import { radioUV } from '../desk3d/radio-scope.ts';
import { LOCK_MS, TURN_MS, RadioTuning } from '../desk3d/radio-tuning.ts';

test('number sweep and dial ease together, then settle without changing the selected station', () => {
  const dial = new RadioTuning();
  dial.update(0, '', 'search');
  assert.equal(dial.angle, 0);
  dial.submit(100, '0720,98.5');
  const advance = (t:number) => dial.update(100+t, '0720,98.5', 'noise');
  advance(LOCK_MS/2);
  assert.deepEqual([dial.channel,dial.mode], ['1325,102.3','search']);
  const halfway = dial.angle;
  advance(LOCK_MS);
  assert.deepEqual([dial.channel,dial.mode], ['0720,98.5','noise']);
  const peak = dial.angle;
  advance(TURN_MS);
  assert.ok(peak > dial.angle && dial.angle > halfway && halfway > 0);
  const rest = dial.angle;
  advance(5000);
  assert.equal(dial.angle,rest);
  dial.submit(6000,'0810,93.7');
  dial.update(6000+TURN_MS,'0810,93.7','tuned');
  assert.ok(dial.angle < rest);
  assert.equal(dial.mode,'tuned');
});

test('a repeat gets a small adjustment, rapid retunes start in place and reduced motion skips the sweep', () => {
  const dial = new RadioTuning();
  dial.submit(0,'xxx,yyy');
  dial.update(TURN_MS,'xxx,yyy','tuned');
  const rest = dial.angle;
  dial.submit(1000,'xxx,yyy');
  dial.update(1000+LOCK_MS,'xxx,yyy','tuned');
  assert.notEqual(dial.angle,rest);
  dial.update(1000+TURN_MS,'xxx,yyy','tuned');
  assert.equal(dial.angle,rest);
  dial.submit(2000,'0810,98.5');
  dial.update(2200,'0810,98.5','noise');
  const before = dial.angle;
  dial.submit(2200,'0720,88.5');
  dial.update(2200,'0720,88.5','noise');
  assert.equal(dial.angle,before);
  dial.update(2201,'0720,88.5','noise',true);
  assert.deepEqual([dial.channel,dial.mode],['0720,88.5','noise']);
});

test('the white trace scrolls left continuously in every reception state', () => {
  const signal = new RadioSignal();
  for (const mode of ['idle', 'search', 'noise', 'tuned'] as const) {
    const channel = mode === 'idle' ? '' : '0720,98.5';
    signal.sample(100, channel, mode);
    const old = signal.waveform.slice();
    const spectrum = signal.spectrum.slice();
    signal.sample(101, channel, mode);
    assert.deepEqual(signal.waveform.slice(0, -4), old.slice(4));
    assert.notDeepEqual(signal.waveform, old);
    assert.notDeepEqual(signal.spectrum, spectrum);
    assert.ok(signal.spectrum.every(x => x >= 0 && x <= 1));
    assert.ok(signal.waveform.every(x => Math.abs(x) <= 1));
    assert.deepEqual([signal.am, signal.fm], channel ? ['0720', '98.5'] : ['1930', '106.1']);
  }
});

test('retuning across bands settles the inactive digits and only the active signal drives the scope',()=>{
  const dial=new RadioTuning();
  dial.submit(0,'0720,106.1','AM');
  dial.update(240,'0720,106.1','noise');
  assert.notEqual(dial.channel.split(',')[0],'0720');
  dial.submit(240,'0720,97.5','FM');
  dial.update(390,'0720,97.5','tuned');
  assert.equal(dial.channel.split(',')[0],'0720');
  const signal=new RadioSignal();
  const wave=(channel:string,band:'AM'|'FM')=>{
    signal.sample(30,channel,'noise',band);
    return signal.waveform.slice();
  };
  assert.deepEqual(wave('0720,97.5','AM'),wave('0720,99.1','AM'));
  assert.deepEqual(wave('0720,97.5','FM'),wave('1930,97.5','FM'));
  assert.notDeepEqual(wave('97.5,97.5','AM'),wave('97.5,97.5','FM'));
});

test('each band changes the spectrum and a locked station has a distinct central peak', () => {
  const signal = new RadioSignal();
  const spectrum = (channel: string) => {
    signal.sample(42, channel, 'noise');
    return signal.spectrum.slice();
  };
  const first = spectrum('0720,98.5');
  assert.notDeepEqual(spectrum('0810,98.5'), first);
  assert.notDeepEqual(spectrum('0720,98.7'), first);
  assert.deepEqual(spectrum('0720,98.5'), first);
  signal.sample(42, '0720,98.5', 'tuned');
  assert.equal(signal.cursor, .5);
  assert.ok(signal.spectrum[BINS / 2] > .55);
  assert.ok(signal.spectrum[BINS / 2] > first[BINS / 2]);
});

test('the radio raster covers the glass independent of the GLB origin, leaving vertices in place', () => {
  const glass = new T.PlaneGeometry(.423, .313).translate(-.233, .235, .048);
  const points = glass.getAttribute('position').array.slice();
  assert.deepEqual(radioUV(glass).array, new Float32Array([0,1,1,1,0,0,1,0]));
  assert.deepEqual(glass.getAttribute('position').array, points);
});
