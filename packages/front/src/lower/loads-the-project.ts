import { readFileSync, realpathSync, statSync } from "node:fs"
import { basename, dirname, resolve } from "node:path"
import type { TsirProgram } from "@ts-lean/tsir"
import { idModule, idName, pushAll } from "@ts-lean/tsir"
import type { LateRefusal } from "../diagnostics.ts"
import { sourcesOf } from "../imported-files.ts"
import { filesOfNode, type FileOfNode } from "../node-file.ts"
import { declarationPackage } from "../origin.ts"
import type { LoadedProject } from "../project.ts"
import { SyntaxKind, createScanner, type Node, type SourceFile } from "../tsapi.ts"
import { projectCode } from "./project-code.ts"
import { isModule } from "./syntax-shape.ts"

/** A JavaScript file behind a declaration that the project wrote, which loads a file of the project (T-P6-673, EL-COMP-005 §2.1).
 *
 * The assumption `a:unread-code` names such code, and a claim rests on it. Where that code visibly loads the file that holds the state, there is no doubt
 * to state: it has the object in its hands, and no type stops a write. So the state of each file that it gets at is refused. What it does not visibly get at
 * keeps the assumption: a file is read as words here, and a text that `eval` runs does not show.
 *
 * A package is not looked into: its author knows nothing of the project. */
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

/** `isOutside`: it stands in no braces. */
type Word = { readonly kind: SyntaxKind; readonly text: string; readonly start: number; readonly isOutside: boolean }
/** What a file loads: a name, or `undefined` for one that is computed. */
interface Load {
  readonly name: string | undefined
  readonly start: number
}

const isText = (word: Word | undefined): boolean => word?.kind === SyntaxKind.StringLiteral || word?.kind === SyntaxKind.NoSubstitutionTemplateLiteral
const ENDS_A_VALUE: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.NumericLiteral, SyntaxKind.BigIntLiteral, SyntaxKind.StringLiteral, SyntaxKind.NoSubstitutionTemplateLiteral, SyntaxKind.TemplateTail, SyntaxKind.RegularExpressionLiteral,
  SyntaxKind.CloseBracketToken, SyntaxKind.ThisKeyword, SyntaxKind.SuperKeyword, SyntaxKind.TrueKeyword, SyntaxKind.FalseKeyword, SyntaxKind.NullKeyword,
  SyntaxKind.PlusPlusToken, SyntaxKind.MinusMinusToken,
])
/** After a word of these in `(…)` stands a statement. */
const HEADS: ReadonlySet<string> = new Set(["if", "while", "for", "with"])
/** A `{` after one of these begins a block or the body of something. */
const BEFORE_A_BLOCK: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.SemicolonToken, SyntaxKind.CloseParenToken, SyntaxKind.CloseBraceToken, SyntaxKind.EqualsGreaterThanToken, SyntaxKind.ElseKeyword, SyntaxKind.DoKeyword, SyntaxKind.TryKeyword,
  SyntaxKind.FinallyKeyword, SyntaxKind.CatchKeyword, SyntaxKind.StaticKeyword, SyntaxKind.Identifier,
])
const isMemberName = (words: readonly Word[], at: number): boolean => words[at - 1]?.kind === SyntaxKind.DotToken || words[at - 1]?.kind === SyntaxKind.QuestionDotToken

/** The words of a file. A `/` after a value divides, and elsewhere it begins a regular expression, in which a quote begins no text. So each bracket is kept with what
 * it is: after `if (x)` and after a block comes a statement, and after `(x)` and an object a `/` divides. */
