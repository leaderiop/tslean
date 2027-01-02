import { createHash } from "node:crypto"
import { readFileSync, realpathSync } from "node:fs"
import { basename, dirname, resolve } from "node:path"
import type { TsirProgram } from "@ts-lean/tsir"
import { idModule, idName, stronglyConnected } from "@ts-lean/tsir"
import type { LateRefusal } from "../diagnostics.ts"
import { sourcesOf } from "../imported-files.ts"
import { Disk, WORK, filesOfNode, type FileOfNode } from "../node-file.ts"
import type { LoadedProject } from "../project.ts"
import { SyntaxKind, createScanner, nextWord, type Node, type SourceFile } from "../tsapi.ts"
import { fileKinds } from "./file-kind.ts"
import { projectCode } from "./project-code.ts"
import type { AskOutside, RequiredOutside } from "./required-modules.ts"
import { isModule } from "./syntax-shape.ts"

/** A JavaScript file behind a declaration that the project wrote, which loads a file of the project (T-P6-673, EL-COMP-005 §2.1).
 *
 * The assumption `a:unread-code` names such code, and a claim rests on it. Where that code visibly loads the file that holds the state, there is no doubt
 * to state: it has the object in its hands, and no type stops a write. So the state of each file that it gets at is refused. What it does not visibly get at
 * keeps the assumption: a file is read as words here, and a text that `eval` runs does not show.
 *
 * A package is read too (T-P6-847): a workspace can have one that loads the project back. Of a load in it that does not say what it loads nothing is refused, for
 * most packages know nothing of the project; the assumption names the package then. What a file loads also decides which code runs first (`load-order.ts`). */
interface Loader {
  /** What the project imports, and where. */
  readonly name: string
  readonly at: string
  readonly statement: Node
  /** The line of the JavaScript that loads, and what: a path, or nothing where the name is computed. */
  readonly line: string
  readonly loads: string | undefined
  /** The files of the project that it gets at, by their paths in small letters. */
  readonly reaches: ReadonlySet<string>
}

/** `isOutside`: it stands in no braces. `isOfFile`: in no function that has its own `arguments`. `isFirst`: before it on its line stand only comments.
 * `isJoined`: nothing stands between it and the word before. */
type Word = { readonly kind: SyntaxKind; readonly text: string; readonly start: number; readonly isOutside: boolean; readonly isOfFile: boolean; readonly isFirst: boolean; readonly isJoined: boolean }
/** What a file loads: a name, or `undefined` for one that is computed. */
interface Load {
  readonly name: string | undefined
  readonly start: number
  /** It stands in a function that the file does not call at once: nobody sees whether it runs while the file is loaded. */
  readonly isInFunction?: boolean
  /** `static`: `from "x"` or `import "x"`, which Node loads before the file runs. `later`: an `import()`. Any other asks by `require`. */
  readonly by?: "static" | "later"
}

const isText = (word: Word | undefined): boolean => word?.kind === SyntaxKind.StringLiteral || word?.kind === SyntaxKind.NoSubstitutionTemplateLiteral
const ENDS_A_VALUE: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.NumericLiteral, SyntaxKind.BigIntLiteral, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateTail, SyntaxKind.RegularExpressionLiteral,
  SyntaxKind.CloseBracketToken, SyntaxKind.ThisKeyword, SyntaxKind.SuperKeyword, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword,
  SyntaxKind.PlusPlusToken, SyntaxKind.MinusMinusToken,
])
/** After a word of these in `(…)` stands a statement. */
const HEADS: ReadonlySet<string> = new Set(["if", "while", "for", "with"])
/** After a word of these and `(…)` the `{` begins no function. */
const CONTROLS: ReadonlySet<string> = new Set([...HEADS, "switch", "catch"])
/** A `{` after one of these begins a block or the body of something. */
const BEFORE_A_BLOCK: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.SemicolonToken, SyntaxKind.CloseParenToken, SyntaxKind.CloseBraceToken, SyntaxKind.EqualsGreaterThanToken, SyntaxKind.ElseKeyword, SyntaxKind.DoKeyword, SyntaxKind.TryKeyword,
  SyntaxKind.FinallyKeyword, SyntaxKind.CatchKeyword, SyntaxKind.StaticKeyword, SyntaxKind.Identifier,
])
const isMemberName = (words: readonly Word[], at: number): boolean => words[at - 1]?.kind === SyntaxKind.DotToken || words[at - 1]?.kind === SyntaxKind.QuestionDotToken

/** What stands before the `(` that comes next: the word of a statement, `function` with or without `*` and a name, or something else. */
function headOf(words: readonly Word[]): "statement" | "function" | "other" {
  const [before, second, third] = [words.at(-1), words.at(-2), words.at(-3)]
  if (CONTROLS.has(before?.text ?? "") || (before?.kind === SyntaxKind.AwaitKeyword && second?.kind === SyntaxKind.ForKeyword)) return "statement"
  return [before, second, third].some((word, i) => word?.kind === SyntaxKind.FunctionKeyword && (i < 2 || second?.kind === SyntaxKind.AsteriskToken)) ? "function" : "other"
}

/** Does a value end with the word at `i`, which is no `)` and no `}`? */
function endsValue(words: readonly Word[], i: number): boolean {
  const [kind, before] = [words[i]?.kind, words[i - 1]?.kind]
  if (kind === undefined) return false
  if (isMemberName(words, i) || kind === SyntaxKind.Identifier || ENDS_A_VALUE.has(kind)) return true
  if (kind === SyntaxKind.AwaitKeyword || kind === SyntaxKind.YieldKeyword) return false
  // `for (const x of /a/…)`, and a name `of`. The other words after `with` in the list of TypeScript (`type`, `from`) are names in JavaScript.
  if (kind === SyntaxKind.OfKeyword) return !(before === SyntaxKind.Identifier || before === SyntaxKind.CloseBracketToken || before === SyntaxKind.CloseBraceToken)
  return kind > SyntaxKind.WithKeyword
}

/** Is the word at `i` a key of an object, `{ name: …`? In `a ? name : b` it is a value. */
const isKey = (words: readonly Word[], i: number): boolean =>
  words[i + 1]?.kind === SyntaxKind.ColonToken && (words[i - 1]?.kind === SyntaxKind.OpenBraceToken || words[i - 1]?.kind === SyntaxKind.CommaToken)

/** Space and comments between two words. Most of an installed package is comments, and the scanner takes them sign by sign. */
const BETWEEN = /(?:\s+|\/\*[^]*?\*\/|\/\/.*)*/y
const LINE_BREAK = /[\n\r\u2028\u2029]/

/** The words of a file. A `/` after a value divides, and elsewhere it begins a regular expression, in which a quote begins no text. So each bracket is kept with what
 * it is: after `if (x)` and after a block comes a statement, and after `(x)` and an object a `/` divides. */
