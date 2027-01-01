import { pushAll } from "@ts-lean/tsir"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { existsSync, lstatSync, realpathSync, statSync } from "node:fs"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { basename, dirname, join, relative, resolve } from "node:path"
import type { Diagnostic, SourceSpan } from "@ts-lean/tsir"

import { withoutSuppressions } from "./comments.ts"
import { optionProblems } from "./compiler-options.ts"
import { declaredTwice, type DeclaredTwice } from "./declared-twice.ts"
import { filesNote, importFindings, nameOfTarget, type ImportFinding } from "./imported-files.ts"
import { MAX_SYNTAX_DEPTH, firstTooDeep } from "./nesting.ts"
import { fileKinds, formatWritten, unloadedFiles } from "./lower/file-kind.ts"
import { hasModifier } from "./lower/syntax-shape.ts"
import { unreadByNode, type Unread } from "./node-reads.ts"
import { isErased, isRunAsWritten, unreadSyntax } from "./node-syntax.ts"
import { scriptFiles, sharedNames, type ScriptFiles, type SharedName } from "./script-files.ts"
import {
  compareWithOwn,
  configWithoutReferences,
  mayHaveReferences,
  reconciledDiagnostics,
  referencedProjects,
  type NotBuilt,
  type ReferenceProblem,
} from "./project-references.ts"
import { relativeToRoot } from "./span.ts"
import { unlinkedNames, type UnlinkedName } from "./unlinked-names.ts"
import {
  DiagnosticCategory,
  SyntaxKind,
  getLeadingCommentRanges,
  withApi,
  type CheckerAdapter,
  type ImportTarget,
  type CompilerOptions,
  type Node,
  type ParsedConfig,
  type Program,
  type SourceFile,
  type TypeScriptDiagnostic,
  isEsLibraryPath,
} from "./tsapi.ts"

export interface ProjectInput {
  readonly tsconfig: string
  readonly repoRoot: string
}

export interface ProjectError extends Diagnostic {
  readonly code: "TSL-E001" | "TSL-E002" | "TSL-E003" | "TSL-E005" | "TSL-E006" | "TSL-E007" | "TSL-E008" | "TSL-E009" | "TSL-E010" | "TSL-E011" | "TSL-E012" | "TSL-E013" | "TSL-E014" | "TSL-E015" | "TSL-E016"
  readonly typescriptCode?: number
}

/**
 * A loader refusal that stops `withProject` before there is a project to hand to the callback: the tsconfig is
 * outside the repository root (TSL-E005), TypeScript did not open it (TSL-E003), or a source nests deeper than the
 * front reads (TSL-E006). It is a located refusal, never
 * an internal error: `extractProgram` turns it into a program with no modules and the diagnostic; a caller of
 * `withProject` catches it by class.
 */
export class ProjectRefusal extends Error {
  readonly refusal: ProjectError

  constructor(refusal: ProjectError) {
    super(`${refusal.code}: ${refusal.message}`)
    this.name = "ProjectRefusal"
    this.refusal = refusal
  }
}

export interface ProjectAdvisory {
  readonly typescriptCode: number
  readonly message: string
  readonly span: SourceSpan
}

export interface ProjectTimings {
  readonly programOpenMs: number
  readonly diagnosticsMs: number
}

/** API-backed fields are live only during the synchronous `withProject` callback. */
export interface LoadedProject {
  readonly program: Program
  /** The checker adapter (ADR-EL-003): valid for the `withProject` callback. */
  readonly adapter: CheckerAdapter
  readonly sourceFiles: ReadonlyArray<SourceFile>
  readonly errors: ReadonlyArray<ProjectError>
  readonly advisory: ReadonlyArray<ProjectAdvisory>
  /** What is assumed of the imports for which Node alone does not load the checker's file (`imported-files.ts`). */
  readonly filesNote: string | undefined
  /** The files without import and export of which it matters that each is a module of its own (`script-files.ts`). */
  readonly scripts: ScriptFiles
  /** What TypeScript reports where a comment silences it. Empty where something is reported in spite of the comments: that refuses the project. */
  readonly silenced: ReadonlyArray<SilencedError>
  /** The imports of a file of the project, with the files that the checker found. */
  readonly importsOf: (fileName: string) => ReadonlyArray<ImportTarget>
  readonly options: CompilerOptions
  readonly timings: ProjectTimings
}

/** An error of TypeScript that `@ts-ignore` or `@ts-expect-error` silences, at its place in the file. */
export interface SilencedError {
  readonly file: SourceFile
  readonly code: number
  readonly pos: number
  readonly end: number
  readonly message: string
}

export interface PartitionedDiagnostics {
  readonly errors: ReadonlyArray<TypeScriptDiagnostic>
  readonly advisory: ReadonlyArray<TypeScriptDiagnostic>
}

/** Separate blocking checker errors from warnings and plugin suggestions (EV-20). */
export function partitionDiagnostics(
  diagnostics: ReadonlyArray<TypeScriptDiagnostic>,
): PartitionedDiagnostics {
  const errors: Array<TypeScriptDiagnostic> = []
  const advisory: Array<TypeScriptDiagnostic> = []
  for (const diagnostic of diagnostics) {
    if (diagnostic.category === DiagnosticCategory.Error) errors.push(diagnostic)
    else advisory.push(diagnostic)
  }
  return { errors, advisory }
}

function slash(path: string): string {
  return path.replaceAll("\\", "/")
}

/** A path as a loader message names it: relative to the root's parent, so the root's own name is visible and no
 * machine-specific prefix is printed. */
function fromRootParent(path: string, repoRoot: string): string {
  return slash(relative(dirname(repoRoot), path))
}

/** Where a diagnostic about `path` is located: the file when it is under the root, else the tsconfig (the only
 * in-root place a diagnostic about a file outside the root can point at). */
function locatedFile(path: string, repoRoot: string, tsconfig: string): string {
  return relativeToRoot(slash(path), slash(repoRoot)) ?? configFile(tsconfig, repoRoot)
}

/** The repository-relative name of the tsconfig. A tsconfig outside the root is refused (TSL-E005) before any
 * diagnostic is built; its refusal is located at the basename, the only repository-relative name left, and the
 * message carries the path from the root's parent. */
function configFile(tsconfig: string, repoRoot: string): string {
  return relativeToRoot(slash(tsconfig), slash(repoRoot)) ?? basename(tsconfig)
}