function wordsOf(text: string): readonly Word[] {
  const scanner = createScanner(true, undefined, text.replace(/^#!.*/, (line) => " ".repeat(line.length)))
  const words: Word[] = []
  const open: ("template" | "block" | "value")[] = []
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
    if (isMemberName(words, words.length - 1) || word.kind === SyntaxKind.Identifier || ENDS_A_VALUE.has(word.kind)) return true
    if (word.kind === SyntaxKind.AwaitKeyword || word.kind === SyntaxKind.YieldKeyword) return false
    // `for (const x of /a/…)`, and a name `of`. The other words after `with` in the list of TypeScript (`type`, `from`) are names in JavaScript.
    if (word.kind === SyntaxKind.OfKeyword) return !(words.at(-2)?.kind === SyntaxKind.Identifier || words.at(-2)?.kind === SyntaxKind.CloseBracketToken || words.at(-2)?.kind === SyntaxKind.CloseBraceToken)
    return word.kind > SyntaxKind.WithKeyword
  }
  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
    if ((kind === SyntaxKind.SlashToken || kind === SyntaxKind.SlashEqualsToken) && !divides()) kind = scanner.reScanSlashToken()
    if (kind === SyntaxKind.OpenBraceToken || kind === SyntaxKind.OpenParenToken) open.push(opened(kind))
    if (kind === SyntaxKind.TemplateHead) open.push("template")
    if (kind === SyntaxKind.CloseBraceToken && open.at(-1) === "template") kind = scanner.reScanTemplateToken(false)
    if (kind === SyntaxKind.OpenBraceToken) braces += 1
    if (kind === SyntaxKind.CloseBraceToken) braces -= 1
    if (kind === SyntaxKind.CloseBraceToken || kind === SyntaxKind.CloseParenToken || kind === SyntaxKind.TemplateTail) ends = open.pop() === "block"
    // At a sign the scanner still has the text of the word before it.
    const isSign = kind >= SyntaxKind.OpenBraceToken && kind < SyntaxKind.Identifier
    words.push({ kind, text: isSign ? "" : scanner.getTokenValue(), start: scanner.getTokenStart(), isOutside: braces === 0 })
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
  const isKey = next === SyntaxKind.ColonToken && (before === SyntaxKind.OpenBraceToken || before === SyntaxKind.CommaToken)
  return !isKey && next !== SyntaxKind.EqualsToken && !isAsked(words, i, i + 1)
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

/** The uses of Node's `module` that can load. It makes loaders, and a file gives them, it and its members any name. One use is followed: a loader that is made
 * under the name `require`, which it has in a CommonJS file. Of every other nobody sees what it loads. */
function loadersMade(words: readonly Word[]): readonly Load[] {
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

/** What the words of a file load: `from "x"`, `import "x"`, a dynamic `import`, and `require`, in every use of it that does not say what it loads too. */
export function loadsOf(text: string): readonly Load[] {
  const words = wordsOf(text)
  const shown = words.flatMap((word, i): readonly Load[] => {
    const [before, next, given] = [words[i - 1], words[i + 1], words[i + 2]]
    const hidden: readonly Load[] = [{ name: undefined, start: word.start }]
    /** The load of a call whose `(` stands at `open`. */
    const called = (open: number): readonly Load[] => {
      const [name, end] = [words[open + 1], words[open + 2]?.kind]
      return [{ name: isText(name) && (end === SyntaxKind.CloseParenToken || end === SyntaxKind.CommaToken) ? name!.text : undefined, start: word.start }]
    }
    const isMember = isMemberName(words, i)
    if (word.kind === SyntaxKind.FromKeyword) return isText(next) && !isMember ? [{ name: next!.text, start: word.start }] : []
    if (word.kind === SyntaxKind.ImportKeyword) {
      if (isMember) return []
      if (isText(next)) return [{ name: next!.text, start: word.start }]
      // `import.meta`, and `import.defer(…)` beside it.
      if (isDot(next)) return META.has(given?.text ?? "") ? [] : called(i + 3)
      return next?.kind === SyntaxKind.OpenParenToken ? called(i + 1) : []
    }
    // `module["require"](…)`, and the word alone in a place where it can be a key of `module`.
    if (isText(word)) return LOADER.has(word.text) && before?.kind === SyntaxKind.OpenBracketToken && next?.kind === SyntaxKind.CloseBracketToken ? hidden : []
    if (MAIN_OF_PROCESS.has(word.text)) return isAsked(words, isMember ? i - 2 : i, i + 1) ? [] : hidden
    if (BUILT_IN.has(word.text)) return next?.kind === SyntaxKind.OpenParenToken && called(i + 1)[0]!.name !== undefined ? [] : hidden
    // A CommonJS file is the body of a function, and `require` is its second argument.
    if (ARGUMENTS.has(word.text)) return word.isOutside && !isMember ? hidden : []
    if (word.kind === SyntaxKind.ModuleKeyword) return !isMember && givesModule(words, i) ? hidden : []
    if (word.kind !== SyntaxKind.RequireKeyword || (isMember && words[i - 2]?.kind !== SyntaxKind.ModuleKeyword)) return []
    if (next?.kind === SyntaxKind.OpenParenToken) return called(i + 1)
    // Its `main` asks who was started, and its `resolve` gives a path. Its `cache` has every module.
    if (next?.kind === SyntaxKind.DotToken) return RESOLVE.has(given?.text ?? "") || (MAIN.has(given?.text ?? "") && isAsked(words, i, i + 3)) ? [] : hidden
    return next?.kind === SyntaxKind.EqualsToken || next?.kind === SyntaxKind.ColonToken || before?.kind === SyntaxKind.TypeOfKeyword ? [] : hidden
  })
  return [...shown, ...loadersMade(words)].toSorted((a, b) => a.start - b.start)
}

const isFile = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isFile() === true
/** No code that loads anything. */
export const isNoCode = (path: string): boolean => /\.(?:json|node|wasm|d\.[cm]?ts)$/i.test(path)
const isInPackages = (path: string): boolean => /[\\/]node_modules[\\/]/.test(path)

/** The files that `name` can be in `importer`. Whether the import becomes a `require` is a matter of options, so both are asked; and beside the file that
 * Node loads stands the source that the compiler makes it of. */
export function filesFor(ask: FileOfNode, importer: string, name: string): readonly string[] {
  const found = (["import", "require"] as const).flatMap((how) => {
    const { answer, otherwise } = ask(importer, name, how)
    return [answer, ...otherwise.map((other) => other.answer)].flatMap((file) => (file.is === "file" ? [file.path] : file.is === "none" && file.wanted !== undefined ? [file.wanted] : []))
  })
  const plain = /^\.{0,2}\//.test(name) ? resolve(dirname(importer), name) : undefined
  const sources = plain === undefined ? [] : [plain, `${plain}.ts`, `${plain}.tsx`, `${plain}/index.ts`, `${plain}/index.tsx`]
  return [...new Set([...found, ...sources].flatMap((path) => [path, ...sourcesOf(path)]))].filter(isFile)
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

/** What the JavaScript behind each declaration of the project loads of the project: the first load of each import. */
function loaders(project: LoadedProject, repoRoot: string): readonly Loader[] {
  const shown = pathsIn(repoRoot)
  const code = projectCode(project.sourceFiles)
  const own = new Map(code.map((file) => [file.fileName.toLowerCase(), file] as const))
  const byRealPath = new Map(code.map((file) => [realpathSync(file.fileName).toLowerCase(), file] as const))
  const declarations = new Map(project.sourceFiles.filter((file) => file.isDeclarationFile).map((file) => [file.fileName.toLowerCase(), file] as const))
  const ask = filesOfNode()
  const runs = (file: SourceFile) => project.importsOf(file.fileName).filter(({ written }) => written !== "type")

  /** `file` and what it loads of the project, and so on: it can hand out what it got. */
  const withImports = (file: SourceFile): ReadonlySet<string> => {
    const all = new Set([file.fileName.toLowerCase()])
    for (const path of all) for (const { target } of runs(own.get(path)!)) if (target !== undefined && own.has(target.toLowerCase())) all.add(target.toLowerCase())
    return all
  }

  /** The first load of a file of the project, from these files on. A name that is computed can be any file, so it comes after one that is shown. */
  const search = (first: readonly string[]): Omit<Loader, "name" | "at" | "statement"> | undefined => {
    const open = [...first]
    const seen = new Set<string>()
    const reached = new Set<string>()
    let visible: { readonly line: string; readonly loads: string } | undefined
    let hidden: string | undefined
    for (let path = open.shift(); path !== undefined; path = open.shift()) {
      if (seen.has(path) || isInPackages(path) || isNoCode(path)) continue
      seen.add(path)
      const text = readFileSync(path, "utf8")
      for (const { name, start } of loadsOf(text)) {
        const line = `${shown(path)}:${placeIn(text, start)}`
        if (name === undefined) {
          hidden ??= line
          continue
        }
        const files = filesFor(ask, path, name)
        for (const each of files) {
          const file = byRealPath.get(realpathSync(each).toLowerCase())
          if (file === undefined) continue
          visible ??= { line, loads: shown(file.fileName) }
          for (const one of withImports(file)) reached.add(one)
        }
        pushAll(open, files.filter((each) => !byRealPath.has(realpathSync(each).toLowerCase())))
      }
    }
    if (hidden !== undefined) return { line: hidden, loads: undefined, reaches: new Set(own.keys()) }
    return visible === undefined ? undefined : { ...visible, reaches: reached }
  }

  return code.flatMap((file) =>
    runs(file).flatMap(({ text: name, pos, target }): readonly Loader[] => {
      if (target !== undefined && (own.has(target.toLowerCase()) || declarationPackage(project.adapter, target) !== undefined)) return []
      // An option can give the text a file that Node does not find (`paths`): then it is the one beside the declarations. A file of `declare module` is beside nothing.
      const declaration = target === undefined ? undefined : declarations.get(target.toLowerCase())
      const beside = declaration !== undefined && isModule(declaration) ? [declaration.fileName.replace(/\.d\.([cm]?)ts$/i, ".$1js")].filter(isFile) : []
      const found = search([...new Set([...filesFor(ask, file.fileName, name), ...beside])])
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