function wordsOf(text: string): readonly Word[] {
  WORK.texts++
  const code = text.replace(/^#!.*/, (line) => " ".repeat(line.length))
  const scanner = createScanner(true, undefined, code)
  /** Goes on behind the space and the comments at `from`. Is there a line break in them? */
  const passes = (from: number): boolean => {
    BETWEEN.lastIndex = from
    BETWEEN.test(code)
    scanner.resetTokenState(BETWEEN.lastIndex)
    return LINE_BREAK.test(code.slice(from, BETWEEN.lastIndex))
  }
  const words: Word[] = []
  const open: ("template" | "block" | "value")[] = []
  /** For each `(` what stands before it, and for each `{` whether the body of a function begins there that has `arguments` of its own. An arrow function has none. In
   * doubt it is none: a method can have its `{` on the next line, and so can a block below a call. */
  const heads: ("statement" | "function" | "other")[] = []
  const bodies: boolean[] = []
  let head: (typeof heads)[number] | undefined
  let end = 0
  let isBelow = passes(end)
  let braces = 0
  /** Whether a statement comes after the last word, a `)` or a `}`. */
  let ends = false
  const opened = (kind: SyntaxKind): "block" | "value" => {
    const [before, second] = [words.at(-1), words.at(-2)]
    if (kind === SyntaxKind.OpenParenToken) return before !== undefined && !isMemberName(words, words.length - 1) && (HEADS.has(before.text) || (before.kind === SyntaxKind.AwaitKeyword && second?.kind === SyntaxKind.ForKeyword)) ? "block" : "value"
    if (before === undefined || BEFORE_A_BLOCK.has(before.kind)) return "block"
    // `{ {`, and the `:` of a label or a `case`, in a block; `a: {` in an object.
    return (before.kind === SyntaxKind.OpenBraceToken || before.kind === SyntaxKind.ColonToken) && open.at(-1) !== "value" ? "block" : "value"
  }
  const divides = (): boolean => {
    const word = words.at(-1)
    if (word === undefined) return false
    if (word.kind === SyntaxKind.CloseParenToken || word.kind === SyntaxKind.CloseBraceToken) return !ends
    return endsValue(words, words.length - 1)
  }
  for (let kind = nextWord(scanner); kind !== SyntaxKind.EndOfFile; kind = nextWord(scanner)) {
    if ((kind === SyntaxKind.SlashToken || kind === SyntaxKind.SlashEqualsToken) && !divides()) kind = scanner.reScanSlashToken()
    if (kind === SyntaxKind.OpenBraceToken || kind === SyntaxKind.OpenParenToken) open.push(opened(kind))
    if (kind === SyntaxKind.TemplateHead) open.push("template")
    if (kind === SyntaxKind.CloseBraceToken && open.at(-1) === "template") kind = scanner.reScanTemplateToken(false)
    const start = scanner.getTokenStart()
    const isFirst = words.length === 0 || isBelow || scanner.hasPrecedingLineBreak()
    if (kind === SyntaxKind.OpenParenToken) heads.push(headOf(words))
    if (kind === SyntaxKind.CloseParenToken) head = heads.pop()
    if (kind === SyntaxKind.OpenBraceToken) {
      braces += 1
      bodies.push(words.at(-1)?.kind === SyntaxKind.CloseParenToken && (head === "function" || (head === "other" && !isFirst)))
    }
    if (kind === SyntaxKind.CloseBraceToken) {
      braces -= 1
      bodies.pop()
    }
    if (kind === SyntaxKind.CloseBraceToken || kind === SyntaxKind.CloseParenToken || kind === SyntaxKind.TemplateTail) ends = open.pop() === "block"
    // At a sign the scanner still has the text of the word before it.
    const isSign = kind === SyntaxKind.Unknown || (kind >= SyntaxKind.OpenBraceToken && kind < SyntaxKind.Identifier)
    words.push({ kind, text: isSign ? "" : scanner.getTokenValue(), start, isOutside: braces === 0, isOfFile: !bodies.includes(true), isFirst, isJoined: start === end })
    end = scanner.getTokenEnd()
    isBelow = passes(end)
  }
  return words
}

/** What of Node's `module` loads nothing and gives no loader. Of every other member we do not know what it loads. */
const NO_LOADER: ReadonlySet<string> = new Set(["builtinModules", "isBuiltin", "constants", "SourceMap", "findSourceMap", "getSourceMapsSupport", "setSourceMapsSupport", "stripTypeScriptTypes", "syncBuiltinESMExports", "enableCompileCache", "flushCompileCache", "getCompileCacheDir"])
const NODE_MODULE: ReadonlySet<string> = new Set(["module", "node:module"])
const GIVES_A_MODULE: ReadonlySet<string> = new Set(["require", "import", "getBuiltinModule"])
/** Keys under which an object of Node has a loader, or the module that was started. */
const LOADER: ReadonlySet<string> = new Set(["require", "mainModule", "getBuiltinModule"])
/** What a module object tells of itself. Each other member leads to a loader or to what another module gives: `parent`, `children`, `constructor`, …. */
const TELLS: ReadonlySet<string> = new Set(["id", "filename", "loaded", "paths", "path", "isPreloading"])
const MAIN: ReadonlySet<string> = new Set(["main", "parent"])
const MAIN_OF_PROCESS: ReadonlySet<string> = new Set(["mainModule"])
const EXPORTS: ReadonlySet<string> = new Set(["exports"])
const RESOLVE: ReadonlySet<string> = new Set(["resolve"])
const META: ReadonlySet<string> = new Set(["meta"])
const BUILT_IN: ReadonlySet<string> = new Set(["getBuiltinModule"])
const ARGUMENTS: ReadonlySet<string> = new Set(["arguments"])
/** Where a value stands beside one of these it is looked at, and nobody gets it. Before it: */
const ASKED_BEFORE: ReadonlySet<SyntaxKind | undefined> = new Set([
  SyntaxKind.TypeOfKeyword, SyntaxKind.ExclamationToken, SyntaxKind.EqualsEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken,
])
/** After it. A module is no falsy value, so `module && x` is `x`. */
const ASKED_AFTER: ReadonlySet<SyntaxKind | undefined> = new Set([
  SyntaxKind.AmpersandAmpersandToken, SyntaxKind.EqualsEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken,
])
const GOES_ON: ReadonlySet<SyntaxKind | undefined> = new Set([SyntaxKind.DotToken, SyntaxKind.QuestionDotToken, SyntaxKind.OpenBracketToken, SyntaxKind.OpenParenToken, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateHead])

const isDot = (word: Word | undefined): boolean => word?.kind === SyntaxKind.DotToken || word?.kind === SyntaxKind.QuestionDotToken

/** Is a module object, the words from `at` to before `end`, only looked at? It is compared or tested, or it tells something of itself. */
function isAsked(words: readonly Word[], at: number, end: number): boolean {
  if (isDot(words[end])) return TELLS.has(words[end + 1]?.text ?? "")
  return !GOES_ON.has(words[end]?.kind) && (ASKED_BEFORE.has(words[at - 1]?.kind) || ASKED_AFTER.has(words[end]?.kind))
}

/** Does `module`, the word at `i`, lead to a loader? It does in every use but these: it is asked something, its own `exports`, its `require`, which is read as the
 * one without `module`, whether it has a `parent`, a key of this name, and another value that gets the name. */
function givesModule(words: readonly Word[], i: number): boolean {
  const [before, next, member] = [words[i - 1]?.kind, words[i + 1]?.kind, words[i + 2]]
  if (isDot(words[i + 1]) && (EXPORTS.has(member?.text ?? "") || member?.kind === SyntaxKind.RequireKeyword)) return false
  if (isDot(words[i + 1]) && MAIN.has(member?.text ?? "")) return !isAsked(words, i, i + 3)
  return !isKey(words, i) && next !== SyntaxKind.EqualsToken && !isAsked(words, i, i + 1)
}

/** The names that `{ a, b as c }`, `{ a, b: c }`, `M` or `* as M` gives to the module or to a member of it, without those that give no loader. */
function namesGiven(clause: readonly Word[]): readonly string[] {
  const names: string[] = []
  let isListed = false
  clause.forEach((word, i) => {
    const next = clause[i + 1]?.kind
    if (word.kind === SyntaxKind.OpenBraceToken) isListed = true
    else if (word.kind === SyntaxKind.CloseBraceToken) isListed = false
    else if (!isListed && word.kind !== SyntaxKind.AsteriskToken && word.kind !== SyntaxKind.CommaToken && word.kind !== SyntaxKind.AsKeyword) names.push(word.text)
    else if (isListed && (next === SyntaxKind.CommaToken || next === SyntaxKind.CloseBraceToken || next === SyntaxKind.EqualsToken) && word.kind !== SyntaxKind.CommaToken && clause[i - 1]?.kind !== SyntaxKind.EqualsToken) {
      const isRenamed = clause[i - 1]?.kind === SyntaxKind.AsKeyword || clause[i - 1]?.kind === SyntaxKind.ColonToken
      if (!NO_LOADER.has((isRenamed ? clause[i - 2]! : word).text)) names.push(word.text)
    }
  })
  return names
}

const namesModule = (words: readonly Word[]): boolean => words.some((word) => isText(word) && NODE_MODULE.has(word.text))

/** The uses of Node's `module` that can load. It makes loaders, and a file gives them, it and its members any name. One use is followed: a loader that is made
 * under the name `require`, which it has in a CommonJS file. Of every other nobody sees what it loads. */
function loadersMade(words: readonly Word[]): readonly Load[] {
  if (!namesModule(words)) return NOTHING
  const made: Load[] = []
  const given = new Set<string>()
  const clauses = new Set<Word>()
  const give = (from: number, to: number): void => {
    for (const name of namesGiven(words.slice(from, to))) given.add(name)
    for (const word of words.slice(from, to)) clauses.add(word)
  }
  /** `at`: the first word of a value that is the module or a member, and `end` the word after it. */
  const use = (at: number, end: number): void => {
    const hasMember = words[end]?.kind === SyntaxKind.DotToken
    if (hasMember && NO_LOADER.has(words[end + 1]?.text ?? "")) return
    const isCalled = words[hasMember ? end + 2 : end]?.kind === SyntaxKind.OpenParenToken
    if (!isCalled || words[at - 1]?.kind !== SyntaxKind.EqualsToken || words[at - 2]?.kind !== SyntaxKind.RequireKeyword) made.push({ name: undefined, start: words[at]!.start })
  }
  words.forEach((word, i) => {
    if (!isText(word) || !NODE_MODULE.has(word.text)) return
    if (words[i - 1]?.kind === SyntaxKind.FromKeyword) {
      const from = words.findLastIndex(({ kind }, at) => at < i && (kind === SyntaxKind.ImportKeyword || kind === SyntaxKind.ExportKeyword))
      if (words[from]?.kind === SyntaxKind.ImportKeyword) give(from + 1, i - 1)
      else made.push({ name: undefined, start: words[i - 1]!.start })
    }
    if (words[i - 1]?.kind !== SyntaxKind.OpenParenToken || !GIVES_A_MODULE.has(words[i - 2]?.text ?? "")) return
    let at = i - 2
    while (isMemberName(words, at)) at -= 2
    let end = i + 2
    while (words[at - 1]?.kind === SyntaxKind.AwaitKeyword || (words[at - 1]?.kind === SyntaxKind.OpenParenToken && words[end]?.kind === SyntaxKind.CloseParenToken)) {
      if (words[at - 1]!.kind === SyntaxKind.OpenParenToken) end += 1
      at -= 1
    }
    const isPattern = words[at - 2]?.kind === SyntaxKind.CloseBraceToken
    const isNamed = isPattern || (words[at - 2]?.kind === SyntaxKind.Identifier && !isMemberName(words, at - 2) && words[at - 3]?.kind !== SyntaxKind.EqualsToken)
    if (words[at - 1]?.kind !== SyntaxKind.EqualsToken || !isNamed || words[end]?.kind === SyntaxKind.DotToken) return use(at, end)
    give(isPattern ? words.findLastIndex(({ kind }, k) => k < at - 2 && kind === SyntaxKind.OpenBraceToken) : at - 2, at - 1)
  })
  words.forEach((word, i) => {
    if (given.has(word.text) && !clauses.has(word) && !isText(word) && !isMemberName(words, i)) use(i, i + 1)
  })
  return made
}

/** What the words of a file say, wherever it stands. */
export interface Said {
  /** `from "x"`, `import "x"`, a dynamic `import`, and `require`, in every use of it that does not say what it loads too. */
  readonly loads: readonly Load[]
  readonly runsText: boolean
  /** The texts that something is called with, where the file names Node's `module`: a loader that it makes itself has any name. */
  readonly given: readonly (Load & { readonly name: string })[]
  readonly isEs: boolean
  /** {@link firstAwait}, looked for once somebody asks. */
  readonly waitsAt: () => number | undefined
}
/** By the path of the file, with the text that was read: a package is read as words once in a process, and a file that has changed once more. */
const SAID = new Map<string, { readonly read: string; readonly said: Said }>()

/** What {@link saysOf} gives for each file of the release of Effect that scripts/gen-effect-loads.mjs reads, by the {@link digestOf} its text (T-P6-876). No name and no
 * version counts: a file that somebody changed is read. */
const KEPT = JSON.parse(readFileSync(new URL("./effect-loads.json", import.meta.url), "utf8")) as Readonly<Record<string, Omit<Said, "waitsAt"> & { readonly waitsAt?: number }>>
export const digestOf = (text: string): string => createHash("sha256").update(text).digest("hex")

/** What `text` says, which stands in the file `path`. */
export function saidIn(path: string, text: string): Said {
  const known = SAID.get(path)
  if (known?.read === text) return known.said
  const kept = KEPT[digestOf(text)]
  const said = kept === undefined ? saysOf(text) : { ...kept, waitsAt: () => kept.waitsAt }
  SAID.set(path, { read: text, said })
  return said
}

/** What the words of `text` say. */
export function saysOf(text: string): Said {
  const words = wordsOf(text)
  const bodies = bodiesOf(words)
  const isLater = (start: number): boolean => bodies.some(([from, to]) => words[from]!.start <= start && start <= words[to]!.start)
  const given = namesModule(words) ? words.filter((word, i) => isText(word) && words[i - 1]?.kind === SyntaxKind.OpenParenToken).map(({ text: name, start }) => ({ name, start, isInFunction: isLater(start) })) : []
  let awaited: { readonly at: number | undefined } | undefined
  return {
    loads: loadsIn(words).map((load) => ({ ...load, isInFunction: isLater(load.start) })), runsText: runsText(words), given, isEs: isOfEs(words),
    waitsAt: () => (awaited ??= { at: firstAwait(text) }).at,
  }
}

/** Whether the file is a module of ES, by a statement that only such a file can have. There `module` and `arguments` are names like any other. */
const isOfEs = (words: readonly Word[]): boolean =>
  words.some(({ kind, isOutside }, i) => isOutside && !isMemberName(words, i) && (kind === SyntaxKind.ExportKeyword || (kind === SyntaxKind.ImportKeyword && words[i + 1]?.kind !== SyntaxKind.OpenParenToken && !isDot(words[i + 1]))))

/** Whether the file can make code out of a text: nobody sees what that code loads. `eval` counts wherever it stands, for `(0, eval)(text)` runs the text too, and `Function`
 * wherever somebody can get it. */
const runsText = (words: readonly Word[]): boolean =>
  words.some((word, i) => {
    if (!RUNNING.has(word.text)) return false
    const [before, next] = [words[i - 1]?.kind, words[i + 1]]
    const isInBrackets = before === SyntaxKind.OpenBracketToken && next?.kind === SyntaxKind.CloseBracketToken
    if (isText(word)) return RUNS_TEXT.has(word.text) || (isInBrackets && [EVAL, FUNCTION, CONSTRUCTOR].some((names) => names.has(word.text)))
    if (EVAL.has(word.text)) return true
    if (CONSTRUCTOR.has(word.text)) return isMemberName(words, i) && (next?.kind === SyntaxKind.OpenParenToken || next?.kind === SyntaxKind.QuestionDotToken)
    return FUNCTION.has(word.text) && before !== SyntaxKind.InstanceOfKeyword && !ASKED_BEFORE.has(before) && !(isDot(next) && PROTOTYPE.has(words[i + 2]?.text ?? ""))
  })
/** The parts of Node that run a text. */
const RUNS_TEXT: ReadonlySet<string> = new Set(["vm", "node:vm", "repl", "node:repl"])
const EVAL: ReadonlySet<string> = new Set(["eval"])
const FUNCTION: ReadonlySet<string> = new Set(["Function"])
const CONSTRUCTOR: ReadonlySet<string> = new Set(["constructor"])
/** The words that {@link runsText} looks at. */
const RUNNING: ReadonlySet<string> = new Set([...RUNS_TEXT, ...EVAL, ...FUNCTION, ...CONSTRUCTOR])
const PROTOTYPE: ReadonlySet<string> = new Set(["prototype"])
const PROCESS: ReadonlySet<string> = new Set(["process"])
const NOTHING: ReadonlyArray<never> = []

/** The words that {@link loadsIn} looks at; in a comment of HTML the two signs. */
const LOADING: ReadonlySet<string> = new Set([...PROCESS, ...LOADER, ...MAIN_OF_PROCESS, ...BUILT_IN, ...ARGUMENTS, "from", "import", "module"])

/** What goes on with the value of the line before: no new statement begins with it. */
const CONTINUES: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.DotToken, SyntaxKind.QuestionDotToken, SyntaxKind.QuestionToken, SyntaxKind.OpenParenToken, SyntaxKind.OpenBracketToken, SyntaxKind.TemplateHead, SyntaxKind.NoSubstitutionTemplateLiteral,
  SyntaxKind.PlusToken, SyntaxKind.MinusToken, SyntaxKind.AsteriskToken, SyntaxKind.AsteriskAsteriskToken, SyntaxKind.SlashToken, SyntaxKind.PercentToken, SyntaxKind.AmpersandToken, SyntaxKind.BarToken, SyntaxKind.CaretToken,
  SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.EqualsEqualsToken, SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsToken,
  SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.LessThanToken, SyntaxKind.LessThanEqualsToken, SyntaxKind.GreaterThanToken, SyntaxKind.InKeyword, SyntaxKind.InstanceOfKeyword,
])
/** After one of these at the end of a line a value has to come. */
const ASKS_FOR_A_VALUE: ReadonlySet<SyntaxKind> = new Set([
  ...[...CONTINUES].filter((kind) => kind !== SyntaxKind.NoSubstitutionTemplateLiteral), SyntaxKind.ColonToken, SyntaxKind.EqualsGreaterThanToken, SyntaxKind.EqualsToken, SyntaxKind.ExclamationToken, SyntaxKind.TildeToken,
  SyntaxKind.TypeOfKeyword, SyntaxKind.VoidKeyword, SyntaxKind.DeleteKeyword, SyntaxKind.NewKeyword,
])
const OPENS: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.OpenBraceToken, SyntaxKind.OpenParenToken, SyntaxKind.OpenBracketToken, SyntaxKind.TemplateHead, SyntaxKind.TemplateMiddle])
const CLOSES: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.CloseBraceToken, SyntaxKind.CloseParenToken, SyntaxKind.CloseBracketToken, SyntaxKind.TemplateMiddle, SyntaxKind.TemplateTail])

