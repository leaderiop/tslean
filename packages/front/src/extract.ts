/** Public extraction entry: a tsconfig path in, a validated TSIR program out.
 *
 * The per-declaration census outcomes ride alongside the program so
 * TSL-C1-style counts and refusal codes stay observable. The effect
 * summaries are refined to a call-graph fixpoint and every trust point
 * (`@ts-ignore`/`@ts-expect-error` comments, `any` values, number inputs,
 * casts, non-null assertions) is an explicit assumption (T-P0-10, TSL-S4). */
import { writeFileSync } from "node:fs"
import type { DiagnosticCode } from "./diagnostics.ts"
import type { Assumption, Diagnostic, SourceSpan, TsirProgram } from "@ts-lean/tsir"
import type { LoadedProject } from "./project.ts"
import { extractProgram as extractProgramInternal } from "./lower/module.ts"
import { libraryRegistry, type LibraryRegistry } from "./registry/index.ts"
import { refineMutationEffects, refineThrowEffects } from "./effects.ts"
import { analyzeThrownTypes, applyThrownTypes } from "./throws.ts"
import { numberInputAssumption, scanAnyTypedValues, scanTsIgnoreComments } from "./trust.ts"

export { refineMutationEffects, refineThrowEffects } from "./effects.ts"
export { numberInputAssumption, scanAnyTypedValues, scanTsIgnoreComments } from "./trust.ts"
export type { ExtractOptions } from "./lower/module.ts"

export interface NumberInputPolicy {
  /** perFunction (default): one `numberInput` assumption per function that
   * has a `number` parameter. off: no number-input assumptions. */
  readonly mode: "perFunction" | "off"
}

export interface DeclarationOutcome {
  readonly decl: string
  readonly status: "extracted" | "refused" | "reexport" | "typeOnly"
  readonly codes: readonly DiagnosticCode[]
  /** Span of the top-level statement the outcome came from (T-P2-08): the
   * only place a refused declaration or a type-only declaration is located,
   * because neither becomes a TSIR node with a span. */
  readonly span?: SourceSpan
}

export interface ExtractResult {
  readonly program: TsirProgram
  readonly outcomes: readonly DeclarationOutcome[]
}

export interface FrontExtractOptions {
  readonly repoRoot: string
  readonly numberInputs?: NumberInputPolicy
  /** Census support (T-P0-13/T-P1-14): lower only the module at this
   * repo-relative path (the project still opens whole, so cross-file
   * symbols resolve). The wrapper MUST forward this — a rewrite once
   * dropped it and every census worker lowered its whole import closure. */
  readonly onlyModule?: string
  /** Census support: observed once the project is open, before lowering
   * (the census reads checker advisories off it). */
  readonly onLoaded?: (project: LoadedProject) => void
  /** TEST ONLY (T-P0-47): keep the declarations TSL-E313/TSL-E314 refuse, for the
   * ownership-pass tests. See `ExtractOptions.keepReceiverMutation`. */
  readonly keepReceiverMutation?: boolean
}

export async function extractProgram(
  tsconfigPath: string,
  options: FrontExtractOptions,
): Promise<ExtractResult> {
  const policy = options.numberInputs ?? { mode: "perFunction" as const }
  const registry = await libraryRegistry
  return extractProgramInternal(tsconfigPath, {
    repoRoot: options.repoRoot,
    // Census plumbing (T-P0-13): the per-file workers restrict lowering to
    // their assigned module and read checker advisories off the loaded
    // project. DROPPED once by a wrapper rewrite (T-PS-02 merge) — every
    // census worker then lowered its whole import closure and the panic
    // attribution was wrong; hardening.test.ts pins the forwarding.
    onlyModule: options.onlyModule,
    onLoaded: options.onLoaded,
    keepReceiverMutation: options.keepReceiverMutation === true,
    annotate: (program, project) => {
      refineThrowEffects(program)
      // Parameter mutation through callees (T-P0-40): one program-wide fixpoint.
      refineMutationEffects(program)
      const analysis = analyzeThrownTypes(program, registry)
      const { refused } = applyThrownTypes(program, analysis)
      const mutableDiagnostics = program.diagnostics as unknown as Diagnostic[]
      for (const r of refused) {
        mutableDiagnostics.push({
          code: r.code,
          category: "error",
          message: r.message,
          span: { file: r.decl.split("#")[0] ?? r.decl, start: 0, end: 0, line: 1, column: 1 },
        })
      }
      annotateTrust(program, project, options.repoRoot, policy)
    },
  })
}

/** Attach trust assumptions per module: ts-ignore comment scans, `any`-typed
 * values, and the number-input policy for functions with `number` params. */
function annotateTrust(
  program: TsirProgram,
  project: LoadedProject,
  repoRoot: string,
  policy: NumberInputPolicy,
): void {
  const filesByPath = new Map(project.sourceFiles.map((file) => [relPathOf(repoRoot, file.fileName), file]))
  for (const module of program.modules) {
    const file = filesByPath.get(module.path)
    if (file === undefined) continue
    const trust: Assumption[] = [
      ...scanTsIgnoreComments(file, project.checker, repoRoot),
      ...scanAnyTypedValues(file, project.checker, repoRoot),
    ]
    for (const fn of module.functions) {
      const numberInput = numberInputAssumption(
        fn.name,
        fn.params.map((p) => p.type),
        fn.span,
        policy,
      )
      if (numberInput !== null) trust.push(numberInput)
    }
    ;(module.assumptions as unknown as Assumption[]).push(...trust)
  }
}

function relPathOf(repoRoot: string, fileName: string): string {
  const root = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  return fileName.startsWith(root) ? fileName.slice(root.length) : fileName
}
