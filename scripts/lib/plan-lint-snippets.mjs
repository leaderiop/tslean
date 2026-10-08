// Pure snippet lint of check-plan (T-TRK-30, T-TRK-32). No fs, no process: `check-plan.mjs` reads the files.
/**
 * T-TRK-30 (T-TRK-28 review gap G5). The shell snippets of `.plan/PROTOCOL.md` and `.tasks/README.md` are run as a
 * script (PROTOCOL §5), but a pasted one must not run or redirect anything through a comment, and every `git switch main`
 * must stop the snippet (and release the lock) when it fails. This lints every shell fence.
 *
 * Returns error strings `"<file>:<line>: <message>"` (1-based line), empty when clean. Never throws: a non-string `text`
 * is one error string. Rules, per line of a fence:
 *  (a) a comment line (`^\s*#`) holds none of: backtick, apostrophe, double quote, `$(`, `;`, `&`, `|`, `<`, `>`
 *      (a comment is not parsed: whatever the quote state, these characters are refused);
 *  (b) a non-comment, non-blank line has no trailing comment: a `#` OUTSIDE every quote, at the start of a word;
 *  (c) a `git [global options] switch main` in the code part of a line has a guard with an exit on the same line:
 *      `git switch main || { ...exit 1`.
 *
 * T-TRK-32 (T-TRK-30 reviewer's known limits), what is parsed, in one pass and with no backtracking pattern:
 *  - quoting: `'...'` (no escapes), `"..."` (a backslash escapes the next character) and an unquoted backslash escape.
 *    A `#` inside a quote, escaped, or glued to a word (`a#b`, `$#`, `${#x}`) is not a comment. An unbalanced quote at the
 *    end of a line falls back to the T-TRK-30 reading (any `#` after whitespace is a trailing comment): stricter is safe.
 *  - heredocs: `<<W`, `<<-W`, `<<'W'`, `<<"W"` and `<<\W` (outside quotes; a here-string `<<<` has no delimiter word) open a heredoc whose body, up to the
 *    line that is exactly `W` (leading tabs trimmed for `<<-`), is data: no rule applies to the body or the terminator.
 *    An unterminated heredoc at the closing fence is its own error.
 *  - rule (c) looks at the code part only: the text of a comment line, the text after a trailing comment and the text
 *    inside quotes (masked) are not matched; the global options `-C <path>`, `-c <k=v>`, `--git-dir[=]`, `--work-tree[=]`
 *    and `--no-pager` are skipped; words are separated by any run of spaces or tabs.
 *  - fences: ``` and ~~~ (any length of at least 3), info string `sh|bash|zsh|shell` in any case, optionally followed by
 *    attributes; a fence closes at a line holding only the SAME character at least as many times as the opener. A fence
 *    of any other language is entered and skipped to its close, so an `sh` example inside a `markdown` outer fence is
 *    NOT linted.
 *  - totality: every pass is linear in the line length (a character scan, `indexOf` steps, sticky patterns; the options of
 *    `git` are matched by a right-to-left table over the words, not by a backtracking pattern).
 * Not parsed (the lint keeps the stricter reading where it can tell): a quote that spans lines, `$'...'` escapes, `eval` and
 * `$(...)` strings, backtick substitutions, a heredoc delimiter computed by expansion or starting with a digit (and an
 * arithmetic shift `<< name`, read as a heredoc), a guard wrapped over two lines.
 */

const COMMENT_LINE = /^\s*#/
const SHELL_INFO = /^\s*(sh|bash|zsh|shell)\b[^`]*$/i
// Linear: only run on a line that is not a comment line, so any whitespace + `#` pair follows non-space text.
const TRAILING_COMMENT = /\s#/
// Sticky, tried right after `<<`: optional `-`, optional blanks, then a bare, backslash-quoted or quoted delimiter.
const HEREDOC_MARK = /(-?)[ \t]*(?:\\?([A-Za-z_][A-Za-z0-9_]*)|'([^']*)'|"([^"]*)")/y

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

const isBlank = (char) => char === " " || char === "\t" || char === "\r"
const isWordChar = (char) => char !== undefined && /[A-Za-z0-9_]/.test(char)

/**
 * One left-to-right pass over a non-comment line: `code` is the line up to the first trailing comment with the text of
 * every quote replaced by `_` (so rule (c) never reads quoted text), `trailing` is rule (b), `heredocs` the delimiters
 * the line opens, in order.
 */