/** Of these, what a value can begin with too. */
const STARTS_A_VALUE: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.OpenParenToken, SyntaxKind.OpenBracketToken, SyntaxKind.TemplateHead, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.PlusToken, SyntaxKind.MinusToken, SyntaxKind.SlashToken, SyntaxKind.LessThanToken,
])
/** An `await` that waits stands before its value, so before one of these it is a name. */
const NO_VALUE: ReadonlySet<SyntaxKind | undefined> = new Set([
  ...[...CONTINUES].filter((kind) => !STARTS_A_VALUE.has(kind)), SyntaxKind.EqualsToken, SyntaxKind.EqualsGreaterThanToken, SyntaxKind.CommaToken, SyntaxKind.SemicolonToken, SyntaxKind.ColonToken,
  SyntaxKind.CloseBraceToken, SyntaxKind.CloseParenToken, SyntaxKind.CloseBracketToken,
])

interface Brackets {
  readonly kindAt: (i: number) => SyntaxKind | undefined
  /** The word after the bracket that opens at `i`. */
  readonly after: (i: number) => number
  /** The first and the last word of the braces that open at `i`. */
  readonly inBraces: (i: number) => readonly [number, number] | undefined
  /** The first and the last word of the body of an arrow function that begins at `from`. None where no value comes: Node cannot read such a file, and a body that ends
   * before it begins would be read again and again. */
  readonly bodyOfArrow: (from: number) => readonly [number, number] | undefined
  /** The bracket that the word at `i` stands in. */
  readonly around: (i: number) => number | undefined
}
function bracketsOf(words: readonly Word[]): Brackets {
  /** For each bracket the word that closes it. */
  const ends = new Map<number, number>()
  const open: number[] = []
  const around: (number | undefined)[] = []
  for (const [i, { kind }] of words.entries()) {
    if (CLOSES.has(kind)) ends.set(open.pop() ?? -1, i)
    around.push(open.at(-1))
    if (OPENS.has(kind)) open.push(i)
  }
  const kindAt = (i: number): SyntaxKind | undefined => words[i]?.kind
  /** The last word of the body of an arrow function that begins at `from` without braces. */
  const endOfValue = (from: number): number => {
    let choices = 0
    for (let i = from; i < words.length; i += 1) {
      const { kind, isFirst } = words[i]!
      if (kind === SyntaxKind.CommaToken || kind === SyntaxKind.SemicolonToken || CLOSES.has(kind)) return i - 1
      if (isFirst && !CONTINUES.has(kind) && !(ASKS_FOR_A_VALUE.has(words[i - 1]!.kind) && !isMemberName(words, i - 1))) return i - 1
      if (kind === SyntaxKind.QuestionToken) choices += 1
      if (kind === SyntaxKind.ColonToken) {
        if (choices === 0) return i - 1
        choices -= 1
      }
      while (OPENS.has(kindAt(i)!)) {
        const end = ends.get(i)
        if (end === undefined) return i
        i = end
      }
    }
    return words.length - 1
  }
  const inBraces: Brackets["inBraces"] = (i) => (kindAt(i) === SyntaxKind.OpenBraceToken ? [i, ends.get(i) ?? i] : undefined)
  return {
    kindAt, inBraces,
    around: (i) => around[i],
    after: (i) => (ends.get(i) ?? words.length) + 1,
    bodyOfArrow: (from) => {
      const end = endOfValue(from)
      return inBraces(from) ?? (end < from ? undefined : [from, end])
    },
  }
}

