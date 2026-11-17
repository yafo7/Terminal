import test from 'node:test';
import assert from 'node:assert/strict';
import { VirtualSystem } from '../src/game/system.ts';
import { DISK, HOME } from '../src/content/system.ts';
import { PACKAGES } from '../src/content/modules/catalog.ts';
import { parseCommand } from '../src/terminal/parser.ts';
import { pathOf } from '../src/game/filesystem.ts';
import { validateState } from '../src/platform/storage.ts';
import { createBody, stepBody, WORLD } from '../src/presentation/physics.ts';

function run(system: VirtualSystem, command: string): string {
  const result = system.execute(command); assert.equal(result.ok, true, result.lines.map(l => l.text).join('\n'));
  return result.lines.map(l => l.text).join('\n');
}

test('shell parses quoted text and redirection without interpreting quoted operators', () => {
  assert.deepEqual(parseCommand('echo "你好 > world;" >> ~/note.txt'), { args: ['echo', '你好 > world;'], redirect: { path: '~/note.txt', append: true } });
  assert.throws(() => parseCommand('echo a && whoami'));
  assert.throws(() => parseCommand('echo $(whoami)'));
  assert.throws(() => parseCommand('cat "unfinished'));
  assert.throws(() => parseCommand('echo a > x > y'));
});
test('relative paths, root traversal, home and usr merge use consistent paths', () => {
  assert.equal(pathOf('../../../../etc/./hostname', HOME), '/etc/hostname');
  assert.equal(pathOf('~/a/../b'), `${HOME}/b`);
  assert.equal(pathOf('/bin/startx'), '/usr/bin/startx');
});
test('package install is administrator-only and root virtual identity is scoped to one command', () => {
  const s = new VirtualSystem(); assert.equal(s.execute('apt install ok-desktop').ok, false);
  assert.equal(run(s, 'sudo whoami'), 'root'); assert.equal(run(s, 'whoami'), 'agent'); assert.equal(Object.keys(s.state.packages).length, 0);
});
test('installing apps resolves shared dependencies once and does not start GUI', () => {
  const s = new VirtualSystem(); run(s, 'sudo apt install ok-browser ok-comms');
  assert.deepEqual(Object.keys(s.state.packages).sort(), ['ok-browser', 'ok-comms', 'ok-desktop']);
  assert.equal(s.state.desktopRunning, false); assert.equal(s.state.packages['ok-desktop'].manual, false);
  const used = s.used; run(s, 'sudo apt install ok-browser'); assert.equal(s.used, used);
  assert.equal(s.execute('ok-browser').ok, false); run(s, 'startx'); assert.equal(s.execute('ok-browser').openApp, 'browser');
});
test('disk-full multi-package installation rolls back every change', () => {
  const normal = new VirtualSystem(); const before = structuredClone(normal.state);
  const constrained = new VirtualSystem({ ...DISK, capacityBytes: normal.used + 4096 });
  const result = constrained.execute('sudo apt install ok-browser ok-net');
  assert.equal(result.ok, false); assert.match(result.lines[0].text, /No space/); assert.deepEqual(constrained.state, before);
});
test('remove retains configuration, reinstall retains edits, purge removes package config', () => {
  const s = new VirtualSystem(); run(s, 'sudo apt install ok-browser');
  s.state.nodes['/etc/ok-browser/browser.conf'].content = 'homepage=about:blank\n';
  const installed = s.used; run(s, 'sudo apt remove ok-browser');
  assert.equal(s.state.packages['ok-browser'].status, 'config-files'); assert.ok(s.used < installed);
  assert.equal(s.state.nodes['/usr/bin/ok-browser'], undefined);
  run(s, 'sudo apt install ok-browser'); assert.equal(s.read('/etc/ok-browser/browser.conf'), 'homepage=about:blank\n');
  run(s, 'sudo apt purge ok-browser'); assert.equal(s.state.nodes['/etc/ok-browser/browser.conf'], undefined);
});
test('dependency removal cannot leave broken installed applications', () => {
  const s = new VirtualSystem(); run(s, 'sudo apt install ok-browser');
  const before = structuredClone(s.state); assert.equal(s.execute('sudo apt remove ok-desktop').ok, false); assert.deepEqual(s.state, before);
});
test('installed network driver, loaded module, enabled interface and address are separate', () => {
  const s = new VirtualSystem(); run(s, 'sudo apt install ok-net'); assert.equal(s.hasEthernet, false);
  assert.equal(s.execute('sudo ip link set eth0 up').ok, false); const used = s.used;
  run(s, 'sudo modprobe ok_net'); assert.equal(s.hasEthernet, true); assert.equal(s.used, used); assert.equal(s.networkReady, false);
  run(s, 'sudo ip link set eth0 up'); assert.equal(s.networkReady, false);
  assert.equal(s.execute('sudo ip addr add 999.1.2.3/24 dev eth0').ok, false);
  run(s, 'sudo ip addr add 192.0.2.2/24 dev eth0'); assert.equal(s.networkReady, true);
  run(s, 'sudo modprobe -r ok_net'); assert.equal(s.networkReady, false); assert.equal(s.used, used); assert.equal(s.installed('ok-net'), true);
});
test('removing a loaded driver removes interface state while retaining its config', () => {
  const s = new VirtualSystem(); run(s, 'sudo apt install ok-net'); run(s, 'sudo modprobe ok_net'); run(s, 'sudo ip link set eth0 up');
  run(s, 'sudo apt remove ok-net'); assert.equal(s.hasEthernet, false); assert.equal(s.state.nodes['/sys/class/net/eth0'], undefined); assert.ok(s.state.nodes['/etc/modprobe.d/ok-net.conf']);
});
test('unicode file writing, append, touch and directory use the same filesystem', () => {
  const s = new VirtualSystem(); run(s, 'mkdir -p ~/notes/sub'); run(s, 'echo "你好 <script>" > ~/notes/sub/note.txt');
  run(s, 'touch ~/notes/sub/note.txt'); run(s, 'echo "第二行" >> ~/notes/sub/note.txt');
  assert.equal(run(s, 'cat ~/notes/sub/note.txt'), '你好 <script>\n第二行');
  run(s, 'cd ~/notes/sub'); assert.match(run(s, 'ls'), /note.txt/); run(s, 'rm -r ~/notes'); assert.equal(s.state.cwd, HOME);
});
test('file writes fail atomically when root volume is full; tmpfs does not consume root blocks', () => {
  const base = new VirtualSystem(); const s = new VirtualSystem({ ...DISK, capacityBytes: base.used + 4096 });
  run(s, 'echo first > ~/first'); const used = s.used;
  assert.equal(s.execute('echo second > ~/second').ok, false); assert.equal(s.state.nodes[`${HOME}/second`], undefined); assert.equal(s.used, used);
  run(s, 'echo temp > /tmp/test'); assert.equal(s.used, used); assert.equal(s.execute('echo x > /etc/hostname').ok, false);
});
test('failed and unsupported shell commands do not mutate the system', () => {
  const s = new VirtualSystem(); const before = structuredClone(s.state);
  for (const command of ['powershell', 'sudo apt install missing', 'echo x; rm -r ~', 'cd missing', 'cat /etc', 'mkdir /root/x']) assert.equal(s.execute(command).ok, false);
  assert.deepEqual(s.state, before);
});
test('local messages persist as files and survive package purge', () => {
  const s = new VirtualSystem(); run(s, 'sudo apt install ok-comms');
  s.sendLocalMessage('本地回环 <b>'); const path = `${HOME}/.local/share/ok-comms/mailbox.json`;
  assert.equal(JSON.parse(s.read(path))[0].text, '本地回环 <b>');
  run(s, 'sudo apt purge ok-comms'); assert.ok(s.state.nodes[path]); assert.equal(s.messages.length, 1);
  run(s, 'rm ~/.local/share/ok-comms/mailbox.json'); assert.deepEqual(s.messages, []);
});
test('invalid mailbox contents produce an app error without invalidating the filesystem', () => {
  const s = new VirtualSystem(); run(s, 'sudo apt install ok-comms'); s.sendLocalMessage('test');
  run(s, 'echo invalid > ~/.local/share/ok-comms/mailbox.json'); assert.throws(() => s.messages, /格式无效/);
  assert.equal(validateState(s.state), true);
});
test('Okb can stop and restart independently from shell and GUI', () => {
  const s = new VirtualSystem(); run(s, 'sudo systemctl stop okb'); assert.equal(s.execute('okb help').ok, false);
  assert.match(run(s, 'systemctl status okb'), /inactive/); assert.equal(run(s, 'pwd'), HOME);
  run(s, 'sudo systemctl start okb'); assert.match(run(s, 'okb status'), /active/);
});
test('valid saved state roundtrips; incompatible and inconsistent snapshots are rejected', () => {
  const s = new VirtualSystem(); run(s, 'sudo apt install ok-browser ok-net'); run(s, 'sudo modprobe ok_net'); run(s, 'startx');
  const saved = JSON.parse(JSON.stringify(s.state)); assert.equal(validateState(saved), true);
  assert.equal(validateState({ ...saved, version: 999 }), false);
  assert.equal(validateState({ ...saved, ethernetAddress: 'not-an-ip' }), false);
  assert.equal(validateState({ ...saved, loadedDrivers: ['untrusted'] }), false);
  const bad = structuredClone(saved); delete bad.packages['ok-desktop']; assert.equal(validateState(bad), false);
  const badNode = structuredClone(saved); badNode.nodes['/etc/hostname'].content = 1; assert.equal(validateState(badNode), false);
});
test('all registered package capacities remain unspecified and all apps can open after setup', () => {
  const s = new VirtualSystem(); assert.ok(PACKAGES.every(p => p.installedSizeBytes === null));
  run(s, `sudo apt install ${PACKAGES.map(p => p.id).join(' ')}`); run(s, 'startx');
  for (const app of ['ok-browser', 'ok-comms', 'ok-platformer']) assert.equal(s.execute(app).ok, true);
  assert.equal(validateState(s.state), true);
});
test('movement follows A/D intent, supports a grounded jump, bounds and landing', () => {
  let body = createBody(); const original = body.x;
  body = stepBody(body, { left: false, right: true, jump: false }, 0.05); assert.ok(body.x > original);
  body = stepBody(body, { left: false, right: false, jump: true }, 0.02); assert.equal(body.grounded, false); assert.ok(body.y < WORLD.floor - WORLD.playerHeight);
  const airborne = stepBody(body, { left: false, right: false, jump: true }, 0.02); assert.ok(airborne.vy > body.vy, 'cannot double jump'); body = airborne;
  for (let i = 0; i < 200; i++) body = stepBody(body, { left: false, right: true, jump: false }, 0.05);
  assert.equal(body.grounded, true); assert.equal(body.x, WORLD.width - WORLD.playerWidth); assert.equal(body.y, WORLD.floor - WORLD.playerHeight);
});
