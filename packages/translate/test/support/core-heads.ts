import { SyntaxKind, createScanner } from "typescript/unstable/ast"
import { FORM_IDS } from "@ts-lean/tsir/builtins"
import { EMITTER_VOCABULARY } from "../../src/lean-names.ts"
import type { Translation } from "../../src/translation.ts"
import { declarationLines } from "./translate-one.ts"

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

const KEYWORDS = new Set([
  "import", "open", "variable", "namespace", "mutual", "end", "def", "partial", "structure", "inductive", "abbrev", "opaque", "where", "deriving", "Type",
  "do", "fun", "let", "match", "with", "if", "then", "else", "true", "false", "partial_fixpoint", "termination_by", "structural",
])

const WORD = "[\\p{L}_][\\p{L}\\p{N}_'?!]*"
/** A name with one component that is no part of a longer name. */
const ALONE = `(?<![\\p{L}\\p{N}_.'»])${WORD}(?![\\p{L}\\p{N}_.'?!])`
/** Where a name is declared or is a label, not read: the name of a declaration, a structure's field, a constructor of an
 * inductive, a field of a structure value or a named argument (`{ n := f0 }`, `(ε := ε)`). */
const DECLARED = new RegExp(`(?<=\\b(?:def|structure|inductive|abbrev|opaque) )${WORD}|(?<=^ +)${WORD}(?= : )|(?<=^ +\\| )${WORD}(?= \\()|(?<=[{(,] *)${WORD}(?= :=)`, "gmu")

/** The names with one component that `lean`, declarations of an emitted module file, reads and does not bind. A declaration
 * of an enclosing module captures such a name, so each must be vocabulary, which renames that declaration (T-P2-40). */
export function freeNames(lean: string): readonly string[] {
  // Each declaration binds its own names: a parameter, a `let`, the names of a `fun` and of a `match` arm's pattern. In a
  // pattern the emission's binders are lower-case; a capitalised word there is a constructor, read.
  // `namespace N`, `export S (a b)` and `end N` name declarations of the emission by their whole name: an alias in `N` for `S.a`.
  return codeOf(lean).replace(/^(?:namespace|end|export) .*$/gm, " ").split(/\n(?=\s*(?:partial )?(?:def|structure|inductive|abbrev|opaque) )/).flatMap((chunk) => {
    const read = chunk.replace(DECLARED, "«»")
    const bound = new Set([...read.matchAll(new RegExp(`(?<=\\(|let )(${WORD})(?= :| ←)`, "gu"))].map((m) => m[1]!))
    for (const pattern of read.matchAll(/(?:fun|\|) ([^|\n]*?) =>/g)) for (const [name] of pattern[1]!.matchAll(new RegExp(ALONE, "gu"))) if (!/^\p{Lu}/u.test(name)) bound.add(name)
    return [...read.matchAll(new RegExp(ALONE, "gu"))].map(([name]) => name).filter((name) => !bound.has(name) && !KEYWORDS.has(name))
  })
}

/** The text of a module's file apart from its emitted functions and constants, which the validator of `name-capture.test.ts`
 * judges: the header, the type declarations with their helpers and `deriving` clauses, and the codecs. It is what is LEFT of
 * the file, so a part the emission adds is judged here without being named. */
export function besideDeclarations(translation: Translation, path: string): string {
  const text = translation.files[translation.modules.get(path)!.file]!
  const lines = text.split("\n")
  for (const d of translation.declarations.values()) {
    if (d.module === path && d.kind !== "type" && d.status === "emitted") lines.fill("", d.leanLine - 1, d.leanLine - 1 + declarationLines(translation, d, text).length)
  }
  return lines.join("\n")
}

/** The line that allows a file more depth, directly below its imports (`withDepth`, T-P6-273). A keyword and the name of an option of Lean: no declaration
 * captures them (`declaration-too-large.test.ts` has a source with both as names). It is this one line and {@link WORK_LINE}; any other `set_option` is read. */
const DEPTH_LINE = /^((?:import .*\n)+)set_option maxRecDepth \d+\n/

/** The line that gives a codec of ours more of Lean's work where it takes a structure apart (`withWork`, T-P6-450). It too holds only keywords and the name of an option
 * of Lean (`tuple-structures.test.ts` has a source with them as names). It is this line with this number, directly before such a codec or a `mutual` block. */
const WORK_LINE = /^ *set_option maxHeartbeats 1000000 in\n(?= *(?:mutual$|\/--.*-\/\n *def (?:enc|dec|encS)_))/gm

/** The names of {@link besideDeclarations} an enclosing module could declare: read with one component, not vocabulary. */
export const capturableTypeNames = (translation: Translation, path: string): readonly string[] =>
  freeNames(besideDeclarations(translation, path).replace(DEPTH_LINE, "$1\n").replace(WORK_LINE, "")).filter((name) => !EMITTER_VOCABULARY.has(name))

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