function positionSpan(
  diagnostic: TypeScriptDiagnostic,
  program: Program,
  repoRoot: string,
  tsconfig: string,
): SourceSpan {
  const fileName = diagnostic.fileName ?? tsconfig
  const sourceFile = diagnostic.fileName === undefined ? undefined : program.getSourceFile(diagnostic.fileName)
  const start = Math.max(0, diagnostic.pos)
  const position = sourceFile?.getLineAndCharacterOfPosition(start)
  const inside = relativeToRoot(slash(fileName), slash(repoRoot)) !== undefined
  return {
    file: locatedFile(fileName, repoRoot, tsconfig),
    // A diagnostic about a file outside the root is located at the tsconfig, so its offsets would point into the wrong file.
    start: inside ? start : 0,
    end: inside ? Math.max(start, diagnostic.end) : 0,
    line: inside ? (position?.line ?? 0) + 1 : 1,
    column: inside ? (position?.character ?? 0) + 1 : 1,
  }
}

/** ` (in <path>, outside the repository root)` for a diagnostic about a file the root does not contain, else nothing. */
function outsideNote(diagnostic: TypeScriptDiagnostic, repoRoot: string): string {
  if (diagnostic.fileName === undefined || relativeToRoot(slash(diagnostic.fileName), slash(repoRoot)) !== undefined) return ""
  return ` (in ${fromRootParent(diagnostic.fileName, repoRoot)}, outside the repository root)`
}

function messageText(diagnostic: TypeScriptDiagnostic): string {
  const chain = diagnostic.messageChain?.map(messageText) ?? []
  return [diagnostic.text, ...chain].join(" ")
}

function errorFromTypeScript(
  diagnostic: TypeScriptDiagnostic,
  program: Program,
  repoRoot: string,
  tsconfig: string,
): ProjectError {
  return {
    code: "TSL-E001",
    category: "error",
    message: `Ill-typed file: TS${diagnostic.code}: ${messageText(diagnostic)}${outsideNote(diagnostic, repoRoot)}`,
    span: positionSpan(diagnostic, program, repoRoot, tsconfig),
    hint: "Fix every error-category TypeScript diagnostic before extraction.",
    typescriptCode: diagnostic.code,
  }
}

function advisoryFromTypeScript(
  diagnostic: TypeScriptDiagnostic,
  program: Program,
  repoRoot: string,
  tsconfig: string,
): ProjectAdvisory {
  return {
    typescriptCode: diagnostic.code,
    message: `${messageText(diagnostic)}${outsideNote(diagnostic, repoRoot)}`,
    span: positionSpan(diagnostic, program, repoRoot, tsconfig),
  }
}

function configSpan(tsconfig: string, repoRoot: string): SourceSpan {
  return { file: configFile(tsconfig, repoRoot), start: 0, end: 0, line: 1, column: 1 }
}

/** The TypeScript strict family: every option `strict: true` turns on, sorted. ADR-EL-006 clause (a): TSIR soundness
 * rests on each of them, so the project gate reads each one's effective value (T-P6-26). `alwaysStrict` stays in the
 * family although TypeScript 7 already rejects `alwaysStrict: false` (TS5108). */
export const STRICT_FAMILY_FLAGS = [
  "alwaysStrict",
  "noImplicitAny",
  "noImplicitThis",
  "strictBindCallApply",
  "strictBuiltinIteratorReturn",
  "strictFunctionTypes",
  "strictNullChecks",
  "strictPropertyInitialization",
  "useUnknownInCatchVariables",
] as const

export type StrictFamilyFlag = (typeof STRICT_FAMILY_FLAGS)[number]

/** The compiler's reading of a strict-family flag: on when set `true`, or unset while `strict` is `true`. */
function strictFlagEnabled(options: CompilerOptions, flag: StrictFamilyFlag): boolean {
  const value = (options as Readonly<Record<string, unknown>>)[flag]
  return value === undefined ? options.strict === true : value === true
}

/** TSL-E002 at the tsconfig: `strict` is off, or `strict` is on and a strict-family flag is turned off (one
 * diagnostic per such flag, in the family's sorted order). */
function strictOptionErrors(options: CompilerOptions, tsconfig: string, repoRoot: string): ReadonlyArray<ProjectError> {
  if (options.strict !== true) {
    return [{
      code: "TSL-E002",
      category: "error",
      message: "Required compiler option missing: strict must be enabled.",
      span: configSpan(tsconfig, repoRoot),
      hint: "Enable strict and every required strictness option in tsconfig.json.",
    }]
  }
  return STRICT_FAMILY_FLAGS.filter((flag) => !strictFlagEnabled(options, flag)).map((flag): ProjectError => ({
    code: "TSL-E002",
    category: "error",
    message: `Required compiler option disabled: ${flag} is turned off, but ts-lean requires every option strict enables.`,
    span: configSpan(tsconfig, repoRoot),
    hint: `Remove "${flag}": false from tsconfig.json (strict enables it).`,
  }))
}

/** The single-line pragma form as the TypeScript 7 (Go) checker reads it: `//` or `///`, then only spaces and tabs (a
 * vertical tab, form feed or Unicode blank there makes it no pragma), `@`, then the pragma name, which is the longest run
 * of ASCII letters and `-` (case-insensitive) and ends at the first other character, whatever it is: `ts-nocheck1`,
 * `ts-nocheck.`, `ts-nocheck=1` and `ts-nocheck(x)` are `ts-nocheck`; `ts-nocheckx` and `ts-nocheck-foo` are other names.
 * This differs from TypeScript 5's `extractPragmas` (`\s*`, name `[^\s:]+`); the agreement table of
 * `test/ts-nocheck.test.ts` pins every boundary against what the checker does; a block or JSDoc comment is not a pragma. */
const SINGLE_LINE_PRAGMA = /^\/\/\/?[ \t]*@([A-Za-z-]+)/

interface CommentSpan {
  readonly pos: number
  readonly end: number
}

/** What the leading comments of a file with the text `text` say about its checking, if anything. The TypeScript 7 API does not hand out the
 * parser's `checkJsDirective`, so it is read as the parser reads it: among the file's leading comments
 * (`getLeadingCommentRanges(text, 0)`, which steps over a shebang), each `//` comment whose pragma name is `ts-check` or
 * `ts-nocheck` (without case) sets the directive, and the last one wins. A block comment never matches the pattern,
 * which starts with `//`, so the comment kind needs no test of its own. `ts-nocheck` disables checking: the checker
 * then reports no semantic error in the file, TypeScript or JavaScript. `ts-check` enables it in a JavaScript file,
 * whatever `checkJs` says. */
