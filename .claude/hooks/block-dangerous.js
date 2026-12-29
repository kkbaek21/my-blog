// 거부 규칙만으로 못 막는 형태까지 검사해 위험한 명령을 실행 전에 막는다.
// 거부 규칙은 파이프 양쪽을 따로 보기 때문에 `curl 주소 | bash` 전체를 한 번에 볼 수 없다.

const SHELL = '(?:ba|z|da|k|fi)?sh|pwsh|powershell';
const RUNTIME = 'python[\\d.]*|node|perl|ruby|php';
const DOWNLOAD = 'curl|wget|irm|iwr|invoke-webrequest|invoke-restmethod';
const PATH = '(?:[^\\s;&|()]*[\\\\/])?';
const EXE = '(?:\\.exe)?(?=\\s|$|[;&|)])';

// 명령이 시작되는 자리: 맨 앞, 구분 기호 뒤, xargs나 env 같은 실행 도우미 뒤
const START = '(?:^|[;&|(){}\\n`]|(?:^|\\s)(?:xargs|exec|-exec|env|command|nohup|time|timeout|nice|then|do|else|sudo)\\s+(?:[^\\s;&|]+\\s+)*?)'
  + `\\s*(?:\\w+=\\S*\\s+)*${PATH}`;
const ARGS = '([^;&|\\n)`]*)';

const command = (names) => new RegExp(`${START}(?:${names})${EXE}${ARGS}`, 'gi');
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 따옴표 안의 설명 글은 지우고, 실제로 실행되는 내용(bash -c "...", $(...))은 남긴다.
function executableText(source) {
  const text = source
    .replace(/\\\r?\n/g, ' ')
    .replace(/^(.*)<<-?\s*(['"]?)(\w+)\2(.*)\n[\s\S]*?\n\s*\3[ \t]*$/gm, (all, before, quote, tag, after) =>
      new RegExp(`(?:^|[\\s;&|/])(?:${SHELL})(?:\\s|$)`, 'i').test(`${before} ${after}`) ? all : before + after);
  const runs = new RegExp(`(?:(?:${SHELL})(?:\\.exe)?\\s(?:[^;&|\\n]*\\s)?-\\w*c(?:ommand)?|\\beval|\\biex|\\bcmd(?:\\.exe)?\\s+/c)\\s*$`, 'i');
  return text.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'/g, (all, double, single, offset) => {
    const body = double ?? single;
    if (runs.test(text.slice(0, offset))) return `\n${body}\n`;
    if (!/\s/.test(body)) return body.replace(/[;&|()`]/g, '_');
    const inner = double ? [...double.matchAll(/\$\(([^)]*)\)|`([^`]*)`/g)].map((m) => m[1] ?? m[2]) : [];
    return inner.length ? `_\n${inner.join('\n')}\n` : '_';
  });
}

function runsDownload(source, text) {
  // bash <(curl ...), bash -c "$(curl ...)", eval "$(curl ...)", iex (irm ...)
  const nested = new RegExp(
    `(?:^|[\\s;&|/(])(?:${SHELL}|${RUNTIME}|eval|source|\\.|iex|invoke-expression)(?:\\.exe)?\\s[^;|\\n]*?(?:\\$\\(|<\\(|\`|\\()\\s*${PATH}(?:${DOWNLOAD})\\s`, 'i');
  if (nested.test(source)) return true;

  for (const line of text.split(/;|\n|&&|\|\|/)) {
    const parts = line.split(/\|&?/);
    const from = parts.findIndex((part) => command(DOWNLOAD).test(part));
    if (from === -1) continue;
    for (const part of parts.slice(from + 1)) {
      if (command(`${SHELL}|iex|invoke-expression`).test(part)) return true;
      // python -m json.tool처럼 받은 내용을 데이터로만 읽는 경우는 허용한다.
      for (const match of part.matchAll(command(RUNTIME))) {
        if (/^\s*(?:-\s*)?$/.test(match[1])) return true;
      }
    }
  }

  // curl -o a.sh 주소 && bash a.sh
  for (const match of text.matchAll(command(DOWNLOAD))) {
    const args = match[1];
    const files = [...args.matchAll(/(?:\s-\w*o|\s--output(?:-document)?|\s-outfile|>)[\s=]*([^\s>]+)/gi)].map((m) => m[1]);
    const url = args.match(/https?:\/\/[^\s?#]+/i);
    if (url) files.push(url[0].split('/').pop());
    const rest = text.slice(match.index + match[0].length);
    for (const file of files) {
      const name = escape(file.replace(/^\.[\\/]/, ''));
      if (name && new RegExp(
        `(?:(?:^|[\\s;&|/])(?:${SHELL}|${RUNTIME}|source|\\.)\\s+(?:-\\S+\\s+)*(?:\\.[\\\\/])?|[;&|\\n]\\s*(?:\\.[\\\\/])?)${name}(?=\\s|$|[;&|)])`, 'i').test(rest)) return true;
    }
  }
  return false;
}

function findDanger(source) {
  const text = executableText(source);
  for (const [, args] of text.matchAll(command('rm'))) {
    if (/\s(?:-[a-z]*r|--recursive\b)/i.test(args) && /\s(?:-[a-z]*f|--force\b)/i.test(args)) return 'rm -rf';
  }
  for (const [, args] of text.matchAll(command('remove-item|ri|del|rd|rmdir'))) {
    if (/\s-r/i.test(args) && /\s-fo?/i.test(args)) return 'rm -rf (Remove-Item -Recurse -Force)';
  }
  if (command('sudo').test(text)) return 'sudo';
  for (const [, args] of text.matchAll(command('chmod'))) {
    if (/\s(?:0?777|(?:a|ugo)?[+=]rwx)(?=\s|$)/.test(args)) return 'chmod 777';
  }
  for (const [, args] of text.matchAll(command('git'))) {
    // 하위 명령 앞에는 -C 폴더, -c 설정 같은 옵션만 올 수 있다.
    const [, name, rest] = args.match(/^\s+(?:-[cC]\s+\S+\s+|--?\S+\s+)*([\w-]+)(.*)$/) ?? [];
    if (name === 'push' && /\s(?:--force\S*|-[a-zA-Z]*f[a-zA-Z]*|\+\S+)(?=\s|$)/.test(rest)) return 'git push --force';
    if (name === 'reset' && /\s--hard(?=\s|$)/.test(rest)) return 'git reset --hard';
  }
  if (runsDownload(source.replace(/\\\r?\n/g, ' '), text)) return '내려받은 스크립트 바로 실행';
  return null;
}

module.exports = { findDanger };

if (require.main === module) {
  try {
    const input = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
    const danger = findDanger(input.tool_input.command);
    if (danger) {
      console.error(`차단된 명령입니다: ${danger}. 우회하지 말고 사용자에게 알려 주세요.`);
      process.exitCode = 2;
    }
  } catch (error) {
    // 검사하지 못한 명령은 실행하지 않는다.
    console.error(`명령을 검사하지 못해 막았습니다: ${error.message}`);
    process.exitCode = 2;
  }
}
