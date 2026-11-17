import test from 'node:test';
import assert from 'node:assert/strict';
import { VirtualSystem } from '../src/game/system.ts';
import { executeTerminalCommand } from '../src/terminal/session-command.ts';

test('successful cat install opens its scene with the GUI dependency installed', () => {
  const system = new VirtualSystem();
  const opened = executeTerminalCommand(system, 'sudo apt install ok-platformer');
  assert.equal(opened.ok, true); assert.equal(opened.openApp, 'platformer');
  assert.equal(system.installed('ok-desktop'), true); assert.equal(system.state.desktopRunning, true);
  assert.equal(executeTerminalCommand(system, 'run ok-platformer').openApp, 'platformer');
  assert.equal(executeTerminalCommand(system, 'ok-platformer').openApp, 'platformer');
});

test('a missing or failed package cannot open the cat scene', () => {
  const system = new VirtualSystem();
  assert.equal(executeTerminalCommand(system, 'run ok-platformer').ok, false);
  assert.equal(executeTerminalCommand(system, 'apt install ok-platformer').openApp, undefined);
  assert.equal(system.state.desktopRunning, false);
  assert.equal(executeTerminalCommand(system, 'sudo apt install missing-package').ok, false);
  assert.equal(executeTerminalCommand(system, 'helloworld').lines[0].text, 'hello');
});
