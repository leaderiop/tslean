// Pure snippet lint of check-plan (T-TRK-30). No fs, no process: `check-plan.mjs` reads the files.
/**
 * T-TRK-30 (T-TRK-28 review gap G5). The shell snippets of `.plan/PROTOCOL.md` and `.tasks/README.md` are run as a
 * script (PROTOCOL §5), but a pasted one must not run or redirect anything through a comment, and every `git switch main`
 * must stop the snippet (and release the lock) when it fails. This lints every `sh|bash|zsh|shell` fence.
 *
 * Returns error strings `"<file>:<line>: <message>"` (1-based line), empty when clean. Rules, per line of a fence:
 *  (a) a comment line (`^\s*#`) holds none of: backtick, apostrophe, double quote, `$(`, `;`, `&`, `|`, `<`, `>`;
 *  (b) a non-comment, non-blank line has no `#` preceded by whitespace after non-space text (a trailing comment);
 *  (c) a line containing `git switch main` has a guard with an exit on the same line: `git switch main || { ...exit 1`.
 * A `#` inside quotes is a rule (b) false positive by design; no snippet has one, and quoting is not parsed.
 */

const FENCE_OPEN = /^\s*```(sh|bash|zsh|shell)\s*$/
const FENCE_CLOSE = /^\s*```\s*$/
const COMMENT_LINE = /^\s*#/
// Linear: `/\S.*\s#/` backtracks quadratically on a long line with no `#` (a 32 KB line took 2 s). The first character after
// the indentation is non-space, so a whitespace + `#` pair anywhere in the rest is exactly a `#` after non-space text.
const TRAILING_COMMENT = /\s#/
const SWITCH_MAIN = /git switch main(?![\w./-])/
const GUARDED_SWITCH = /git switch main \|\| \{.*exit 1/

/** Characters a comment line must not hold: they run (backtick, `$(`), redirect or chain (`;`, `&`, `|`, `<`, `>`), or
 * leave a quote open in a pasted interactive zsh. */
export const COMMENT_HAZARDS = [
  { name: "backtick", test: (line) => line.includes("`") },
  { name: "apostrophe", test: (line) => line.includes("'") },
  { name: "double quote", test: (line) => line.includes('"') },
  { name: "$(", test: (line) => line.includes("$(") },
  { name: "semicolon (;)", test: (line) => line.includes(";") },
  { name: "ampersand (&)", test: (line) => line.includes("&") },
  { name: "pipe (|)", test: (line) => line.includes("|") },
  { name: "less-than (<)", test: (line) => line.includes("<") },
  { name: "greater-than (>)", test: (line) => line.includes(">") },
]

export function lintSnippets(text, file) {
  const errors = []
  let open // { language, line } while inside a lintable fence
  // A CRLF file leaves a trailing carriage return on each line; every pattern below ends in \s* or ignores it.
  const lines = text.split("\n")
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const number = index + 1
    const report = (message) => errors.push(`${file}:${number}: ${message}`)
    if (open === undefined) {
      const fence = FENCE_OPEN.exec(line)
      if (fence !== null) open = { language: fence[1], line: number }
      continue
    }
    if (FENCE_CLOSE.test(line)) {
      open = undefined
      continue
    }
    if (line.trim() === "") continue
    if (COMMENT_LINE.test(line)) {
      const hits = COMMENT_HAZARDS.filter((hazard) => hazard.test(line)).map((hazard) => hazard.name)
      if (hits.length > 0) report(`a comment line must not contain ${hits.join(", ")} (a pasted comment can run or redirect); reword it`)
    } else if (TRAILING_COMMENT.test(line.trimStart())) {
      report("a trailing comment: put the comment on its own line above the command")
    }
    if (SWITCH_MAIN.test(line) && !GUARDED_SWITCH.test(line)) {
      report("git switch main must be guarded on the same line: git switch main || { <release the lock>; echo \"<why>\"; exit 1; }")
    }
  }
  if (open !== undefined) errors.push(`${file}:${open.line}: unclosed ${open.language} fence opened at line ${open.line}`)
  return errors
}
