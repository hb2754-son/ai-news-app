// PreToolUse hook: Claude가 .env.local을 수정하지 못하게 막는다. 읽기는 허용.
// 종료 코드 2 = 도구 실행 차단 (stderr가 Claude에게 전달된다).
import { readFileSync } from "node:fs";

const block = () => {
  console.error(
    ".env.local은 hook(.claude/hooks/protect-env.mjs)이 보호하는 파일이라 수정할 수 없습니다. " +
      "다른 방법으로 우회하지 말고, 필요한 변경 내용을 사용자에게 알려 직접 수정하게 하세요.",
  );
  process.exit(2);
};

const { tool_input: input = {} } = JSON.parse(readFileSync(0, "utf8"));

// Write / Edit / NotebookEdit: 대상 파일 이름으로 판정
const path = input.file_path ?? input.notebook_path;
if (path) {
  const name = path.split(/[\\/]/).pop().replace(/[. ]+$/, "").toLowerCase();
  if (name === ".env.local") block();
}

// Bash / PowerShell: 명령 문자열로 판정 (완벽하지 않은 휴리스틱)
if (input.command) {
  const target = /\.env\.local(?!\.?[\w-])/i;
  const redirect = />\|?\s*["']?[^\s"'|;&<>]*\.env\.local(?!\.?[\w-])/i;
  const writer =
    /(?<![\w.-])(tee|cp|mv|rm|dd|ln|truncate|install|copy|move|del|ri|ni|sc|ac|sed\s+(\S+\s+)*?(-[a-z]*i|--in-place)|perl\s+-[a-z]*i|git\s+(checkout|restore)|(set|add|clear)-content|out-file|tee-object|(new|copy|move|remove|rename)-item)(?![\w-])|writefile|appendfile|writeall/i;

  const writes = input.command
    .split(/\r?\n|;|&&|\|\|?(?!\s*$)/)
    .some((part) => target.test(part) && writer.test(part));

  // `vercel env pull`은 파일 이름을 안 적어도 .env.local을 덮어쓴다
  if (writes || redirect.test(input.command) || /vercel\s+env\s+pull/i.test(input.command)) block();
}
