// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { isAbsolute, relative, resolve } from "node:path"
import type { Assumption, Diagnostic, SourceSpan } from "@ts-lean/tsir"

import {
  DiagnosticCategory,
  checkerAdapter,
  withApi,
  type Checker,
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
  readonly code: "TSL-E001" | "TSL-E002" | "TSL-E003"
  readonly typescriptCode?: number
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
  /** @deprecated transitional: removed by T-CHK-07. Use `adapter`. */
  readonly checker: Checker
  /** The checker adapter (ADR-EL-003): valid for the `withProject` callback. */
  readonly adapter: CheckerAdapter
  readonly sourceFiles: ReadonlyArray<SourceFile>
  readonly errors: ReadonlyArray<ProjectError>
  readonly advisory: ReadonlyArray<ProjectAdvisory>
  readonly options: CompilerOptions
  readonly assumptions: ReadonlyArray<Assumption>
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

function repoRelative(path: string, repoRoot: string): string {
  const result = slash(relative(repoRoot, path))
  if (result === "" || result === ".." || result.startsWith("../") || isAbsolute(result)) {
    throw new Error(`ts-lean internal error: project path is outside repository root: ${path}`)
  }
  return result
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
  return {
    file: repoRelative(fileName, repoRoot),
    start,
    end: Math.max(start, diagnostic.end),
    line: (position?.line ?? 0) + 1,
    column: (position?.character ?? 0) + 1,
  }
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
    message: `Ill-typed file: TS${diagnostic.code}: ${messageText(diagnostic)}`,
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
    message: messageText(diagnostic),
    span: positionSpan(diagnostic, program, repoRoot, tsconfig),
  }
}

function configSpan(tsconfig: string, repoRoot: string): SourceSpan {
  return { file: repoRelative(tsconfig, repoRoot), start: 0, end: 0, line: 1, column: 1 }
}

function compilerOptionAssumptions(
  options: CompilerOptions,
  tsconfig: string,
  repoRoot: string,
): ReadonlyArray<Assumption> {
  const span = configSpan(tsconfig, repoRoot)
  const assumptions: Array<Assumption> = []
  for (const option of ["noUncheckedIndexedAccess", "exactOptionalPropertyTypes"] as const) {
    if (options[option] !== true) {
      assumptions.push({
        id: `a:compilerOption:${option}`,
        k: "compilerOption",
        span,
        note: `${option} is not enabled; translated types retain this compiler-option assumption.`,
      })
    }
  }
  return assumptions
}

function strictOptionError(options: CompilerOptions, tsconfig: string, repoRoot: string): ProjectError | undefined {
  if (options.strict === true) return undefined
  return {
    code: "TSL-E002",
    category: "error",
    message: "Required compiler option missing: strict must be enabled.",
    span: configSpan(tsconfig, repoRoot),
    hint: "Enable strict and every required strictness option in tsconfig.json.",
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
    diagnostics.push(...program.getSyntacticDiagnostics(sourceFile.fileName))
    diagnostics.push(...program.getSemanticDiagnostics(sourceFile.fileName))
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

  return withApi(repoRoot, (api) => {
    const openStarted = performance.now()
    const snapshot = api.updateSnapshot({ openProjects: [tsconfig] })
    const project = snapshot.getProject(tsconfig) ?? snapshot.getProjects()[0]
    if (project === undefined) {
      throw new Error(`ts-lean internal error: TypeScript did not open project ${tsconfig}`)
    }
    const programOpenMs = performance.now() - openStarted
    const { program, checker } = project
    const options = program.getCompilerOptions()
    const sourceFiles = program.getSourceFileNames()
      .map((fileName) => program.getSourceFile(fileName))
      .filter((file): file is SourceFile =>
        file !== undefined &&
        !program.isSourceFileFromExternalLibrary(file) &&
        !program.isSourceFileDefaultLibrary(file),
      )

    const diagnosticsStarted = performance.now()
    const partitioned = partitionDiagnostics(collectProjectDiagnostics(program, sourceFiles))
    const diagnosticsMs = performance.now() - diagnosticsStarted
    const strictError = strictOptionError(options, tsconfig, repoRoot)
    const loaded: LoadedProject = {
      program,
      checker,
      adapter: checkerAdapter(checker),
      sourceFiles,
      errors: [
        ...(strictError === undefined ? [] : [strictError]),
        ...partitioned.errors.map((diagnostic) => errorFromTypeScript(diagnostic, program, repoRoot, tsconfig)),
      ],
      advisory: partitioned.advisory.map((diagnostic) =>
        advisoryFromTypeScript(diagnostic, program, repoRoot, tsconfig),
      ),
      options,
      assumptions: compilerOptionAssumptions(options, tsconfig, repoRoot),
      timings: { programOpenMs, diagnosticsMs },
    }
    return use(loaded)
  })
}