/** The bodies of the functions of a file that it does not use where it writes them: what stands in one runs later, or never. In doubt something is no such body. */
function bodiesOf(words: readonly Word[]): readonly (readonly [number, number])[] {
  const { kindAt, after, inBraces, bodyOfArrow, around } = bracketsOf(words)
  const openedBy = new Map(words.flatMap(({ kind }, i) => (kind === SyntaxKind.OpenParenToken ? [[after(i) - 1, i] as const] : [])))
  /** By the `{` of its body, where a class begins. */
  const classes = new Map(words.flatMap(({ kind }, i) => {
    if (kind !== SyntaxKind.ClassKeyword) return []
    let open = i + 1
    while (open < words.length && kindAt(open) !== SyntaxKind.OpenBraceToken) open = OPENS.has(kindAt(open)!) ? after(open) : open + 1
    return [[open, i] as const]
  }))
  const headAt = (open: number): ReturnType<typeof headOf> => headOf(words.slice(Math.max(0, open - 3), open))
  /** Is the value with these first and last words called, made with `new` or asked for a member where it stands, alone or as a part of what stands in brackets? */
  const isUsed = (first: number, last: number, isArrow: boolean): boolean => {
    let [from, to] = [first, last]
    for (;;) {
      // An arrow function without brackets around it takes nothing of this.
      if (GOES_ON.has(kindAt(to + 1)) && !(isArrow && from === first)) return true
      if (kindAt(from - 1) === SyntaxKind.NewKeyword) return true
      const open = around(from)
      if (open === undefined || kindAt(open) !== SyntaxKind.OpenParenToken || headAt(open) !== "other" || kindAt(open - 1) === SyntaxKind.CloseParenToken || endsValue(words, open - 1)) return false
      ;[from, to] = [open, after(open) - 1]
    }
  }
  return words.flatMap((word, i): readonly (readonly [number, number])[] => {
    const isArrow = word.kind === SyntaxKind.EqualsGreaterThanToken
    const open = openedBy.get(i)
    // `if (x) {` and `catch (error) {` are no functions, and after `extends (Base) {` and `extends mixin(Base) {` comes the body of a class.
    if (!isArrow && (open === undefined || words[i + 1]?.isFirst !== false || headAt(open) === "statement" || NO_METHOD.has(kindAt(open - 1)) || classes.has(i + 1))) return []
    const body = isArrow ? bodyOfArrow(i + 1) : inBraces(i + 1)
    if (body === undefined) return []
    if (isArrow) return isUsed(i, body[1], true) ? [] : [body]
    if (headAt(open!) === "function") return isUsed(words.findLastIndex(({ kind }, at) => at < open! && kind === SyntaxKind.FunctionKeyword), body[1], false) ? [] : [body]
    // What makes an object of a class runs its constructor.
    const braces = kindAt(open! - 1) === SyntaxKind.ConstructorKeyword ? around(open!) : undefined
    const first = braces === undefined ? undefined : classes.get(braces)
    return first !== undefined && isUsed(first, after(braces!) - 1, false) ? [] : [body]
  })
}
const NO_METHOD: ReadonlySet<SyntaxKind | undefined> = new Set([SyntaxKind.CatchKeyword, SyntaxKind.SwitchKeyword])