function checkDirective(text: string): { readonly enabled: boolean; readonly span: CommentSpan } | undefined {
  let directive: { readonly enabled: boolean; readonly span: CommentSpan } | undefined
  for (const range of getLeadingCommentRanges(text, 0) ?? []) {
    const name = SINGLE_LINE_PRAGMA.exec(text.slice(range.pos, range.end))?.[1]?.toLowerCase()
    if (name === "ts-check" || name === "ts-nocheck") directive = { enabled: name === "ts-check", span: { pos: range.pos, end: range.end } }
  }
  return directive
}

/** Does a JavaScript file with the text `text` have itself checked, by `// @ts-check`, where `checkJs` is off? The census of the
 * libraries asks this too, for the files it counts as unchecked (T-P6-552). */
export function hasCheckPragma(text: string): boolean {
  return checkDirective(text)?.enabled === true
}

/** TSL-E002 at the tsconfig (T-P6-541, T-P6-542): an option that switches the checker off or replaces what it knows, and
 * one that nobody has given a class (`compiler-options.ts`). */
function optionErrors(options: CompilerOptions, tsconfig: string, repoRoot: string): ReadonlyArray<ProjectError> {
  return optionProblems(options).map((problem): ProjectError => ({
    code: "TSL-E002",
    category: "error",
    ...problem,
    span: configSpan(tsconfig, repoRoot),
  }))
}

const DECLARATION_FILE = /\.d\.([^/]+\.)?[cm]?ts$/

/** The real path of a file, asked while one project is opened. `realpathSync` asks about each folder above it, for every file again; here a folder is asked about once, and a
 * file once, whether it is a link itself (T-P6-851). */
export function realPaths(): (path: string) => string {
  const [files, folders] = [new Map<string, string>(), new Map<string, string>()]
  const ask = (name: string): string => {
    const path = resolve(name) // as `realpathSync` begins: `a.ts/` is `a.ts`, and `link/..` the folder that the link is in
    try {
      const folder = dirname(path)
      if (folder === path || lstatSync(path).isSymbolicLink()) return slash(realpathSync(path))
      const real = folders.get(folder) ?? realpathSync(folder)
      folders.set(folder, real)
      return slash(join(real, basename(path)))
    } catch {
      // A file that is only in memory, or gone since it was read, has no other name.
      return slash(name)
    }
  }
  return (path) => {
    const real = files.get(path) ?? ask(path)
    files.set(path, real)
    return real
  }
}

/** Which files are the project's own (T-P6-570): the ones that its tsconfig names, and each other one that is not installed. A file is
 * installed when a folder `node_modules` is in the path that the program has for it and in its real one, below the repository root where
 * it is in there. So a linked package of the same workspace is read like the rest, and so is what a link of the project shows of an
 * installed package: what their code writes, it writes to the state that the project reads. TypeScript's own answer
 * (`isFromExternalLibrary`) must not be asked: it loads files side by side, and a file reached by a package name and by a path is
 * external or not by which came first. A declaration file outside the root is a package's, linked or built next to the project: it only
 * says types. */
function ownFiles(program: Program, rootFiles: ReadonlyArray<string>, repoRoot: string, realPath: (path: string) => string): (file: string) => boolean {
  const named = new Set(rootFiles.map(slash))
  const [root, realRoot] = [slash(repoRoot), realPath(repoRoot)]
  const installed = (path: string): boolean => (relativeToRoot(path, root) ?? relativeToRoot(path, realRoot) ?? path).split("/").includes("node_modules")
  return (file) => {
    if (named.has(slash(file))) return true
    if (program.getSourceFileMetadata(file)?.isDefaultLibrary === true) return false
    if (DECLARATION_FILE.test(file) && relativeToRoot(slash(file), root) === undefined) return false
    return !(installed(slash(file)) && installed(realPath(file)))
  }
}

const JAVASCRIPT = /\.[cm]?jsx?$/

/** At most this many files are named in a message (the rest are counted). */
const NAMED_FILES = 5

const CHECK_JS_HINT =
  'Set "checkJs": true in tsconfig.json, or write // @ts-check at the top of each named file, and fix what the checker reports; or leave the files out of the project.'

/** TSL-E007 at the tsconfig (ADR-EL-006 clause (b), T-P6-04, T-P6-538): the program holds a JavaScript file that the
 * checker did not check, because `checkJs` is not on and the file has no `// @ts-check`. The setting `allowJs` alone does
 * no harm. The project is refused whole, not only what reaches the file: its types are not evidence, and it can change
 * what a file that never names it reads, while the rules that look for that rely on checked types. A file of an installed package counts too,
 * whatever it says of itself, because the loader asks for no diagnostics of a package. */
function uncheckedJavaScriptErrors(program: Program, isOwn: (file: string) => boolean, options: CompilerOptions, tsconfig: string, repoRoot: string): ReadonlyArray<ProjectError> {
  if (options.checkJs === true) return []
  const files = program.getSourceFileNames().filter((name) => {
    if (!JAVASCRIPT.test(name)) return false
    const file = isOwn(name) ? program.getSourceFile(name) : undefined
    return file === undefined || !hasCheckPragma(file.text)
  }).map((name) => relativeToRoot(slash(name), slash(repoRoot)) ?? fromRootParent(name, repoRoot)).sort()
  if (files.length === 0) return []
  const more = files.length > NAMED_FILES ? `, and ${files.length - NAMED_FILES} more` : ""
  return [{
    code: "TSL-E007",
    category: "error",
    message: `JavaScript sources are not type-checked: checkJs is off, so the checker reports no error in ${files.slice(0, NAMED_FILES).join(", ")}${more}, and the types there are not evidence.`,
    span: configSpan(tsconfig, repoRoot),
    hint: CHECK_JS_HINT,
  }]
}

const NO_CHECK_HINT = "Remove the @ts-nocheck comment and fix what the checker reports, or leave the file out of the project."

/** TSL-E008 at the pragma (ADR-EL-006, T-P6-37): a project source under `@ts-nocheck` is not type-checked, even under
 * `strict` and `checkJs`, so its types are not evidence. Refused at the project, like TSL-E007, one diagnostic per such
 * file in program order: no declaration of the program is extracted, so nothing reads a type the checker never checked.
 * Declaration files declare and are out of scope; a file outside the root is TSL-E005's. */
