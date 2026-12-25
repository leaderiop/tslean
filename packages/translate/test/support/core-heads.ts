import { SyntaxKind, createScanner } from "typescript/unstable/ast"
import { FORM_IDS } from "@ts-lean/tsir/builtins"

/** The rule of T-P2-55 on Lean core names, as two checks (T-P6-211): a name written with its namespace (`Option.map`) is
 * resolved inside the enclosing namespaces first, so a sibling module `option.ts` (`<Parent>.Option`) that declares `map`
 * captures it. Every such name is written from `_root_`.
 *
 * What a module can capture is known: a component of a module's namespace is a capital letter, then letters and digits
 * (`lean-names.ts`, `layoutProblems`), and never the root namespace or `TsLean`. So a dotted name whose head has that shape
 * is captured by the module of that name, whether Lean core has the name today or not, and no list of core namespaces is
 * needed. A type of the program (`Record_P`, `Union_U.tsTag`) holds a `_`, which no component does. */

/** Stands for a `${…}` of a template literal: any text. */
const HOLE = "□"

/** A dotted name whose head a module's namespace component can be. The head starts the name: nothing before it belongs to
 * an identifier, a longer dotted name, a quoted one or a declaration id (`Context#Service.op`). */
const DOTTED = new RegExp(`(?<![\\p{L}\\p{N}_.'»#])([A-Z][A-Za-z0-9]*)\\.(?=[\\p{L}_«${HOLE}])(?:«»|[\\p{L}\\p{N}_'?!${HOLE}])+`, "gu")

/** `text` with every quoted name (`«Directory.findUser»`) emptied: it is one component, whatever it holds. */
const unquoted = (text: string): string => text.replace(/«[^»]*»/g, "«»")

/** The names of `text` that a module can capture; `own` are the heads that name no module. */
const capturable = (text: string, own: ReadonlySet<string>): readonly string[] =>
  [...unquoted(text).matchAll(DOTTED)].filter((m) => !own.has(m[1]!)).map((m) => m[0])

/** Lean text without its comments and the contents of its string literals and quoted names. */
const codeOf = (lean: string): string =>
  unquoted(lean.replace(/"(?:[^"\\]|\\[\s\S])*"|«[^»]*»|--[^\n]*|\/-[\s\S]*?-\//g, (part) => (part.startsWith('"') ? '""' : part.startsWith("«") ? part : " ")))

/** The names of an emitted Lean file that a module can capture. `locals` are the names the program binds: Lean reads
 * `LIMIT.getDM` of a local `LIMIT` as the local's. One spelled like a core name the emission writes is renamed (T-P2-40). */
export const capturableNames = (lean: string, root: string, locals: ReadonlySet<string> = new Set()): readonly string[] =>
  capturable(codeOf(lean), new Set(["TsLean", root, ...locals]))

const KEYWORDS = new Set(["def", "do", "fun", "let", "match", "with", "if", "then", "else", "mutual", "end", "partial", "true", "false", "partial_fixpoint", "termination_by", "structural"])

/** The names with one component that the codecs of an emitted module file read and do not bind. A declaration of an enclosing
 * module captures such a name, so each must be vocabulary, which renames that declaration (T-P2-40). The names of the
 * other declarations are checked in `name-capture.test.ts`. */