/** Where the first `await` stands that runs while an ES module is loaded: in no `async` function, for in any other function it is an error of the syntax. In doubt an
 * `await` runs: then a program is refused that Node would load, and never the other way round. */
export function firstAwait(text: string): number | undefined {
  const words = wordsOf(text)
  const { kindAt, after, inBraces, bodyOfArrow } = bracketsOf(words)
  const isName = (i: number): boolean => (kindAt(i) ?? 0) >= SyntaxKind.Identifier
  /** The name of a member, or one of an import or an export: `await() {`, `await = 1`, `{ x as await }`. */
  const isOnlyName = (i: number): boolean => {
    const [next, open] = [kindAt(i + 1), i + 1]
    if (isMemberName(words, i) || NO_VALUE.has(next)) return true
    if (kindAt(i - 1) === SyntaxKind.ForKeyword) return false
    if (next === SyntaxKind.AsKeyword) return kindAt(i - 1) === SyntaxKind.OpenBraceToken || kindAt(i - 1) === SyntaxKind.CommaToken
    return next === SyntaxKind.OpenParenToken && (kindAt(open + 1) === SyntaxKind.CloseParenToken || (kindAt(after(open)) === SyntaxKind.OpenBraceToken && words[after(open)]!.isFirst === false))
  }
  /** The last word of the `async` function that the word at `i` begins, and its first one that waits only for the function. `async` can also be the name of a value. */
  const bodyOf = (i: number): readonly [number, number] | undefined => {
    const next = i + 1
    // In `class async extends (Base) {` it is the name of the class.
    if (words[next]?.isFirst !== false || isMemberName(words, i) || kindAt(i - 1) === SyntaxKind.ClassKeyword) return undefined
    if (kindAt(next) === SyntaxKind.FunctionKeyword) {
      let open = kindAt(next + 1) === SyntaxKind.AsteriskToken ? next + 2 : next + 1
      if (isName(open)) open += 1
      return kindAt(open) === SyntaxKind.OpenParenToken ? inBraces(after(open)) : undefined
    }
    const arrow = kindAt(next) === SyntaxKind.OpenParenToken ? after(next) : next + 1
    if (kindAt(arrow) === SyntaxKind.EqualsGreaterThanToken) return bodyOfArrow(arrow + 1)
    // A method. `async in (o)` and `async [k](1)` are values too, and a block can stand on the line below them.
    const key = kindAt(next) === SyntaxKind.AsteriskToken ? next + 1 : next
    const open = kindAt(key) === SyntaxKind.OpenBracketToken ? after(key) : key + 1
    return kindAt(open) === SyntaxKind.OpenParenToken && words[after(open)]?.isFirst === false ? inBraces(after(open)) : undefined
  }
  // What stands before the body, as a computed name or a default, is read as anything else is.
  const bodies = new Map(words.flatMap(({ kind }, i): readonly (readonly [number, number])[] => {
    const body = kind === SyntaxKind.AsyncKeyword ? bodyOf(i) : undefined
    return body === undefined ? [] : [body]
  }))
  for (let i = 0; i < words.length; i += 1) {
    i = bodies.get(i) ?? i
    if (kindAt(i) === SyntaxKind.AwaitKeyword && !isOnlyName(i)) return words[i]!.start
  }
  return undefined
}

function loadsIn(words: readonly Word[]): readonly Load[] {
  const isEs = isOfEs(words)
  const shown = words.flatMap((word, i): readonly Load[] => {
    if (!LOADING.has(word.text) && word.kind !== SyntaxKind.LessThanToken && word.kind !== SyntaxKind.MinusMinusToken) return NOTHING
    const [before, next, given] = [words[i - 1], words[i + 1], words[i + 2]]
    const hidden: readonly Load[] = [{ name: undefined, start: word.start }]
    /** The load of a call whose `(` stands at `open`. */
    const called = (open: number): readonly Load[] => {
      const [name, end] = [words[open + 1], words[open + 2]?.kind]
      return [{ name: isText(name) && (end === SyntaxKind.CloseParenToken || end === SyntaxKind.CommaToken) ? name!.text : undefined, start: word.start }]
    }
    const isMember = isMemberName(words, i)
    // A file that is no module of ES can have the comments of HTML, `<!--` and `-->`. The scanner reads on in them, so what comes after is not known.
    if (word.kind === SyntaxKind.LessThanToken && next?.kind === SyntaxKind.ExclamationToken && given?.kind === SyntaxKind.MinusMinusToken && next.isJoined && given.isJoined) return hidden
    if (word.kind === SyntaxKind.MinusMinusToken && word.isFirst && next?.kind === SyntaxKind.GreaterThanToken && next.isJoined) return hidden
    // `process[name]`, and with `?.`
    if (PROCESS.has(word.text)) {
      const at = next?.kind === SyntaxKind.QuestionDotToken ? i + 2 : i + 1
      if (words[at]?.kind === SyntaxKind.OpenBracketToken && !(isText(words[at + 1]) && words[at + 2]?.kind === SyntaxKind.CloseBracketToken)) return hidden
    }
    if (word.kind === SyntaxKind.FromKeyword) return isText(next) && !isMember ? [{ name: next!.text, start: word.start, by: "static" }] : []
    if (word.kind === SyntaxKind.ImportKeyword) {
      if (isMember) return []
      if (isText(next)) return [{ name: next!.text, start: word.start, by: "static" }]
      // `import.meta`, and `import.defer(…)` beside it.
      const later = (open: number): readonly Load[] => called(open).map((load) => ({ ...load, by: "later" }))
      if (isDot(next)) return META.has(given?.text ?? "") ? [] : later(i + 3)
      return next?.kind === SyntaxKind.OpenParenToken ? later(i + 1) : []
    }
    // `module["require"](…)`, and the word alone in a place where it can be a key of `module`.
    if (isText(word)) return LOADER.has(word.text) && before?.kind === SyntaxKind.OpenBracketToken && next?.kind === SyntaxKind.CloseBracketToken ? hidden : []
    if (MAIN_OF_PROCESS.has(word.text)) return isAsked(words, isMember ? i - 2 : i, i + 1) ? [] : hidden
    if (BUILT_IN.has(word.text)) {
      const open = next?.kind === SyntaxKind.QuestionDotToken ? i + 2 : i + 1
      return words[open]?.kind === SyntaxKind.OpenParenToken && called(open)[0]!.name !== undefined ? [] : hidden
    }
    // A CommonJS file is the body of a function, and `require` is its second argument.
    if (ARGUMENTS.has(word.text)) return word.isOfFile && !isMember && !isEs && !isKey(words, i) ? hidden : []
    if (word.kind === SyntaxKind.ModuleKeyword) return !isMember && !isEs && givesModule(words, i) ? hidden : []
    if (word.kind !== SyntaxKind.RequireKeyword || (isMember && words[i - 2]?.kind !== SyntaxKind.ModuleKeyword)) return []
    if (next?.kind === SyntaxKind.OpenParenToken) return called(i + 1)
    // Its `main` asks who was started, and its `resolve` gives a path. Its `cache` has every module.
    if (next?.kind === SyntaxKind.DotToken) return RESOLVE.has(given?.text ?? "") || (MAIN.has(given?.text ?? "") && isAsked(words, i, i + 3)) ? [] : hidden
    return next?.kind === SyntaxKind.EqualsToken || isKey(words, i) || before?.kind === SyntaxKind.TypeOfKeyword ? [] : hidden
  })
  return [...shown, ...loadersMade(words)].toSorted((a, b) => a.start - b.start)
}

