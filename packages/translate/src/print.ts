import type { LeanDoc } from "./leandoc.ts"

/** Render a LeanDoc AST to Lean source text. Pure and deterministic: the same
 * AST always produces the same string. Handles precedence, parenthesization,
 * indentation (for `do` and `match`) and string escaping. */
export function print(doc: LeanDoc): string {
  return printAt(doc, 0)
}

function printAt(doc: LeanDoc, indent: number): string {
  switch (doc.k) {
    case "ident":
      // A part may itself be dotted (`TsLean.JsNum.add`): escape each segment,
      // never the whole qualified name (`«TsLean.JsNum.add»` is an unknown name).
      return doc.parts.flatMap((part) => part.split(".")).map(escapeIdent).join(".")
    case "lit":
      return printLit(doc.value)
    case "app": {
      const head = printAtom(doc.head, indent)
      const args = doc.args.map((a) => printAtom(a, indent))
      return [head, ...args].join(" ")
    }
    case "binop":
      return `(${printAt(doc.left, indent)} ${doc.op} ${printAt(doc.right, indent)})`
    case "lambda": {
      const params = doc.params.length === 0 ? "()" : doc.params.join(" ")
      return `(fun ${params} => ${printAt(doc.body, indent)})`
    }
    case "let":
      return `(let ${doc.name} := ${printAt(doc.value, indent)}; ${printAt(doc.body, indent)})`
    case "do":
      return printDo(doc.body, indent)
    case "match":
      return printMatch(doc, indent)
    case "if":
      return `(if ${printAt(doc.cond, indent)} then ${printAt(doc.thenExpr, indent)} else ${printAt(doc.elseExpr, indent)})`
    case "proj":
      return `${printAtom(doc.expr, indent)}.${escapeIdent(doc.field)}`
    case "paren":
      return isDelimited(doc.inner) ? printAt(doc.inner, indent) : `(${printAt(doc.inner, indent)})`
    case "raw":
      return doc.text
  }
}

/** Documents that already delimit themselves: a `paren` around them adds
 * nothing (`binop`/`lambda`/`if`/`let` print their own parentheses). */
function isDelimited(doc: LeanDoc): boolean {
  switch (doc.k) {
    case "ident":
    case "lit":
    case "binop":
    case "lambda":
    case "let":
    case "if":
    case "paren":
      return true
    case "proj":
      return isDelimited(doc.expr)
    case "raw":
      return /^\(.*\)$/s.test(doc.text) && balanced(doc.text) || /^[A-Za-z_«][\w.'«»]*$/.test(doc.text)
    default:
      return false
  }
}

/** True when the outer `(` of `text` closes at its very last character. */
function balanced(text: string): boolean {
  let depth = 0
  let inString = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (inString) {
      if (c === "\\") i++
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') inString = true
    else if (c === "(") depth++
    else if (c === ")") {
      depth--
      if (depth === 0 && i < text.length - 1) return false
    }
  }
  return depth === 0
}

/** An application argument / projection base: compound terms are
 * parenthesized so `f (g x) y` and `(f x).field` keep their structure. */
function printAtom(doc: LeanDoc, indent = 0): string {
  const text = printAt(doc, indent)
  switch (doc.k) {
    case "app":
    case "do":
    case "match":
      return `(${text})`
    case "raw":
      return isDelimited(doc) || /^[\w.'«»]+$/.test(text) ? text : `(${text})`
    default:
      return text
  }
}

function printLit(value: string | number | boolean): string {
  if (typeof value === "string") return escapeString(value)
  if (typeof value === "boolean") return value ? "true" : "false"
  return String(value)
}

/** Escape a string literal per Lean rules: double quotes and backslashes
 * are escaped; `\n` and `\t` use their escape sequences. */
function escapeString(s: string): string {
  const escaped = s
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\n", "\\n")
    .replaceAll("\t", "\\t")
    .replaceAll("\r", "\\r")
    // Remaining control characters use Lean's `\xNN` escape.
    .replaceAll(/[\u0000-\u001f\u007f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, "0")}`)
  return `"${escaped}"`
}

/** Escape an identifier with `«»` when it contains non-identifier characters
 * or matches a Lean keyword. */
function escapeIdent(name: string): string {
  if (/^[a-zA-Z_'][a-zA-Z0-9_'!?]*$/.test(name) && !LEAN_KEYWORDS.has(name)) {
    return name
  }
  return `«${name}»`
}

const LEAN_KEYWORDS = new Set([
  "begin", "end", "fun", "if", "then", "else", "match", "with", "let", "in",
  "do", "return", "have", "show", "assume", "apply", "exact", "intro", "refine",
  "inductive", "structure", "def", "theorem", "axiom", "variable", "universe",
  "import", "open", "export", "section", "namespace", "example", "class",
  "instance", "deriving", "retract", "unsafe", "partial", "private", "protected",
  "qualified", "prelude", "set_option", "nest", "mutual", "escaping",
])

function printDo(body: readonly LeanDoc[], indent: number): string {
  const inner = indent + 2
  const stmts = body.map((stmt) => `${" ".repeat(inner)}${printAt(stmt, inner)}`)
  return `do\n${stmts.join("\n")}`
}

function printMatch(doc: { readonly subject: LeanDoc; readonly arms: readonly { readonly pattern: string; readonly body: LeanDoc }[] }, indent: number): string {
  const inner = indent + 2
  const subject = printAt(doc.subject, indent)
  const arms = doc.arms.map((arm) => {
    const body = printAt(arm.body, inner + 2)
    return `${" ".repeat(inner)}| ${arm.pattern} => ${body}`
  })
  return `match ${subject} with\n${arms.join("\n")}`
}