export function freeCodecNames(lean: string, codecNamespace: string): readonly string[] {
  const from = lean.indexOf(`\nnamespace ${codecNamespace}\n`)
  if (from < 0) return []
  const block = codeOf(lean.slice(from, lean.indexOf(`\nend ${codecNamespace}\n`, from)))
  const word = "[\\p{L}_][\\p{L}\\p{N}_'?!]*"
  const free: string[] = []
  // Each definition binds its own names: a parameter, a `let`, the names of a `fun` and of a `match` arm's pattern.
  for (const chunk of block.split(/\n(?=\s*(?:partial )?def )/).slice(1)) {
    const bound = new Set([...chunk.matchAll(new RegExp(`(?<=\\(|let )(${word})(?= :| ←)`, "gu"))].map((m) => m[1]!))
    for (const pattern of chunk.matchAll(/(?:fun|\|) ([^|\n]*?) =>/g)) for (const m of pattern[1]!.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_.'»])${word}(?!\\.)`, "gu"))) bound.add(m[0])
    for (const m of chunk.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_.'»«])(${word})(?![\\p{L}\\p{N}_.'?!])(?!\\s*:=)`, "gu"))) if (!bound.has(m[1]!) && !KEYWORDS.has(m[1]!)) free.push(m[1]!)
  }
  return free.filter((name) => !/^(?:enc|encS|dec)_/.test(name))
}

/** A string or template literal of a TypeScript source, each `${…}` as {@link HOLE}. */
interface Literal {
  readonly text: string
  readonly line: number
  /** An object literal's property name. */
  readonly key: boolean
  /** The function whose argument list the literal is directly in (`f` of `f(a, "x")`). */
  readonly callee: string | undefined
}

/** Every string and template literal of `source`, the ones inside a `${…}` too, read with TypeScript's own scanner. */
function literals(source: string): readonly Literal[] {
  const scanner = createScanner(true)
  scanner.setText(source)
  const out: Literal[] = []
  /** The open brackets; a template's `${` holds the text so far. */
  const open: { readonly callee?: string | undefined; readonly template?: { text: string; readonly at: number; readonly callee: string | undefined } }[] = []
  const lineAt = (at: number): number => source.slice(0, at).split("\n").length
  let before = ""
  /** A plain literal waits for the next token, which says whether it is a property name. */
  let waiting: { readonly text: string; readonly at: number; readonly first: boolean; readonly callee: string | undefined } | undefined
  const settle = (next: string): void => {
    if (waiting !== undefined) out.push({ text: waiting.text, line: lineAt(waiting.at), key: waiting.first && next === ":", callee: waiting.callee })
    waiting = undefined
  }
  for (let token = scanner.scan(); token !== SyntaxKind.EndOfFile; token = scanner.scan()) {
    // A `/` that follows no operand opens a regular expression, which may hold quotes.
    if ((token === SyntaxKind.SlashToken || token === SyntaxKind.SlashEqualsToken) && !/[\w$)\]`"'}]$/.test(before)) token = scanner.reScanSlashToken()
    const template = token === SyntaxKind.CloseBraceToken ? open.at(-1)?.template : undefined
    if (template !== undefined) {
      settle("}")
      token = scanner.reScanTemplateToken(false)
      template.text += HOLE + scanner.getTokenValue()
      if (token === SyntaxKind.TemplateTail) {
        open.pop()
        out.push({ text: template.text, line: lineAt(template.at), key: false, callee: template.callee })
        before = "`"
      } else before = "${"
      continue
    }
    const text = scanner.getTokenText()
    settle(text)
    const callee = open.at(-1)?.callee
    if (token === SyntaxKind.TemplateHead) {
      open.push({ template: { text: scanner.getTokenValue(), at: scanner.getTokenStart(), callee } })
      before = "${"
      continue
    }
    if (token === SyntaxKind.StringLiteral || token === SyntaxKind.NoSubstitutionTemplateLiteral) {
      waiting = { text: scanner.getTokenValue(), at: scanner.getTokenStart(), first: before === "{" || before === ",", callee }
    } else if (text === "(" || text === "[" || text === "{") {
      open.push({ callee: text === "(" && /^[\w$]+$/.test(before) ? before : undefined })
    } else if (text === ")" || text === "]" || text === "}") {
      open.pop()
    }
    before = text
  }
  settle("")
  return out
}

/** The functions of the translator that take the id of a call form (`"Array.sort:default"`), which names a member of
 * JavaScript's library. The id is exempt only there: `ident("Array.map")` writes a Lean name. */
const TAKES_FORM = ["noEmission", "defaultSortRow", "dateNoEmission", "noReference"]

const FORMS: ReadonlySet<string> = new Set(FORM_IDS)

export interface SourceName {
  readonly line: number
  readonly name: string
}

/** The names a translator source writes in its literals that a module can capture. Not Lean text, so exempt: a property name
 * (a facade row's form), a form id given to a function of {@link TAKES_FORM}, what a message quotes in backticks
 * (`` `Array.isArray` ``) and a file name (`Oracle.lean`).
 * Not seen: a head that is itself a `${…}`, or a name joined from two literals. The emitted text shows those. */
export function capturableSourceNames(source: string): readonly SourceName[] {
  return literals(source)
    .filter((l) => !l.key && !(l.callee !== undefined && TAKES_FORM.includes(l.callee) && FORMS.has(l.text)))
    .flatMap((l) => capturable(l.text.replace(/`[^`]*`/g, " "), new Set(["TsLean"])).filter((name) => !name.endsWith(".lean")).map((name) => ({ line: l.line, name })))
}