function scanLine(line) {
  const heredocs = []
  const parts = []
  let comment = false
  let unbalanced = false
  let index = 0
  let plainFrom = 0
  let boundary = true // the previous character was an unescaped blank (or there is none): a # here starts a comment
  const flush = (to) => {
    if (to > plainFrom) parts.push(line.slice(plainFrom, to))
  }
  while (index < line.length) {
    const char = line[index]
    if (char === "\\") {
      boundary = false
      index += 2
    } else if (char === "'" || char === '"') {
      boundary = false
      flush(index)
      let end = -1
      if (char === "'") {
        end = line.indexOf("'", index + 1)
      } else {
        for (let scan = index + 1; scan < line.length; scan += 1) {
          if (line[scan] === "\\") scan += 1
          else if (line[scan] === '"') {
            end = scan
            break
          }
        }
      }
      const stop = end === -1 ? line.length : end + 1
      parts.push("_".repeat(stop - index))
      if (end === -1) unbalanced = true
      index = stop
      plainFrom = stop
    } else if (char === "#" && boundary) {
      comment = true
      break
    } else if (char === "<" && line[index + 1] === "<") {
      boundary = false
      HEREDOC_MARK.lastIndex = index + 2
      const mark = HEREDOC_MARK.exec(line)
      if (mark !== null) {
        heredocs.push({ word: mark[2] ?? mark[3] ?? mark[4], strip: mark[1] === "-", line: 0 })
        index = HEREDOC_MARK.lastIndex
      } else {
        index += 2
      }
    } else {
      boundary = isBlank(char)
      index += 1
    }
  }
  flush(Math.min(index, line.length))
  return { code: parts.join(""), trailing: comment || (unbalanced && TRAILING_COMMENT.test(line)), heredocs }
}

/** Blank-separated words of `code`, each `{ text, start }`. */
function words(code) {
  const out = []
  let index = 0
  while (index < code.length) {
    while (index < code.length && isBlank(code[index])) index += 1
    if (index >= code.length) break
    const start = index
    while (index < code.length && !isBlank(code[index])) index += 1
    out.push({ text: code.slice(start, index), start })
  }
  return out
}

/** Number of words the `git` global option at word `at` takes, or 0 when it is not one. */
function optionSize(list, at) {
  const text = list[at].text
  if (text === "-C" || text === "-c" || text === "--git-dir" || text === "--work-tree") return 2
  if (text.startsWith("--git-dir=") || text.startsWith("--work-tree=") || text === "--no-pager") return 1
  return 0
}

/** True when `text` is `main` followed by nothing or a character that cannot continue a branch name. */
function isMainWord(text) {
  return text.startsWith("main") && !/[\w./-]/.test(text.slice(4, 5))
}

/** Position of the last `exit` word followed by blanks and `1` (not `10`, not `1a`), or -1. */
function lastExitOne(code) {
  let found = -1
  let from = 0
  for (;;) {
    const at = code.indexOf("exit", from)
    if (at === -1) return found
    from = at + 4
    if (isWordChar(code[at - 1]) || !isBlank(code[from])) continue
    let scan = from
    while (isBlank(code[scan])) scan += 1
    if (code[scan] === "1" && !isWordChar(code[scan + 1])) found = at
  }
}

/** Does the guard `|| {` follow the position `end` (just after `main`)? Blanks between `||` and `{` are required. */
function hasGuardOpen(code, end) {
  let scan = end
  while (isBlank(code[scan])) scan += 1
  if (code[scan] !== "|" || code[scan + 1] !== "|") return false
  scan += 2
  const blanksFrom = scan
  while (isBlank(code[scan])) scan += 1
  return scan > blanksFrom && code[scan] === "{"
}