/** No code that loads anything. */
export const isNoCode = (path: string): boolean => /\.(?:json|node|wasm|d\.[cm]?ts)$/i.test(path)
const isInPackages = (path: string): boolean => /[\\/]node_modules[\\/]/.test(path)

/** The files that `name` can be in `importer`. Whether the import becomes a `require` is a matter of options, so both are asked; and beside the file that
 * Node loads stands the source that the compiler makes it of. `isKnown`: Node has the module itself, or it is clear that there is no other file.
 * `missing`: where Node looked for a file that is not there. */
export function filesFor(ask: FileOfNode, importer: string, name: string, isOne: (path: string) => boolean): { readonly files: readonly string[]; readonly missing: readonly string[]; readonly isBuiltIn: boolean; readonly isKnown: boolean } {
  const answers = (["import", "require"] as const).flatMap((how) => {
    const { answer, otherwise } = ask(importer, name, how)
    return [answer, ...otherwise.map((other) => other.answer)]
  })
  const found = answers.flatMap((file) => (file.is === "file" ? [file.path] : file.is === "none" && file.wanted !== undefined ? [file.wanted] : []))
  const plain = /^\.{0,2}\//.test(name) ? resolve(dirname(importer), name) : undefined
  const sources = plain === undefined ? [] : [plain, `${plain}.ts`, `${plain}.tsx`, `${plain}/index.ts`, `${plain}/index.tsx`]
  const places = [...new Set([...found, ...sources].flatMap((path) => [path, ...sourcesOf(path)]))]
  const files = places.filter(isOne)
  return {
    files,
    missing: files.length > 0 ? [] : places,
    isBuiltIn: answers.some(({ is }) => is === "builtin"),
    isKnown: answers.every(({ is }) => is !== "unknown"),
  }
}

function placeIn(text: string, at: number): string {
  const before = text.slice(0, at).split("\n")
  return `${before.length}:${before.at(-1)!.length + 1}`
}

/** A path as a message shows it: no message names a place of this machine. */
const pathsIn = (repoRoot: string): ((path: string) => string) => {
  const roots = [repoRoot, realpathSync(repoRoot)].map((root) => (root.endsWith("/") ? root : `${root}/`))
  return (path) => {
    const root = roots.find((each) => path.startsWith(each))
    return root === undefined ? basename(path) : path.slice(root.length)
  }
}

/** What one file outside of the project loads, by its words. */
interface FileLoads {
  /** Other such files. */
  readonly others: readonly string[]
  /** Files of the project, and where the load of each stands. */
  readonly own: readonly { readonly file: SourceFile; readonly start: number }[]
  /** Where the first load stands that does not say what it loads. */
  readonly hidden: number | undefined
  /** It can load what nobody sees: such a load, code that it makes of a text, or a file that is no JavaScript. */
  readonly isOpen: boolean
  readonly text: string
  /** Each load that says what it loads, and each text that something is called with where the file makes a loader itself. */
  readonly shown: readonly Load[]
  readonly isEs: boolean
}

/** What the code behind an import loads of the project. */
export interface LoadsBack {
  /** The files of the project, by their paths in small letters. */
  readonly files: readonly string[]
  /** It can load others, and nobody sees which. */
  readonly isOpen: boolean
}

/** What TypeScript writes for each file of the project, by its path in small letters. Without `rootDir` the folder that the output starts from is the one of the
 * configuration, and before TypeScript 6 the lowest one that holds every file: both are taken. Without `outDir` it stands beside the source. */
function outputsOf({ options }: LoadedProject, code: readonly SourceFile[]): ReadonlyMap<string, SourceFile> {
  const { outDir, rootDir, noEmit, configFilePath } = options as { readonly outDir?: string; readonly rootDir?: string; readonly noEmit?: boolean; readonly configFilePath?: string }
  const written = (path: string): string => path.replace(/\.([cm]?)[jt]sx?$/i, ".$1js").toLowerCase()
  if (outDir === undefined) return new Map(noEmit === true ? [] : code.map((file) => [written(file.fileName), file] as const))
  if (configFilePath === undefined) return new Map()
  const config = dirname(configFilePath)
  const folders = code.map(({ fileName }) => dirname(fileName).split("/"))
  const shared = (folders[0] ?? []).filter((_, i, first) => folders.every((folder) => folder.slice(0, i + 1).join("/") === first.slice(0, i + 1).join("/"))).join("/")
  const roots = rootDir === undefined ? [config, shared] : [resolve(config, rootDir)]
  return new Map(roots.flatMap((root) => code.filter(({ fileName }) => fileName.startsWith(`${root}/`)).map((file) => [written(resolve(config, outDir, file.fileName.slice(root.length + 1))), file] as const)))
}

/** A package, by its folder. */
interface PackageOf {
  readonly folder: string
  readonly name: string | undefined
}
function nameIn(manifest: string): string | undefined {
  try {
    const { name } = JSON.parse(readFileSync(manifest, "utf8")) as { readonly name?: unknown }
    return typeof name === "string" ? name : undefined
  } catch {
    return undefined
  }
}

/** The files that run with the project and that nobody read as a program: its own JavaScript behind a declaration, and packages (T-P6-673, T-P6-847). Each is read
 * once, as words. */
