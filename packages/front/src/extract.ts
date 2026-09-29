/** Public extraction entry: a tsconfig path in, a validated TSIR program out.
 *
 * The per-declaration census outcomes ride alongside the program so
 * TSL-C1-style counts and refusal codes stay observable. The effect
 * summaries are refined to a call-graph fixpoint and every trust point
 * (`@ts-ignore`/`@ts-expect-error` comments, `any` values, number inputs,
 * casts, non-null assertions) is an explicit assumption (T-P0-10, TSL-S4). */
import { writeFileSync } from "node:fs"
import type { DiagnosticCode } from "./diagnostics.ts"
import type { Assumption, SourceSpan, TsirProgram } from "@ts-lean/tsir"
import type { LoadedProject } from "./project.ts"
import { extractProgram as extractProgramInternal, refuseAfterLowering, type DeclarationOutcome as LoweredOutcome } from "./lower/module.ts"
import type { ExactnessViolation } from "./ownership/exact.ts"
import { attachOwnershipFacts, ownershipFindings } from "./ownership/integrate.ts"
import { realmAssumptions } from "./ownership/realm.ts"
import { libraryRegistry, type LibraryRegistry } from "./registry/index.ts"
import { refineMutationEffects, refineThrowEffects } from "./effects.ts"
import { analyzeThrownTypes, applyThrownTypes } from "./throws.ts"
import { numberInputAssumption, resetTrustAssumptionIds, scanAnyTypedValues, scanTsIgnoreComments } from "./trust.ts"
import { attachSpecAnnotations } from "./specs.ts"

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
  /** R-Exact findings (`TSL-E305`, spec 007 §6) on the extracted program:
   * computed on every extraction, refused only with `enforceExactness`
   * (T-P3-08; the decision to enforce is T-P3-11's human gate). */
  readonly exactnessFindings: readonly ExactnessViolation[]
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
  /** Refuse the R-Exact findings (`TSL-E305`) instead of only reporting them
   * in `exactnessFindings`. Off by default until T-P3-11's human gate decides:
   * enforcing refuses a corpus declaration that is the subject of 25 merged
   * theorems (H-12) (a spread over a parameter-derived record, which JavaScript
   * copies own-property-wise). */
  readonly enforceExactness?: boolean
  /** TEST ONLY (T-P3-08): run the ownership passes but refuse nothing, so the
   * pass unit tests (`ownership-local`, `ownership-params`) analyze the raw
   * lowered IR, which the refusals would otherwise prune. The same pin as
   * `keepReceiverMutation` (`receiver-mutation.test.ts`): no production source
   * sets it. */
  readonly reportOwnershipOnly?: boolean
}

export async function extractProgram(
  tsconfigPath: string,
  options: FrontExtractOptions,
): Promise<ExtractResult> {
  const policy = options.numberInputs ?? { mode: "perFunction" as const }
  const registry = await libraryRegistry
  let exactnessFindings: readonly ExactnessViolation[] = []
  const lowered = await extractProgramInternal(tsconfigPath, {
    repoRoot: options.repoRoot,
    // Census plumbing (T-P0-13): the per-file workers restrict lowering to
    // their assigned module and read checker advisories off the loaded
    // project. DROPPED once by a wrapper rewrite (T-PS-02 merge) — every
    // census worker then lowered its whole import closure and the panic
    // attribution was wrong; hardening.test.ts pins the forwarding.
    onlyModule: options.onlyModule,
    onLoaded: options.onLoaded,
    keepReceiverMutation: options.keepReceiverMutation === true,
    annotate: (program, project, outcomes) => {
      refineThrowEffects(program)
      // Parameter mutation through callees (T-P0-40): one program-wide fixpoint.
      refineMutationEffects(program)
      // Thrown types (T-P0-18): a refused function is removed from its module;
      // its outcome, its users (TSL-E217) and its diagnostic's span go through
      // the same post-lowering refusal as the ownership passes (T-P3-08: the
      // diagnostic used to carry a placeholder span and the outcome stayed
      // `extracted`).
      const spans = new Map(program.modules.flatMap((m) => m.functions.map((fn) => [fn.id as string, fn.span] as const)))
      const analysis = analyzeThrownTypes(program, registry)
      const { refused } = applyThrownTypes(program, analysis)
      refuseAfterLowering(
        program,
        outcomes,
        refused.map((r) => ({ decl: r.decl, code: r.code, message: r.message, ...(spans.has(r.decl) ? { span: spans.get(r.decl) as SourceSpan } : {}) })),
      )
      // The ownership passes (T-P3-08, spec 007): refusing a declaration can
      // change another's verdict (a call site disappears), so to a fixpoint;
      // the set of functions only shrinks.
      // Every round's R-Exact findings are kept (an enforced one refuses its
      // declaration, so the next round no longer sees it).
      const exactness = new Map<string, ExactnessViolation>()
      for (;;) {
        const findings = ownershipFindings(program, { registry, enforceExactness: options.enforceExactness === true })
        for (const f of findings.exactness) exactness.set(`${f.decl}\u0000${f.message}`, f)
        if (findings.refusals.length === 0 || options.reportOwnershipOnly === true) break
        refuseAfterLowering(program, outcomes, findings.refusals)
      }
      exactnessFindings = [...exactness.values()].sort((a, b) => a.decl.localeCompare(b.decl) || a.message.localeCompare(b.message))
      attachOwnershipFacts(program)
      resetTrustAssumptionIds()
      annotateTrust(program, project, options.repoRoot, policy)
      // Spec 007 §10: every report states the realm assumptions verbatim; they
      // ride on every module (T-P3-06 built them, this wires them).
      for (const module of program.modules) {
        const span: SourceSpan = { file: module.path, start: 0, end: 0, line: 1, column: 1 }
        ;(module.assumptions as unknown as Assumption[]).push(...realmAssumptions(span))
      }
    },
  })
  // T-PS-12: `//@ requires` / `//@ ensures` reach TsirFunction.specs (one
  // extra project pass, only when some module carries an annotation).
  return attachSpecAnnotations(
    { ...lowered, outcomes: lowered.outcomes as readonly LoweredOutcome[], exactnessFindings },
    tsconfigPath,
    options.repoRoot,
    registry,
  )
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