function noCheckErrors(sourceFiles: ReadonlyArray<SourceFile>, repoRoot: string): ReadonlyArray<ProjectError> {
  return sourceFiles.flatMap((file): ReadonlyArray<ProjectError> => {
    const relative = relativeToRoot(slash(file.fileName), slash(repoRoot))
    if (relative === undefined || file.isDeclarationFile) return []
    const directive = checkDirective(file.text)
    if (directive === undefined || directive.enabled) return []
    const pragma = directive.span
    const position = file.getLineAndCharacterOfPosition(pragma.pos)
    return [{
      code: "TSL-E008",
      category: "error",
      message: `Source file is not type-checked: ${relative} carries a @ts-nocheck comment, so the checker reports no error in it and its types are not evidence.`,
      span: { file: relative, start: pragma.pos, end: pragma.end, line: position.line + 1, column: position.character + 1 },
      hint: NO_CHECK_HINT,
    }]
  })
}

/** TSL-E009 at the tsconfig (T-P6-548): the program holds one file under two paths, a link and what it points to, or two ways
 * through a linked folder. Node goes by the real path: one module, whose state both paths see, and one of each class
 * (`instanceof`). The checker reads two, so a write through one path is missed where the other is read. The project is refused
 * and not read as one module: every declaration would stand under two names, and nothing in the checker's types says that they
 * are the same. A hard link is two modules for Node as well, and a declaration file has no state. */
function twoPathErrors(program: Program, tsconfig: string, repoRoot: string, realPath: (path: string) => string): ReadonlyArray<ProjectError> {
  const names = new Map<string, string[]>()
  for (const name of program.getSourceFileNames()) {
    if (DECLARATION_FILE.test(name)) continue
    const real = realPath(name)
    names.set(real, [...(names.get(real) ?? []), relativeToRoot(slash(name), slash(repoRoot)) ?? fromRootParent(name, repoRoot)])
  }
  const twice = [...names.values()].filter((paths) => paths.length > 1).map((paths) => paths.sort().join(" and ")).sort()
  if (twice.length === 0) return []
  const more = twice.length > NAMED_FILES ? `; and ${twice.length - NAMED_FILES} more` : ""
  return [{
    code: "TSL-E009",
    category: "error",
    message: `One file under two paths: ${twice.slice(0, NAMED_FILES).join("; ")}${more}. Node loads it once, and the checker reads it as two files, so what is written through one path is not seen through the other.`,
    span: configSpan(tsconfig, repoRoot),
    hint: "Import the file by one path only, or leave the link out of the project.",
  }]
}

/** TSL-E010 at an import for which Node loads another file than the checker read (T-P6-546). */
function otherFileError({ file, at, says }: ImportFinding, shown: (path: string) => string, program: Program, tsconfig: string, repoRoot: string): ProjectError {
  return {
    code: "TSL-E010",
    category: "error",
    message: `Import means another file for Node: "${at.text}" is ${nameOfTarget(at, shown)} for the checker, and ${says}.`,
    span: positionSpan({ fileName: file, pos: at.pos, end: at.end } as TypeScriptDiagnostic, program, repoRoot, tsconfig),
    hint: "Let TypeScript and Node find the same file: import it by its relative path, or give the types condition, paths and moduleSuffixes the file that runs.",
  }
}

/** TSL-E014 at an import with an attribute that Node does not take (T-P6-739). TypeScript asks no question about it. */
function attributeError({ file, at, says }: ImportFinding, attribute: string, program: Program, tsconfig: string, repoRoot: string): ProjectError {
  return {
    code: "TSL-E014",
    category: "error",
    message: `Import attribute that Node does not take: "${at.text}" with ${attribute}. Node loads nothing of this file: ${says}.`,
    span: positionSpan({ fileName: file, pos: at.pos, end: at.end } as TypeScriptDiagnostic, program, repoRoot, tsconfig),
    hint: "Leave the attribute out.",
  }
}

/** Whether Node reads what the compiler makes of a file as an ES module: it writes no CommonJS for it, and the file is a module for the compiler, or its
 * ending or the nearest package.json says so. */
function esModules(program: Program): { readonly compiled: (file: SourceFile) => boolean; readonly asWritten: (file: SourceFile) => boolean | undefined } {
  // NodeNext is 199: the kind by Node's own rules.
  const [written, byNode] = [fileKinds((program.getCompilerOptions() as { readonly module?: number }).module), fileKinds(199)]
  return {
    compiled: (file) => written(file) !== "commonjs" && (file.externalModuleIndicator !== undefined || byNode(file) === "es"),
    // A node is there for what makes a module of the file: it imports or exports, also where the compiler makes CommonJS of it. For one that is a module only by an option it is `true`.
    asWritten: (file) => (isRunAsWritten(file) ? byNode(file) === "es" || typeof file.externalModuleIndicator === "object" : undefined),
  }
}

/** TSL-E015 at the first use of each form that the compiler leaves in the JavaScript and Node does not read (T-P6-821). */
function unreadSyntaxErrors(file: SourceFile, isEsModule: boolean, asWritten: boolean | undefined, program: Program, tsconfig: string, repoRoot: string): ReadonlyArray<ProjectError> {
  return unreadSyntax(file, program.getCompilerOptions(), isEsModule, asWritten).map(({ node, what, hint, old, isOther }) => ({
    code: "TSL-E015",
    category: "error",
    message: isOther === true
      ? `Syntax that the compiler turns into another program: ${what}. Node runs that one, or loads nothing of this file.`
      : `Syntax that Node does not read: ${what}. Node${old === true ? " 22" : ""} loads nothing of this file.`,
    span: positionSpan({ fileName: file.fileName, pos: node.getStart(file), end: node.end } as TypeScriptDiagnostic, program, repoRoot, tsconfig),
    hint,
  }))
}

/** All that the compiler makes the JavaScript of a project from: its options, its files, and what they import, whose types say which import is written. */
function writtenFrom(program: Program, own: ReadonlyArray<SourceFile>): string {
  const texts = new Map(own.map((file) => [file.fileName, file.text]))
  return JSON.stringify([program.getCompilerOptions(), program.getSourceFileNames().map((name) => {
    const text = texts.get(name)
    if (text !== undefined) return [name, text]
    const found = statSync(name, { bigint: true, throwIfNoEntry: false })
    return [name, `${found?.ino} ${found?.size} ${found?.ctimeNs}`]
  })])
}

