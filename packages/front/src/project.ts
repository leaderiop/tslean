import { pushAll } from "@ts-lean/tsir"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { basename, dirname, relative, resolve } from "node:path"
import type { Diagnostic, SourceSpan } from "@ts-lean/tsir"

import { MAX_SYNTAX_DEPTH, firstTooDeep } from "./nesting.ts"
import { relativeToRoot } from "./span.ts"
import {
  DiagnosticCategory,
  withApi,
  type CheckerAdapter,
  type CompilerOptions,
  type Program,
  type SourceFile,
  type TypeScriptDiagnostic,
} from "./tsapi.ts"

export interface ProjectInput {
  readonly tsconfig: string
  readonly repoRoot: string
}

export interface ProjectError extends Diagnostic {
  readonly code: "TSL-E001" | "TSL-E002" | "TSL-E003" | "TSL-E005" | "TSL-E006" | "TSL-E007"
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
  readonly options: CompilerOptions
  readonly timings: ProjectTimings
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

/** TSL-E007 at the tsconfig (ADR-EL-006 clause (b), T-P6-04): `allowJs` is on and `checkJs` is not, so the checker
 * reports no error in a JavaScript source and its types are not evidence. Refused like a strict-family flag that is
 * off: the configuration, never a per-declaration pass, so no JavaScript declaration the checker did not check is
 * ever extracted. */
function javaScriptCheckErrors(options: CompilerOptions, tsconfig: string, repoRoot: string): ReadonlyArray<ProjectError> {
  if (options.allowJs !== true || options.checkJs === true) return []
  return [{
    code: "TSL-E007",
    category: "error",
    message: "JavaScript sources are not type-checked: allowJs is on and checkJs is off, so the checker reports no error in a JavaScript file and its types are not evidence.",
    span: configSpan(tsconfig, repoRoot),
    hint: CHECK_JS_HINT,
  }]
}

const CHECK_JS_HINT = 'Set "checkJs": true in tsconfig.json and fix what it reports, or remove "allowJs".'

/** At most this many offending files are named in the TSL-E005 message (the rest are counted). */
const NAMED_OUTSIDE_FILES = 5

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
  const shown = outside.slice(0, NAMED_OUTSIDE_FILES).map((file) =>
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

  return withApi(repoRoot, (session) => {
    const openStarted = performance.now()
    const opened = session.openProject(tsconfig)
    if (opened === undefined) {
      throw new ProjectRefusal({
        code: "TSL-E003",
        category: "error",
        message: `Invalid TypeScript project configuration: TypeScript did not open ${fromRootParent(tsconfig, repoRoot)}`,
        span: configSpan(tsconfig, repoRoot),
        hint: "Pass an existing, valid tsconfig.json file.",
      })
    }
    const programOpenMs = performance.now() - openStarted
    const { program, adapter } = opened
    const options = program.getCompilerOptions()
    const sourceFiles = program.getSourceFileNames()
      .map((fileName) => program.getSourceFile(fileName))
      .filter((file): file is SourceFile =>
        file !== undefined &&
        !program.isSourceFileFromExternalLibrary(file) &&
        !program.isSourceFileDefaultLibrary(file),
      )

    // Before the checker or any pass reads a source: a source nested past the bound overflows the stack of every
    // recursive pass and takes the native checker cubic time (T-CHK-16), so the project is refused here, located.
    const tooDeep = sourceFiles.flatMap((file) => {
      if (relativeToRoot(slash(file.fileName), slash(repoRoot)) === undefined) return []
      const found = firstTooDeep(file, repoRoot)
      return found === undefined ? [] : [found]
    })
    if (tooDeep.length > 0) throw new ProjectRefusal(nestingRefusal(tooDeep))

    const diagnosticsStarted = performance.now()
    const partitioned = partitionDiagnostics(collectProjectDiagnostics(program, sourceFiles))
    const diagnosticsMs = performance.now() - diagnosticsStarted
    const outside = outsideRootFiles(sourceFiles, opened.rootFiles, repoRoot)
    const outsideError = outside.length === 0 ? [] : [outsideRootError(outside, tsconfig, repoRoot)]
    const strictErrors = strictOptionErrors(options, tsconfig, repoRoot)
    const javaScriptErrors = javaScriptCheckErrors(options, tsconfig, repoRoot)
    const loaded: LoadedProject = {
      program,
      adapter,
      sourceFiles,
      errors: [
        ...outsideError,
        ...strictErrors,
        ...javaScriptErrors,
        ...partitioned.errors.map((diagnostic) => errorFromTypeScript(diagnostic, program, repoRoot, tsconfig)),
      ],
      advisory: partitioned.advisory.map((diagnostic) =>
        advisoryFromTypeScript(diagnostic, program, repoRoot, tsconfig),
      ),
      options,
      timings: { programOpenMs, diagnosticsMs },
    }
    return use(loaded)
  })
}
