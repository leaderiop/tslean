// Type surface of scripts/check-assumptions.mjs for workspace typecheck
// imports (the engine itself is plain ESM JavaScript run by Node).

export interface AssumptionOccurrence {
  readonly file: string
  readonly line: number
  readonly kind: "cast" | "nonNull" | "any" | "tsIgnore" | "external"
  readonly detail: string
  readonly pos?: number
}

/** Parser-only syntactic scan of one TS7 SourceFile handle. */
export function scanSourceFile(
  sourceFile: { readonly text: string },
  fileName: string,
): AssumptionOccurrence[]

/** Structural type of the TSIR program slice the lint consumes. */
export interface LintProgramInput {
  readonly modules: ReadonlyArray<{
    readonly path: string
    readonly types: ReadonlyArray<{ readonly span?: { readonly start: number; readonly end: number } }>
    readonly functions: ReadonlyArray<{ readonly span: { readonly start: number; readonly end: number } }>
    readonly constants: ReadonlyArray<{ readonly span: { readonly start: number; readonly end: number } }>
    readonly externals: ReadonlyArray<{ readonly span: { readonly start: number; readonly end: number } }>
    readonly assumptions: ReadonlyArray<{ readonly k: string; readonly span: { readonly file: string; readonly line: number } }>
  }>
}

/** Lint TSIR assumptions against independent syntactic scans; returns the
 * undeclared occurrences (empty = the gate passes). */
export function lintProgram(
  program: {
    readonly modules: ReadonlyArray<{
      readonly path: string
      readonly types: ReadonlyArray<{ readonly span?: { readonly start: number; readonly end: number } }>
      readonly functions: ReadonlyArray<{ readonly span: { readonly start: number; readonly end: number } }>
      readonly constants: ReadonlyArray<{ readonly span: { readonly start: number; readonly end: number } }>
      readonly externals: ReadonlyArray<{ readonly span: { readonly start: number; readonly end: number } }>
      readonly assumptions: ReadonlyArray<{ readonly k: string; readonly span: { readonly file: string; readonly line: number } }>
    }>
  },
  scan: (modulePath: string) => AssumptionOccurrence[],
): AssumptionOccurrence[]

/** The scan of a module by its path, from the sources that were read again; throws for a module that is not among them. */
export function scanOf(
  sources: ReadonlyMap<string, { readonly text: string }>,
  repoRoot: string,
  seen?: { occurrences: number },
): (modulePath: string) => AssumptionOccurrence[]

/** Extract the fixtures corpus, lint it, print a summary; 0 clean, 1 on violations. */
export function main(): Promise<number>