/** TSL-E015 where Node itself says that it does not read the file (T-P6-860). */
function unreadByNodeError({ file, message, version, line, column, isWritten }: Unread, source: SourceFile, program: Program, tsconfig: string, repoRoot: string): ProjectError {
  // The source map counts the lines of the source as the compiler does, which also ends one at a lone carriage return and at U+2028.
  const start = line === undefined ? 0 : (source.getLineStarts()[line] ?? 0) + (column ?? 0)
  return {
    code: "TSL-E015",
    category: "error",
    message: `Syntax that Node does not read: ${message}, says Node ${version.slice(1)} of ${isWritten === true ? "the file as it stands" : "the JavaScript that the compiler writes"}. Node loads nothing of this file.`,
    span: positionSpan({ fileName: file, pos: start, end: start } as TypeScriptDiagnostic, program, repoRoot, tsconfig),
    hint: "Correct what Node names. Where a comment silences an error of TypeScript there, take the comment out to read it.",
  }
}

/** TSL-E016 at a name that the file asks for and that no JavaScript gives (T-P6-826). */
function unlinkedNameError({ file, name, node, from }: UnlinkedName, program: Program, tsconfig: string, repoRoot: string): ProjectError {
  const what = from === undefined ? `"${name}" has no value in this file` : `"${from}" gives no value "${name}"`
  return {
    code: "TSL-E016",
    category: "error",
    message: `Name that the JavaScript does not have: ${what}. Node loads nothing of this file.`,
    span: positionSpan({ fileName: file.fileName, pos: node.getStart(file), end: node.end } as TypeScriptDiagnostic, program, repoRoot, tsconfig),
    hint: "`declare` gives no value: export one, or write `type` where only the type is meant.",
  }
}

/** TSL-E011 at a name that a file without import and export declares and another file shares (T-P6-563). */
function sharedNameError({ file, name, pos, end, declaredIn, also }: SharedName, shown: (path: string) => string, program: Program, tsconfig: string, repoRoot: string): ProjectError {
  const what = also === undefined
    ? `"${name}" is declared in ${shown(declaredIn)}, which has no import and no export, and is used in ${shown(file)}`
    : `"${name}" is declared in ${shown(file)}, which has no import and no export, and also in ${isEsLibraryPath(also) ? "the library of TypeScript" : shown(also)}`
  return {
    code: "TSL-E011",
    category: "error",
    message: `Name shared between files: ${what}. For the checker it is one global name, and Node loads each file as a module, where the name is local.`,
    span: positionSpan({ fileName: file, pos, end } as TypeScriptDiagnostic, program, repoRoot, tsconfig),
    hint: also === undefined ? "Export the name from its file and import it where it is used." : "Give the name another spelling, or make its file a module with `export {}`.",
  }
}

/** TSL-E012 at the second declaration of a name that its scope has already (T-P6-679). */
function declaredTwiceError({ file, name, first, second }: DeclaredTwice, program: Program, tsconfig: string, repoRoot: string): ProjectError {
  const spanAt = (node: Node): SourceSpan => positionSpan({ fileName: file.fileName, pos: node.getStart(file), end: node.end } as TypeScriptDiagnostic, program, repoRoot, tsconfig)
  const at = spanAt(first.node)
  return {
    code: "TSL-E012",
    category: "error",
    message: `Name declared twice: "${name}" is ${first.what} at ${at.file}:${at.line}:${at.column} and ${second.what} here, in one scope. Node does not load such a file, or it keeps one of the two, which need not be the one that the checker takes.`,
    span: spanAt(second.node),
    hint: "Give one of the two another name. A comment that silences the error of TypeScript does not make them one.",
  }
}

/** The errors after which JavaScript cannot read the file, whatever the program is: each was run in Node, in several forms (T-P6-685, TypeScript
 * 7.0.2). An error that Node takes in some forms is not here (a modifier, a regular expression), and one that was not run is not either:
 * then Node itself is asked (`node-reads.ts`). A label or a key that is there twice is TSL-E012. */
const NOT_READ: ReadonlySet<number> = new Set([
  1014, 1048, 1049, 1053, 1054, 1091, 1101, 1102, 1103, 1106, 1107, 1108, 1113, 1115, 1123, 1155, 1156, 1163, 1172, 1174, 1182, 1186,
  1188, 1189, 1190, 1197, 1200, 1210, 1211, 1213, 1214, 1215, 1232, 1233, 1258, 1262, 1300, 1308, 1312, 1341, 1344, 1346, 1347, 1359, 1368, 1451, 1491, 1492,
  1493, 1494, 1495, 1547, 1548, 2337, 2462, 2523, 2524, 2660, 2699, 18011, 18012, 18013, 18016, 18024, 18037, 18038, 18041, 5076,
])
/** No export of the other file has the name (1192 and 2613 for the default, 2305, 2614, 2724), it keeps the name to itself (2459) or exports
 * it as another one (2460), or it is `export =` of something else (2595, 2597, 2616). Or this file does not have it (2304, 2552).
 * 2596 and 2617 say the last of a setting that TypeScript 7 no longer has. */
const NOT_THERE: ReadonlySet<number> = new Set([1192, 2305, 2459, 2460, 2595, 2597, 2613, 2614, 2616, 2724])
const NOT_HERE: ReadonlySet<number> = new Set([2304, 2552])

/** What a program runs into where a comment silences this error, if it is one that ends the program or takes a value away. */
function runsInto({ code, pos }: SilencedError, file: SourceFile): string | undefined {
  const around: Node[] = []
  for (let at: Node | undefined = file; at !== undefined; at = at.forEachChild((child) => (child.pos <= pos && pos < child.end ? child : undefined))) around.push(at)
  if (around.some(isErased)) return undefined
  // `"v" cannot be used as a value because it was imported (1361) or exported (1362) using a type-only form`.
  if (code === 1361 || code === 1362) return "The program runs without the value, and the checker reads the name as if it were there."
  // A constant that a namespace exports is a property of an object, and needs no value. A private name that its class does not have is a 2339 as any other.
  const list = around.findLastIndex(({ kind }) => kind === SyntaxKind.VariableDeclarationList)
  const isProperty = around[list - 2]?.kind === SyntaxKind.ModuleBlock && hasModifier(around[list - 1]!, SyntaxKind.ExportKeyword)
  if ((NOT_READ.has(code) && !(code === 1155 && isProperty)) || (code === 2339 && file.text[pos] === "#")) return "Node does not load a file with it."
  const names = NOT_THERE.has(code) || (NOT_HERE.has(code) && around.some(({ kind }) => kind === SyntaxKind.ExportSpecifier))
  return names ? "The name is not there when the program runs: Node does not load the file, or reads undefined in CommonJS." : undefined
}