class Outside {
  /** The files of the project whose code is read, by their paths in small letters. */
  readonly own: ReadonlyMap<string, SourceFile>
  private readonly byRealPath: ReadonlyMap<string, SourceFile>
  /** The file of the project that TypeScript makes each output of, built or not. */
  private readonly byOutput: ReadonlyMap<string, SourceFile>
  /** The packages that the files of the project belong to, by their folders and by their names. */
  private readonly ownPackages: ReadonlySet<string>
  private readonly ownNames: ReadonlySet<string>
  private readonly declarations: ReadonlyMap<string, SourceFile>
  private readonly disk = new Disk()
  private readonly ask = filesOfNode(this.disk)
  private readonly packages = new Map<string, PackageOf>()
  /** As `NodeNext`: by the ending and by `package.json`. */
  private readonly kindOf = fileKinds(199)
  private readonly read = new Map<string, FileLoads>()
  private readonly back = new Map<string, LoadsBack>()
  private readonly asked = new Map<string, RequiredOutside>()
  private readonly project: LoadedProject

  constructor(project: LoadedProject) {
    const code = projectCode(project.sourceFiles)
    this.project = project
    this.own = new Map(code.map((file) => [file.fileName.toLowerCase(), file] as const))
    this.byRealPath = new Map(code.map((file) => [this.disk.real(file.fileName).toLowerCase(), file] as const))
    this.byOutput = outputsOf(project, code)
    const packages = code.map(({ fileName }) => this.packageOf(dirname(this.disk.real(fileName))))
    this.ownPackages = new Set(packages.map(({ folder }) => folder))
    this.ownNames = new Set(packages.flatMap(({ name }) => (name === undefined ? [] : [name])))
    this.declarations = new Map(project.sourceFiles.filter((file) => file.isDeclarationFile).map((file) => [file.fileName.toLowerCase(), file] as const))
  }

  /** The files that an import of `name` in the project can load. An option can give the text a file that Node does not find (`paths`): then it is the one beside the
   * declarations. A file of `declare module` is beside nothing. */
  behind(importer: string, name: string): { readonly files: readonly string[]; readonly isKnown: boolean } {
    const target = this.project.importsOf(importer).find(({ text, target }) => text === name && target !== undefined)?.target
    const declaration = target === undefined ? undefined : this.declarations.get(target.toLowerCase())
    const beside = declaration !== undefined && isModule(declaration) ? [declaration.fileName.replace(/\.d\.([cm]?)ts$/i, ".$1js")].filter((path) => this.disk.isFile(path)) : []
    const { files, isBuiltIn, isKnown } = this.filesFor(importer, name)
    const all = [...new Set([...files, ...beside])]
    return { files: all, isKnown: isBuiltIn || (isKnown && all.length > 0) }
  }

  fileAt(path: string): SourceFile | undefined {
    return this.byOutput.get(path.toLowerCase()) ?? (this.disk.isFile(path) ? this.byRealPath.get(this.disk.real(path).toLowerCase()) : undefined)
  }

  private filesFor(importer: string, name: string): ReturnType<typeof filesFor> {
    return filesFor(this.ask, importer, name, (path) => this.byOutput.has(path.toLowerCase()) || this.disk.isFile(path))
  }

  /** Whether a load by this name ends at the package of the project itself, at a file that TypeScript makes of none of its sources: a bundle, or what another tool
   * wrote. It can hold the constants of the project, and nobody sees what it runs. JavaScript that the project has beside its sources is loaded by a path, from a file
   * of the project. */
  private isOwnBuild(from: string | undefined, name: string, files: readonly string[], missing: readonly string[]): boolean {
    const isNamed = !/^\.{0,2}\//.test(name)
    if (!isNamed && (from === undefined || this.isOwn(from))) return false
    if (files.length === 0 && isNamed && [...this.ownNames].some((own) => name === own || name.startsWith(`${own}/`))) return true
    return [...files, ...missing].some((path) => this.fileAt(path) === undefined && !isNoCode(path) && this.isOwn(path))
  }

  /** What code asks for by `require` behind an import of `name`, where that is an ES module: whatever such a module imports is asked for so too. `isRequired`: the import
   * itself is part of such a request. An `import()` does not count, nor does a `require` in a function: that loading may fail is no reason to say that it does. */
  required(importer: string, name: string, how: "require" | "import", isRequired: boolean, shown: (path: string) => string): RequiredOutside {
    // Only what Node takes without options: another file may fail, but this one is not known to.
    const { answer } = this.ask(importer, name, how)
    if (answer.is !== "file" || this.fileAt(answer.path) !== undefined) return { files: [], isDeep: false }
    const first = answer.path
    const key = `${isRequired} ${first}`
    const known = this.asked.get(key)
    if (known !== undefined) return known
    const files = new Map<string, { readonly path: string; readonly isOfEs: boolean }>()
    const isFirstEs = isRequired && this.isEsModule(first)
    const open = new Map([[key, { path: first, isRequired }]])
    let waitsAt: string | undefined
    /** Who loads whom, and where one of them asks by `require` for an ES module. */
    const loads = new Map<string, string[]>()
    const requires: { readonly from: string; readonly to: string; readonly start: number }[] = []
    // A map grows while it is walked.
    for (const { path, isRequired: isAsked } of open.values()) {
      if (isNoCode(path)) continue
      const isEs = this.isEsModule(path)
      const { text, shown: asked } = this.loads(path)
      const at = isEs && isAsked ? saidIn(path, text).waitsAt() : undefined
      if (at !== undefined) {
        waitsAt = `${shown(path)}:${placeIn(text, at)}`
        break
      }
      loads.set(path, loads.get(path) ?? [])
      for (const { name: next, by, start, isInFunction } of asked) {
        const isImport = by === "static"
        // The words of an import in a CommonJS file are none.
        if (by === "later" || isInFunction || (isImport && !isEs)) continue
        const found = this.ask(path, next!, isImport ? "import" : "require").answer
        if (found.is !== "file") continue
        const file = this.fileAt(found.path)
        const isNextAsked = isAsked || !isImport
        if (file === undefined) {
          open.set(`${isNextAsked} ${found.path}`, { path: found.path, isRequired: isNextAsked })
          loads.get(path)!.push(found.path)
          if (!isImport && this.isEsModule(found.path)) requires.push({ from: path, to: found.path, start })
        } else if (isNextAsked) files.set(`${isImport} ${found.path}`, { path: file.fileName.toLowerCase(), isOfEs: isImport })
      }
    }
    const group = new Map(waitsAt !== undefined || requires.length === 0 ? [] : stronglyConnected(loads.keys(), (path) => loads.get(path) ?? []).flatMap((members, i) => members.map((path) => [path, i] as const)))
    const cycle = requires.find(({ from, to }) => group.has(from) && group.get(from) === group.get(to))
    const found = { files: [...files.values()], isDeep: !isFirstEs, ...(waitsAt === undefined ? {} : { waitsAt }), ...(cycle === undefined ? {} : { cycleAt: `${shown(cycle.from)}:${placeIn(this.loads(cycle.from).text, cycle.start)}` }) }
    this.asked.set(key, found)
    return found
  }

  /** By its ending, by the `type` of its package, or by a statement that only an ES module can have. */
  private isEsModule(path: string): boolean {
    if (isNoCode(path)) return false
    return this.kindOf({ fileName: path } as SourceFile) === "es" || this.loads(path).isEs
  }

  private isOwn(path: string): boolean {
    return this.ownPackages.has(this.packageOf(dirname(path)).folder)
  }

  /** The package that the files of a folder belong to: below `node_modules` the one there, else the nearest with a `package.json` that has a name; one without a name only
   * says which kind of module a file is. Its folder is `""` where there is none. */
  private packageOf(folder: string): PackageOf {
    const known = this.packages.get(folder)
    if (known !== undefined) return known
    const manifest = resolve(folder, "package.json")
    const name = this.disk.isFile(manifest) ? nameIn(manifest) : undefined
    const isPackage = name !== undefined || /[\\/]node_modules[\\/](?:@[^\\/]+[\\/])?[^@\\/][^\\/]*$/.test(folder)
    const found = isPackage ? { folder, name } : dirname(folder) === folder ? { folder: "", name: undefined } : this.packageOf(dirname(folder))
    this.packages.set(folder, found)
    return found
  }