/** True when `code` holds a `git [options] switch main` that is not followed on the line by `|| {` ... `exit 1`. */
function hasUnguardedSwitchMain(code) {
  if (!code.includes("git") || !code.includes("switch")) return false
  const list = words(code)
  // reach[i]: index of the `main` word when the words from i read `[option...] switch main`, else -1 (right to left, linear)
  const reach = new Int32Array(list.length).fill(-1)
  for (let at = list.length - 1; at >= 0; at -= 1) {
    if (list[at].text === "switch" && at + 1 < list.length && isMainWord(list[at + 1].text)) {
      reach[at] = at + 1
    } else {
      const size = optionSize(list, at)
      if (size > 0 && at + size < list.length) reach[at] = reach[at + size]
    }
  }
  let exitAt
  for (let at = 0; at + 1 < list.length; at += 1) {
    const text = list[at].text
    // the word is `git` itself, or ends in `git` after a separator such as `;git` or `(git`
    if (!text.endsWith("git") || (text.length > 3 && /[\w.-]/.test(text[text.length - 4]))) continue
    const main = reach[at + 1]
    if (main === -1) continue
    exitAt ??= lastExitOne(code)
    const guarded = hasGuardOpen(code, list[main].start + 4) && exitAt > list[main].start
    if (!guarded) return true
  }
  return false
}

/** The fence a line opens, `{ char, length, language }` (language is undefined for a fence that is not linted), or undefined. */
function fenceOpening(line) {
  const trimmed = line.trimStart()
  const char = trimmed[0]
  if (char !== "`" && char !== "~") return undefined
  let length = 0
  while (trimmed[length] === char) length += 1
  if (length < 3) return undefined
  const info = trimmed.slice(length)
  if (char === "`" && info.includes("`")) return undefined
  const shell = SHELL_INFO.exec(info)
  return { char, length, language: shell === null ? undefined : shell[1].toLowerCase() }
}

/** A line closes a fence when it holds only the fence character, at least as many times as the opener. */
function closesFence(line, fence) {
  const trimmed = line.trim()
  if (trimmed.length < fence.length) return false
  for (let index = 0; index < trimmed.length; index += 1) if (trimmed[index] !== fence.char) return false
  return true
}

function printable(value) {
  try {
    return String(value)
  } catch {
    return "<unprintable>"
  }
}

export function lintSnippets(text, file) {
  const name = printable(file)
  if (typeof text !== "string") return [`${name}: lintSnippets needs a string, got ${typeof text}`]
  const errors = []
  let fence // { char, length, language, line } while inside a fence; language is undefined for a fence that is not linted
  let pending = [] // heredocs opened by an earlier line of this fence: { word, strip, line }
  const reportUnterminated = () => {
    for (const heredoc of pending) errors.push(`${name}:${heredoc.line}: unterminated heredoc ${heredoc.word} opened at line ${heredoc.line}`)
    pending = []
  }
  // A CRLF file leaves a trailing carriage return on each line; every check below ignores it.
  const lines = text.split("\n")
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const number = index + 1
    const report = (message) => errors.push(`${name}:${number}: ${message}`)
    if (fence === undefined) {
      const opening = fenceOpening(line)
      if (opening !== undefined) fence = { ...opening, line: number }
      continue
    }
    if (closesFence(line, fence)) {
      reportUnterminated()
      fence = undefined
      continue
    }
    if (fence.language === undefined) continue
    if (pending.length > 0) {
      // a heredoc body is data; only its terminator matters
      const bare = line.endsWith("\r") ? line.slice(0, -1) : line
      let from = 0
      if (pending[0].strip) while (bare[from] === "\t") from += 1
      if (bare.slice(from) === pending[0].word) pending.shift()
      continue
    }
    if (line.trim() === "") continue
    let code = ""
    if (COMMENT_LINE.test(line)) {
      const hits = COMMENT_HAZARDS.filter((hazard) => hazard.test(line)).map((hazard) => hazard.name)
      if (hits.length > 0) report(`a comment line must not contain ${hits.join(", ")} (a pasted comment can run or redirect); reword it`)
    } else {
      const scanned = scanLine(line)
      code = scanned.code
      if (scanned.trailing) {
        const marked = line.includes("'") || line.includes('"') || line.includes("<<")
        report(
          marked
            ? "a trailing comment (this line also holds a quote or a heredoc marker: if the # is inside it, the lint could not tell; put the comment on its own line above)"
            : "a trailing comment: put the comment on its own line above the command",
        )
      }
      for (const heredoc of scanned.heredocs) {
        heredoc.line = number
        pending.push(heredoc)
      }
    }
    if (hasUnguardedSwitchMain(code)) {
      report("git switch main must be guarded on the same line: git switch main || { <release the lock>; echo \"<why>\"; exit 1; }")
    }
  }
  if (fence !== undefined) {
    reportUnterminated()
    if (fence.language !== undefined) errors.push(`${name}:${fence.line}: unclosed ${fence.language} fence opened at line ${fence.line}`)
  }
  return errors
}
