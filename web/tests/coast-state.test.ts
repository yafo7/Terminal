import test from 'node:test';
import assert from 'node:assert/strict';
import { initialJourney, validJourney } from '../src/content/story/coast.ts';

test('coast save resumes both restarts and the completed journey', () => {
  for (const value of [
    initialJourney(),
    { chapter: 1, phase: 'work', readClue: true, rebuilt: false },
    { chapter: 3, phase: 'install', readClue: false, rebuilt: true },
    { chapter: 3, phase: 'armed', readClue: true, rebuilt: true },
    { chapter: 3, phase: 'return', readClue: true, rebuilt: true },
    { chapter: 3, phase: 'end', readClue: true, rebuilt: true },
  ]) {
    assert.equal(validJourney(JSON.parse(JSON.stringify(value))), true);
  }
});

test('coast rejects broken saves and impossible ending states', () => {
  for (const value of [
    null, [], 'map', {},
    { chapter: 10, phase: 'meet', readClue: false, rebuilt: false },
    { chapter: 0, phase: 'end', readClue: false, rebuilt: false },
    { chapter: 1, phase: 'armed', readClue: true, rebuilt: true },
    { chapter: 3, phase: 'work', readClue: true, rebuilt: false },
    { chapter: 3, phase: 'end', readClue: true, rebuilt: false },
  ]) {
    assert.equal(validJourney(value), false);
  }
});