  loads(path: string): FileLoads {
    const known = this.read.get(path)
    if (known !== undefined) return known
    const text = readFileSync(path, "utf8")
    const said = saidIn(path, text)
    const others: string[] = []
    const own: { readonly file: SourceFile; readonly start: number }[] = []
    let hidden: number | undefined
    let isOpen = said.runsText
    for (const { name, start } of said.loads) {
      if (name === undefined) {
        hidden ??= start
        continue
      }
      const { files, missing, isKnown, isBuiltIn } = this.filesFor(path, name)
      if (!isBuiltIn && (!isKnown || this.isOwnBuild(path, name, files, missing))) isOpen = true
      for (const each of files) {
        const file = this.fileAt(each)
        if (file !== undefined) own.push({ file, start })
        else if (isNoCode(each)) isOpen ||= /\.(?:node|wasm)$/i.test(each)
        else others.push(each)
      }
    }
    // A loader that the file makes itself has any name: each text that something is called with can be one that it gets.
    if (hidden !== undefined) {
      for (const { name, start } of said.given) {
        for (const each of this.filesFor(path, name).files) {
          const file = this.fileAt(each)
          if (file !== undefined) own.push({ file, start })
          else if (!isNoCode(each)) others.push(each)
        }
      }
    }
    const found = { others, own, hidden, isOpen: isOpen || hidden !== undefined, text, shown: [...said.loads.filter(({ name }) => name !== undefined), ...(hidden === undefined ? [] : said.given)], isEs: said.isEs }
    this.read.set(path, found)
    return found
  }

  /** What the code behind an import loads of the project, from file to file and from package to package. */
  loadsBack(importer: string, name: string): LoadsBack {
    const { files, isKnown } = this.behind(importer, name)
    const isBuild = this.isOwnBuild(undefined, name, files, [])
    const key = `${isKnown && !isBuild} ${files.join("\n")}`
    const known = this.back.get(key)
    if (known !== undefined) return known
    const own = new Set<string>()
    let isOpen = !isKnown || isBuild
    const open = new Set(files)
    // A set grows while it is walked.
    for (const path of open) {
      const file = this.fileAt(path)
      if (file !== undefined) own.add(file.fileName.toLowerCase())
      else if (isNoCode(path)) isOpen ||= /\.(?:node|wasm)$/i.test(path)
      else {
        const loads = this.loads(path)
        for (const { file: each } of loads.own) own.add(each.fileName.toLowerCase())
        for (const other of loads.others) open.add(other)
        isOpen ||= loads.isOpen
      }
    }
    const found = { files: [...own], isOpen }
    this.back.set(key, found)
    return found
  }
}

const READ = new WeakMap<LoadedProject, Outside>()
function outsideOf(project: LoadedProject): Outside {
  const known = READ.get(project)
  if (known !== undefined) return known
  const made = new Outside(project)
  READ.set(project, made)
  return made
}

/** What the code behind an import of `name` in the file `importer` loads of the project (T-P6-847). */
export const loadsBackOf = (project: LoadedProject) => (importer: string, name: string): LoadsBack => outsideOf(project).loadsBack(importer, name)

/** For the rule on what a `require` of an ES module gives (T-P6-862). */
export const requiredOf = (project: LoadedProject, repoRoot: string): AskOutside => {
  const shown = pathsIn(repoRoot)
  return (importer, name, how, isRequired) => outsideOf(project).required(importer, name, how, isRequired, shown)
}

/** Whether some import leads to code that can load what nobody sees: then the order in which the files run rests on that it does not. */
export const canLoadUnseen = (project: LoadedProject): boolean => {
  const outside = outsideOf(project)
  return [...outside.own.values()].some(({ fileName }) =>
    project.importsOf(fileName).some(({ text, target, written }) => written !== "type" && !(target !== undefined && outside.own.has(target.toLowerCase())) && outside.loadsBack(fileName, text).isOpen))
}

/** What the code behind each import of the project that is not read loads of the project: the first load of each import. */
function loaders(project: LoadedProject, repoRoot: string): readonly Loader[] {
  const shown = pathsIn(repoRoot)
  const outside = outsideOf(project)
  const { own } = outside
  const runs = (file: SourceFile) => project.importsOf(file.fileName).filter(({ written }) => written !== "type")

  /** `file` and what it loads of the project, and so on: it can hand out what it got. */
  const withImports = (file: SourceFile): ReadonlySet<string> => {
    const all = new Set([file.fileName.toLowerCase()])
    for (const path of all) for (const { target } of runs(own.get(path)!)) if (target !== undefined && own.has(target.toLowerCase())) all.add(target.toLowerCase())
    return all
  }

  /** The first load of a file of the project, from these files on. A name that is computed can be any file, so it comes after one that is shown; in a package it
   * counts for nothing. */
  const search = (first: readonly string[]): Omit<Loader, "name" | "at" | "statement"> | undefined => {
    const open = new Set(first)
    const reached = new Set<string>()
    let visible: { readonly line: string; readonly loads: string } | undefined
    let hidden: string | undefined
    for (const path of open) {
      if (isNoCode(path)) continue
      const { text, own: files, others, hidden: at } = outside.loads(path)
      const lineOf = (start: number): string => `${shown(path)}:${placeIn(text, start)}`
      if (at !== undefined && !isInPackages(path)) hidden ??= lineOf(at)
      for (const { file, start } of files) {
        visible ??= { line: lineOf(start), loads: shown(file.fileName) }
        for (const one of withImports(file)) reached.add(one)
      }
      for (const other of others) open.add(other)
    }
    if (hidden !== undefined) return { line: hidden, loads: undefined, reaches: new Set(own.keys()) }
    return visible === undefined ? undefined : { ...visible, reaches: reached }
  }

  return [...own.values()].flatMap((file) =>
    runs(file).flatMap(({ text: name, pos, target }): readonly Loader[] => {
      if (target !== undefined && own.has(target.toLowerCase())) return []
      const found = search(outside.behind(file.fileName, name).files)
      return found === undefined ? [] : [{ name, at: `${shown(file.fileName)}:${placeIn(file.text, pos)}`, statement: file.statements.find(({ end }) => end > pos)!, ...found }]
    }),
  )
}

/** The refusals of the state that such a file gets at. `stateful`: the declarations that hold module state, as `module-init.ts` finds them for code
 * at this statement that reaches everything; whoever reads one of them is refused with it. */
export function refusedForLoaders(program: TsirProgram, project: LoadedProject, repoRoot: string, stateful: (at: Node) => readonly LateRefusal[]): readonly LateRefusal[] {
  const found = loaders(project, repoRoot)
  const [first] = found
  if (first === undefined) return []
  const present = new Set(program.modules.flatMap((module) => [...module.functions, ...module.constants]).map(({ id }) => id as string))
  const shown = pathsIn(repoRoot)
  const files = new Map(projectCode(project.sourceFiles).map((file) => [shown(file.fileName), file.fileName.toLowerCase()] as const))
  return stateful(first.statement).flatMap(({ decl, code, span }): readonly LateRefusal[] => {
    const loader = code === "TSL-E244" && present.has(decl) ? found.find(({ reaches }) => reaches.has(files.get(idModule(decl) ?? "") ?? "")) : undefined
    if (loader === undefined) return []
    const { name, at, line, loads } = loader
    const what = loads === undefined ? "loads a file under a name that is computed, which can be any file of the project" : `loads ${loads}`
    return [{ decl, code: "TSL-E244", message: `${idName(decl)} holds module state that the code of \`${name}\` (${at}) can write, and the model does not run that code: it ${what} (${line})`, ...(span === undefined ? {} : { span }) }]
  })
}
