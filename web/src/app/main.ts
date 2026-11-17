import './style.css';
import { createDemo } from './demo.ts';
import { COMMANDS, VirtualSystem } from '../game/system.ts';
import { HOME } from '../content/system.ts';
import { loadSession, saveSession } from '../platform/storage.ts';
import { mountMovement } from '../presentation/movement.ts';
import { executeTerminalCommand } from '../terminal/session-command.ts';
import { requireElement as el } from '../ui/helpers.ts';

const session = loadSession();
const system = new VirtualSystem(undefined, undefined, session.state);
const history = session.history;
let historyIndex = history.length, draft = '', composing = false;
let stopMovement: (() => void) | undefined;

el('#app').innerHTML = `
  <main id="terminal" aria-label="终端">
    <div id="terminal-output" role="log" aria-live="polite" aria-relevant="additions"></div>
    <form id="command-form" autocomplete="off">
      <label id="prompt" for="command-input"></label>
      <span class="input-area">
        <input id="command-input" aria-label="命令行输入" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="8192" />
        <span id="cursor" aria-hidden="true"></span>
        <span id="measure" aria-hidden="true"></span>
      </span>
    </form>
  </main>
  <section id="scene" aria-label="小猫" hidden>
    <canvas id="cat-canvas" tabindex="0" aria-label="小猫，A D 移动，空格跳跃，Esc 返回终端"></canvas>
    <button id="close-scene" type="button" aria-label="返回终端">×</button>
  </section>`;

const terminal = el('#terminal'), output = el('#terminal-output');
const form = el<HTMLFormElement>('#command-form'), input = el<HTMLInputElement>('#command-input');
const scene = el('#scene'), cursor = el('#cursor'), measure = el('#measure');
const canvas = el<HTMLCanvasElement>('#cat-canvas');
const demo = createDemo(el('#app'), () => {
  terminal.hidden=false;
  const resume=document.createElement('button');resume.className='boot-command';
  resume.textContent='startx';resume.onclick=()=>run('startx');output.append(resume);
  input.focus();scrollToInput();
});
function openDemo() { terminal.hidden=true; demo.open(); }

function prompt(): string {
  const cwd = system.state.cwd;
  const path = cwd === HOME ? '~' : cwd.startsWith(HOME + '/') ? '~' + cwd.slice(HOME.length) : cwd;
  return `[agent@terminal-ok ${path}]$`;
}
function updateCursor(): void {
  measure.textContent = input.value.slice(0, input.selectionStart ?? input.value.length);
  cursor.style.left = `${measure.getBoundingClientRect().width - input.scrollLeft}px`;
  cursor.hidden = composing || document.activeElement !== input || input.selectionStart !== input.selectionEnd;
}
function updatePrompt(): void { el('#prompt').textContent = prompt(); }
function line(text: string): void {
  const row = document.createElement('pre'); row.textContent = text; output.append(row);
  while (output.children.length > 500) output.firstElementChild?.remove();
}
function echo(command: string): void {
  const row = document.createElement('pre');
  const prefix = document.createElement('span'); prefix.className = 'prompt'; prefix.textContent = prompt() + ' ';
  row.append(prefix, document.createTextNode(command)); output.append(row);
}
function scrollToInput(): void { requestAnimationFrame(() => { form.scrollIntoView({ block: 'nearest' }); updateCursor(); }); }
function persist(): void { if (!saveSession(system.state, history)) line('session: unable to save'); }
function closeScene(): void {
  stopMovement?.(); stopMovement = undefined; scene.hidden = true; terminal.hidden = false;
  document.documentElement.classList.remove('scene-open'); input.focus(); scrollToInput();
}
function openScene(): void {
  stopMovement?.(); terminal.hidden = true; scene.hidden = false;
  document.documentElement.classList.add('scene-open'); stopMovement = mountMovement(canvas); canvas.focus();
}
function run(source: string): void {
  const command = source.trim(); input.value = '';
  if (!command) { echo(''); scrollToInput(); return; }
  echo(command);
  if (history.at(-1) !== command) history.push(command);
  if (history.length > 100) history.shift();
  historyIndex = history.length; draft = '';
  const result = command === 'history'
    ? { ok: true, lines: [{ text: history.map((entry, index) => `${String(index + 1).padStart(4)}  ${entry}`).join('\n') }], clear: false, openApp: undefined }
    : executeTerminalCommand(system, command);
  if (result.clear) output.replaceChildren();
  for (const entry of result.lines) line(entry.text);
  persist(); updatePrompt(); updateCursor();
  if (result.openApp === 'platformer') openScene();
  else if (result.ok && system.installed('ok-desktop') &&
    (/^sudo\s+apt\s+install\s+ok-desktop$/.test(command) || command === 'startx')) openDemo();
  else { input.focus(); scrollToInput(); }
}

form.addEventListener('submit', event => { event.preventDefault(); if (!composing) run(input.value); });
input.addEventListener('compositionstart', () => { composing = true; input.classList.add('composing'); updateCursor(); });
input.addEventListener('compositionend', () => { composing = false; input.classList.remove('composing'); updateCursor(); });
for (const event of ['input', 'click', 'keyup', 'focus', 'blur', 'scroll']) input.addEventListener(event, () => requestAnimationFrame(updateCursor));
input.addEventListener('keydown', event => {
  if (composing || event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Enter') { event.preventDefault(); run(input.value); return; }
  if (event.key === 'ArrowUp') {
    event.preventDefault(); if (historyIndex === history.length) draft = input.value;
    historyIndex = Math.max(0, historyIndex - 1); input.value = history[historyIndex] ?? draft;
    input.setSelectionRange(input.value.length, input.value.length);
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault(); historyIndex = Math.min(history.length, historyIndex + 1);
    input.value = historyIndex === history.length ? draft : history[historyIndex] ?? '';
  }
  if (event.ctrlKey && event.key.toLowerCase() === 'l') { event.preventDefault(); output.replaceChildren(); }
  if (event.ctrlKey && event.key.toLowerCase() === 'c' && input.selectionStart === input.selectionEnd) {
    event.preventDefault(); echo(input.value + '^C'); input.value = ''; draft = ''; historyIndex = history.length;
  }
  if (event.key === 'Tab') {
    event.preventDefault(); const source = input.value, words = source.trimStart().split(/\s+/), word = words.at(-1) ?? '';
    const atCommand = words.length === 1 || (words.length === 2 && words[0] === 'sudo');
    const options = atCommand ? [...COMMANDS, 'run', 'helloworld'] : system.catalog.map(pkg => pkg.id);
    const candidates = options.filter(candidate => candidate.startsWith(word));
    if (candidates.length === 1) input.value = source.slice(0, source.length - word.length) + candidates[0] + ' ';
    else if (candidates.length > 1) { line(candidates.join('  ')); scrollToInput(); }
  }
  requestAnimationFrame(updateCursor);
});
terminal.addEventListener('click', event => {
  if ((event.target === terminal || event.target === output) && !window.getSelection()?.toString()) input.focus();
});
scene.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); closeScene(); } });
el('#close-scene').addEventListener('click', closeScene);
window.addEventListener('resize', updateCursor);
document.addEventListener('selectionchange', updateCursor);

line('Terminal OK'); line('');
line('okb › 我在。装上图形模块，你就能看到我。');
const boot = document.createElement('button');
boot.className='boot-command'; boot.type='button'; boot.textContent='sudo apt install ok-desktop';
boot.addEventListener('click',()=>run(boot.textContent!));output.append(boot);
updatePrompt(); input.focus(); updateCursor();
if(demo.hasSave()) openDemo();
