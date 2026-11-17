export interface ParsedCommand { args: string[]; redirect?: { path: string; append: boolean } }

export function parseCommand(source: string): ParsedCommand {
  const tokens: { text: string; operator?: boolean }[] = [];
  let token = '', quote = '', active = false;
  const flush = () => { if (active) tokens.push({ text: token }); token = ''; active = false; };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '\\' && quote !== "'") { if (i + 1 >= source.length) throw new Error('syntax error: incomplete escape'); token += source[++i]; active = true; continue; }
    if (quote) { if (char === quote) quote = ''; else token += char; active = true; continue; }
    if (char === '"' || char === "'") { quote = char; active = true; continue; }
    if (/\s/.test(char)) { flush(); continue; }
    if (';&|`'.includes(char) || (char === '$' && source[i + 1] === '(')) throw new Error('当前 shell 未实现管道、命令组合或命令替换；请每次执行一条命令。');
    if (char === '>') { flush(); let op = '>'; if (source[i + 1] === '>') { op = '>>'; i++; } tokens.push({ text: op, operator: true }); continue; }
    token += char; active = true;
  }
  if (quote) throw new Error('syntax error: unclosed quote');
  flush();
  const redirectIndex = tokens.findIndex(t => t.operator);
  if (redirectIndex < 0) return { args: tokens.map(t => t.text) };
  if (redirectIndex === 0 || redirectIndex !== tokens.length - 2 || tokens[redirectIndex + 1].operator) throw new Error('syntax error near redirection');
  return { args: tokens.slice(0, redirectIndex).map(t => t.text), redirect: { path: tokens[redirectIndex + 1].text, append: tokens[redirectIndex].text === '>>' } };
}