/** Every error that a comment silences. A comment has no part in the types, and without its `@` it is as long as before, so each error has the
 * place that it has in the program.
 *
 * What an error says without the comment is known only to a checker that does not see the comment. That is a second run, for the projects that
 * have one. */
function silencedErrors(sourceFiles: ReadonlyArray<SourceFile>, inMemory: readonly [path: string, text: string] | undefined, tsconfig: string, repoRoot: string): ReadonlyArray<SilencedError> {
  const silencing = sourceFiles.flatMap((file) => {
    const text = withoutSuppressions(file)
    return text === undefined ? [] : [{ file, text }]
  })
  if (silencing.length === 0) return []
  const files = new Map([...silencing.map(({ file, text }) => [file.fileName, text] as const), ...(inMemory === undefined ? [] : [inMemory])])
  return withApi(repoRoot, (session) => {
    const open = session.openProject(inMemory === undefined ? tsconfig : inMemory[0])!.program
    return silencing.flatMap(({ file }) =>
      partitionDiagnostics(open.getSemanticDiagnostics(file.fileName)).errors.map((diagnostic): SilencedError => ({ file, code: diagnostic.code, pos: diagnostic.pos, end: diagnostic.end, message: messageText(diagnostic) })))
  }, files)
}

/** TSL-E013 at each error that a comment silences and the program runs into (T-P6-685). */
function ranIntoErrors(silenced: ReadonlyArray<SilencedError>, program: Program, tsconfig: string, repoRoot: string): ReadonlyArray<ProjectError> {
  return silenced.flatMap((error): ProjectError[] => {
    const why = runsInto(error, error.file)
    return why === undefined ? [] : [{
      code: "TSL-E013",
      category: "error",
      message: `Silenced error that the program runs into: TS${error.code}: ${error.message} ${why}`,
      span: positionSpan({ fileName: error.file.fileName, pos: error.pos, end: error.end } as TypeScriptDiagnostic, program, repoRoot, tsconfig),
      hint: "Repair what TypeScript reports without the comment.",
      typescriptCode: error.code,
    }]
  })
}

interface OutsideFile {
  readonly path: string
  /** `root`: named by the tsconfig `include`/`files`; `import`: reached through an import. */
  readonly via: "root" | "import"
}

/** The project's own source files that lie outside the repository root, sorted by path. Library and
 * `node_modules` files are not project sources (`withProject` has already filtered them out of `sourceFiles`). */
