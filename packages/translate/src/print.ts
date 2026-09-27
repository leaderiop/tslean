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
      return doc.parts.map(escapeIdent).join(".")
    case "lit":
      return printLit(doc.value)
    case "app": {
      const head = printAtom(doc.head)
      const args = doc.args.map((a) => printAtom(a))
      return [head, ...args].join(" ")
    }
    case "binop":
      return `(${printAt(doc.left, indent)} ${doc.op} ${printAt(doc.right, indent)})`
    case "lambda": {
      const params = doc.params.join(" ")
      return `(fun ${params} => ${printAt(doc.body, indent)})`
    }
    case "let":
      return `(let ${doc.name} := ${printAt(doc.value, indent)}; ${printAt(doc.body, indent)})`
    case "do":
      return printDo(doc.body, indent)
    case "match":
      return printMatch(doc, indent)
    case "if":
      return `(${printAt(doc.cond, indent)} ↔ ${printAt(doc.thenExpr, indent)} | ${printAt(doc.elseExpr, indent)})`
    case "proj":
      return `${printAtom(doc.expr)}.${doc.field}`
    case "paren":
      return printAt(doc.inner, indent)
    case "raw":
      return doc.text
  }
}

function printAtom(doc: LeanDoc): string {
  return print(doc)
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