function outsideRootFiles(
  sourceFiles: ReadonlyArray<SourceFile>,
  rootFiles: ReadonlyArray<string>,
  repoRoot: string,
): ReadonlyArray<OutsideFile> {
  const named = new Set(rootFiles.map(slash))
  return sourceFiles
    .filter((file) => relativeToRoot(slash(file.fileName), slash(repoRoot)) === undefined)
    .map((file): OutsideFile => ({ path: file.fileName, via: named.has(slash(file.fileName)) ? "root" : "import" }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
}

const OUTSIDE_HINT =
  "Select a tsconfig.json in a directory that contains every source file of the project, or keep the project's include, files, paths and imports inside its own directory."

/** TSL-E005 at the tsconfig: the project's source graph leaves the repository root. The root is the unit of path
 * identity (spans, source maps, declaration ids), so it is never widened silently; the project is refused. */
function outsideRootError(
  outside: ReadonlyArray<OutsideFile>,
  tsconfig: string,
  repoRoot: string,
): ProjectError {
  const shown = outside.slice(0, NAMED_FILES).map((file) =>
    `${fromRootParent(file.path, repoRoot)} (${file.via === "root" ? "named by the tsconfig include or files" : "imported by the project"})`,
  )
  const more = outside.length > shown.length ? `; and ${outside.length - shown.length} more` : ""
  return {
    code: "TSL-E005",
    category: "error",
    message: `Project source outside the repository root: ${shown.join("; ")}${more}`,
    span: configSpan(tsconfig, repoRoot),
    hint: OUTSIDE_HINT,
  }
}

function nestingRefusal(found: ReadonlyArray<{ readonly span: SourceSpan; readonly depth: number }>): ProjectError {
  const first = found[0]!
  const more = found.length > 1 ? `; ${found.length - 1} more source file${found.length > 2 ? "s" : ""} nest past it too` : ""
  return {
    code: "TSL-E006",
    category: "error",
    message: `Source nested deeper than ${MAX_SYNTAX_DEPTH} levels at ${first.span.file}:${first.span.line}:${first.span.column}${more}`,
    span: first.span,
    hint: "Name intermediate results with `const` bindings, or split a long chain, sum, ladder or literal into steps.",
  }
}

function collectProjectDiagnostics(
  program: Program,
  sourceFiles: ReadonlyArray<SourceFile>,
): ReadonlyArray<TypeScriptDiagnostic> {
  const diagnostics: Array<TypeScriptDiagnostic> = [
    ...program.getConfigFileParsingDiagnostics(),
    ...program.getProgramDiagnostics(),
    ...program.getGlobalDiagnostics(),
  ]
  for (const sourceFile of sourceFiles) {
    // The TS 7 API accepts a DocumentIdentifier string here, never a SourceFile object.
    pushAll(diagnostics, program.getSyntacticDiagnostics(sourceFile.fileName))
    pushAll(diagnostics, program.getSemanticDiagnostics(sourceFile.fileName))
  }
  return diagnostics
}

/** A problem of `project-references.ts`, at the import that it is about, or at the tsconfig. */
function referenceError(problem: ReferenceProblem, program: Program, tsconfig: string, repoRoot: string): ProjectError {
  const { at, code, message, hint } = problem
  const span = at === undefined ? configSpan(tsconfig, repoRoot) : positionSpan({ fileName: at.file, pos: at.pos, end: at.end } as TypeScriptDiagnostic, program, repoRoot, tsconfig)
  return { code, category: "error", message, span, hint }
}

/** What TypeScript says of an import whose project is not built, with what to do about it. */
function notBuiltError(error: ProjectError, diagnostic: TypeScriptDiagnostic, notBuilt: ReadonlyArray<NotBuilt>, repoRoot: string): ProjectError {
  const found = notBuilt.find(({ file, pos }) => file === diagnostic.fileName && pos === diagnostic.pos)
  if (found === undefined) return error
  const project = relativeToRoot(slash(found.project), slash(repoRoot)) ?? fromRootParent(found.project, repoRoot)
  return {
    ...error,
    message: `Referenced project is not built: this import needs the declaration files of ${project}, and they are not there (TS${diagnostic.code}).`,
    hint: `Build the referenced projects first: tsc -b ${project}`,
  }
}

/** Is there a file at `path`, and not a folder? */
function isFile(path: string): boolean {
  return existsSync(path) && !existsSync(`${path}/`)
}

/** TSL-E003 at the tsconfig (T-P6-553): it lists a file without an ending (`"files": ["b"]`), the file is there, and TypeScript finds
 * none that it can take for it (`b.ts`, `b.tsx`, `b.d.ts`, and `b.js`, `b.jsx` with `allowJs`). TypeScript 7.0.2 then reads the file
 * itself, does not know its language, and ends with a stack (microsoft/typescript-go#4609): it is not asked. */
function unendedFileError(tsconfig: string, repoRoot: string, config: ParsedConfig | undefined): ProjectError | undefined {
  const allowsJavaScript = config?.options.allowJs ?? config?.options.checkJs
  const endings = [".ts", ".tsx", ".d.ts", ...(allowsJavaScript === true ? [".js", ".jsx"] : [])]
  const file = config?.fileNames.find((name) => !basename(name).includes(".") && isFile(name) && !endings.some((ending) => isFile(name + ending)))
  if (file === undefined) return undefined
  return {
    code: "TSL-E003",
    category: "error",
    message: `Invalid TypeScript project configuration: it lists ${relativeToRoot(slash(file), slash(repoRoot)) ?? fromRootParent(file, repoRoot)}, a file whose name has no ending, so TypeScript does not know what it holds.`,
    span: configSpan(tsconfig, repoRoot),
    hint: "Give the file the ending of what it holds (.ts), or take it out of \"files\".",
  }
}

/**
 * Open, diagnose, and synchronously use a project while all checker handles are live.
 * API-backed values reachable from `loaded` must not escape `use`.
 */
export function withProject<A>(input: ProjectInput, use: (loaded: LoadedProject) => A): A {
  const repoRoot = resolve(input.repoRoot)
  const tsconfig = resolve(repoRoot, input.tsconfig)

  if (relativeToRoot(slash(tsconfig), slash(repoRoot)) === undefined) {
    throw new ProjectRefusal({
      code: "TSL-E005",
      category: "error",
      message: `Project source outside the repository root: the tsconfig ${fromRootParent(tsconfig, repoRoot)} is not under the root`,
      span: configSpan(tsconfig, repoRoot),
      hint: OUTSIDE_HINT,
    })
  }

  // Without its references: the checker reports nothing in the sources of a referenced project (`project-references.ts`).
  const inMemory = mayHaveReferences(tsconfig) ? configWithoutReferences(tsconfig) : undefined
  return withApi(repoRoot, (session) => {
    const openStarted = performance.now()
    const unended = unendedFileError(tsconfig, repoRoot, session.parseConfig(tsconfig))
    if (unended !== undefined) throw new ProjectRefusal(unended)
    const [own, opened] = inMemory === undefined ? [undefined, session.openProject(tsconfig)] : (session.openTwo(tsconfig, inMemory[0]) ?? [])
    if (opened === undefined) {
      throw new ProjectRefusal({
        code: "TSL-E003",
        category: "error",
        message: `Invalid TypeScript project configuration: TypeScript did not open ${fromRootParent(tsconfig, repoRoot)}`,
        span: configSpan(tsconfig, repoRoot),
        hint: "Pass an existing, valid tsconfig.json file.",
      })
    }
    const projects = own === undefined ? [] : referencedProjects(session, tsconfig)
    if ("unreadable" in projects) {
      throw new ProjectRefusal({
        code: "TSL-E003",
        category: "error",
        message: `Invalid TypeScript project configuration: the project has references, and ${fromRootParent(projects.unreadable, repoRoot)} cannot be read`,
        span: configSpan(tsconfig, repoRoot),
        hint: "Name an existing, valid tsconfig.json file in each entry of references.",
      })
    }
    if (projects.length > 0 && opened.rootFiles.length === 0) {
      throw new ProjectRefusal({
        code: "TSL-E003",
        category: "error",
        message: `Project without files of its own: the tsconfig only references ${projects.map((project) => fromRootParent(project.tsconfig, repoRoot)).join(", ")}`,
        span: configSpan(tsconfig, repoRoot),
        hint: "Pass the tsconfig.json of one of the referenced projects.",
      })
    }
    const programOpenMs = performance.now() - openStarted
    const { program, adapter } = opened
    const options = program.getCompilerOptions()
    // Asked by name, before the file is fetched: a file comes with its whole syntax tree, and the library's are megabytes that nobody reads.
    const realPath = realPaths()
    const isOwn = ownFiles(program, opened.rootFiles, repoRoot, realPath)
    const sourceFiles = program.getSourceFileNames().filter(isOwn)
      .map((fileName) => program.getSourceFile(fileName))
      .filter((file): file is SourceFile => file !== undefined)

    // Before the checker or any pass reads a source: a source nested past the bound overflows the stack of every
    // recursive pass and takes the native checker cubic time (T-CHK-16), so the project is refused here, located.
    const tooDeep = sourceFiles.flatMap((file) => {
      if (relativeToRoot(slash(file.fileName), slash(repoRoot)) === undefined) return []
      const found = firstTooDeep(file, repoRoot)
      return found === undefined ? [] : [found]
    })
    if (tooDeep.length > 0) throw new ProjectRefusal(nestingRefusal(tooDeep))

    const diagnosticsStarted = performance.now()
    const reported = collectProjectDiagnostics(program, sourceFiles)
    const { problems, notBuilt } = own === undefined
      ? { problems: [], notBuilt: [] }
      : compareWithOwn(own, opened, projects, sourceFiles, (path) => fromRootParent(path, repoRoot))
    const partitioned = partitionDiagnostics(own === undefined ? reported : reconciledDiagnostics(own.program, reported, inMemory![0]))
    const diagnosticsMs = performance.now() - diagnosticsStarted
    const outside = outsideRootFiles(sourceFiles, opened.rootFiles, repoRoot)
    const outsideError = outside.length === 0 ? [] : [outsideRootError(outside, tsconfig, repoRoot)]
    const strictErrors = strictOptionErrors(options, tsconfig, repoRoot)
    const javaScriptErrors = uncheckedJavaScriptErrors(program, isOwn, options, tsconfig, repoRoot)
    const uncheckedSources = noCheckErrors(sourceFiles, repoRoot)
    const shown = (path: string): string => relativeToRoot(slash(path), slash(repoRoot)) ?? fromRootParent(path, repoRoot)
    const fetched = new Map(sourceFiles.map((file) => [file.fileName, file]))
    // Each file is asked once, while the project is opened: this question is not a contained one, so later it would end the run.
    const importsKnown = new Map<string, ReadonlyArray<ImportTarget>>()
    const importsOf = (file: string): ReadonlyArray<ImportTarget> => {
      const imports = importsKnown.get(file) ?? opened.importTargets(file, fetched.get(file)) ?? []
      importsKnown.set(file, imports)
      return imports
    }
    const module = (options as { readonly module?: number }).module
    const findings = importFindings(
      {
        importsOf,
        own: sourceFiles.filter((file) => !file.isDeclarationFile).map((file) => file.fileName),
        running: program.getSourceFileNames().filter((name) => !DECLARATION_FILE.test(name)),
        isScript: (file) => (fetched.get(file) ?? program.getSourceFile(file))?.externalModuleIndicator === undefined,
        realPath,
        inRoot: (path) => relativeToRoot(slash(path), slash(repoRoot)) ?? relativeToRoot(slash(path), realPath(repoRoot)),
        // ModuleKind.CommonJS
        toCommonJs: module === 1,
        keepsImport: (file) => formatWritten(module, file) === "es",
        mapped: options.paths !== undefined || options.moduleSuffixes !== undefined,
      },
      (file) => program.getSourceFileMetadata(file)?.packageJsonType,
    )
    const running = program.getSourceFileNames().filter((name) => !DECLARATION_FILE.test(name)).flatMap((name) => fetched.get(name) ?? program.getSourceFile(name) ?? [])
    const silenced = partitioned.errors.length > 0 ? [] : silencedErrors(sourceFiles, inMemory, tsconfig, repoRoot)
    if (silenced.length > 0) for (const { fileName } of sourceFiles) importsOf(fileName)
    const ranInto = ranIntoErrors(silenced, program, tsconfig, repoRoot)
    const { compiled: isEsModule, asWritten } = esModules(program)
    const unread = partitioned.errors.length > 0 ? [] : sourceFiles.filter((file) => !file.isDeclarationFile).flatMap((file) => unreadSyntaxErrors(file, isEsModule(file), asWritten(file), program, tsconfig, repoRoot))
    const { verbatimModuleSyntax: isVerbatim = false, isolatedModules = false, preserveConstEnums = false } = options as { readonly verbatimModuleSyntax?: boolean; readonly isolatedModules?: boolean; readonly preserveConstEnums?: boolean }
    const unlinked = partitioned.errors.length > 0 ? [] : unlinkedNames({ files: sourceFiles.filter((file) => !file.isDeclarationFile), importsOf, isEsModule, isVerbatim, keepsConstEnums: isVerbatim || isolatedModules || preserveConstEnums }, adapter)
    const refused: ReadonlyArray<ProjectError> = [
      ...outsideError,
      ...strictErrors,
      ...optionErrors(options, tsconfig, repoRoot),
      ...javaScriptErrors,
      ...uncheckedSources,
      ...twoPathErrors(program, tsconfig, repoRoot, realPath),
      ...problems.map((problem) => referenceError(problem, program, tsconfig, repoRoot)),
      ...findings.filter(({ differs }) => differs).map((finding) => finding.attribute === undefined ? otherFileError(finding, shown, program, tsconfig, repoRoot) : attributeError(finding, finding.attribute, program, tsconfig, repoRoot)),
      ...sharedNames(running, adapter).map((name) => sharedNameError(name, shown, program, tsconfig, repoRoot)),
      // What TypeScript reports is refused with its own words.
      ...(partitioned.errors.length > 0 ? [] : declaredTwice(sourceFiles.filter((file) => !file.isDeclarationFile), adapter).map((name) => declaredTwiceError(name, program, tsconfig, repoRoot))),
      ...ranInto,
      // A file with an error that is silenced says that one alone.
      ...[...unread, ...unlinked.map((name) => unlinkedNameError(name, program, tsconfig, repoRoot))].filter(({ span }) => !ranInto.some((error) => error.span.file === span.file)),
      ...partitioned.errors.map((diagnostic) => notBuiltError(errorFromTypeScript(diagnostic, program, repoRoot, tsconfig), diagnostic, notBuilt, repoRoot)),
    ]
    // A file that is refused already needs no second error, and TypeScript's own errors come alone.
    const refusedFiles = new Set(refused.map(({ span }) => span.file))
    const asked = partitioned.errors.length > 0 ? [] : sourceFiles.filter((file) => !file.isDeclarationFile && !file.fileName.endsWith(".json") && !refusedFiles.has(shown(file.fileName)))
    const unreadable = unreadByNode({
      tsconfigs: [tsconfig, ...projects.map((project) => project.tsconfig)],
      files: asked.map((file) => {
        const own = asWritten(file)
        return { file: file.fileName, isEsModule: isEsModule(file), ...(own === undefined ? {} : { asWritten: own }) }
      }),
      // JsxEmit.Preserve, JsxEmit.ReactNative
      keepsJsx: [1, 2].includes((options as { readonly jsx?: number }).jsx ?? 0),
      // The options of another project are not read here.
    }, projects.length > 0 ? undefined : writtenFrom(program, sourceFiles)).map((found) => unreadByNodeError(found, fetched.get(found.file)!, program, tsconfig, repoRoot))
    const loaded: LoadedProject = {
      program,
      adapter,
      sourceFiles,
      errors: [...refused, ...unreadable],
      advisory: partitioned.advisory.map((diagnostic) =>
        advisoryFromTypeScript(diagnostic, program, repoRoot, tsconfig),
      ),
      filesNote: filesNote(findings, unloadedFiles(sourceFiles.filter((file) => !file.isDeclarationFile), module, shown), shown),
      scripts: scriptFiles(running, adapter, shown),
      silenced,
      importsOf,
      options,
      timings: { programOpenMs, diagnosticsMs },
    }
    return use(loaded)
  }, inMemory === undefined ? undefined : new Map([inMemory]))
}
