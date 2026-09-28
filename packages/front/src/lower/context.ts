import type { Assumption, AssumptionId, DeclId, Diagnostic, LocalId, SourceSpan, TsirType } from "@ts-lean/tsir"
import type { Checker, Node, Program, SourceFile } from "../tsapi.ts"
import type { LibraryRegistry } from "../registry/index.ts"
import type { MonoInstance, MonoPlan } from "../mono.ts"
import type { TypeMapContext } from "../types.ts"
import { spanOf } from "../span.ts"
import { refuse, type DiagnosticCode } from "../diagnostics.ts"

/** Everything the expression lowering needs per run: the live checker and
 * program (origin resolution), the source file being lowered (diagnostic
 * spans), the repository root, the local scope map (`name → LocalId`, filled
 * by the statement lowering), the collected declaration names (module-level
 * `var` references), the diagnostics and assumption sinks, the library
 * registry, the shared type-mapper context, and the assumption counter. */
export interface LowerContext {
  readonly checker: Checker
  readonly program: Program
  readonly sf: SourceFile
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
  /** Local scope: parameter and variable names bound inside the lowered
   * function. Module-level declarations are NOT here; they resolve through
   * `declNames` to declaration references. */
  readonly scope: Map<string, LocalId>
  /** Collected module-level declaration names → their TSIR type-decl id. */
  readonly declNames: Map<string, DeclId>
  readonly diagnostics: Diagnostic[]
  readonly assumptions: Assumption[]
  readonly registry: LibraryRegistry
  /** The shared type-mapper context (declaration cache, refusals). */
  readonly types: TypeMapContext
  /** Assumption counter, so ids stay unique within the module. */
  assumeCounter: { n: number }
  /** Generator nesting flag: T-P0-09's generator lowering raises this while
   * an owned `function*` body lowers, so yield statements distinguish owned
   * `yield*` (lowers to yieldStar) from stray yields (E238). */
  genDepth: { value: number }
  /** Monomorphization plan (T-P0-19): the instances per generic
   * declaration, the instance each call site resolves to, and the names of
   * instance-backed generics. Absent when the module has no generics. */
  readonly mono?: MonoPlan | undefined
}

/** Build a lowering context. `declNames` maps the type mapper's collected
 * declaration names to their TSIR type ids so `var` expressions can point at
 * declaration references. */
export function makeLowerContext(inputs: {
  checker: Checker
  program: Program
  sf: SourceFile
  sourceFiles: readonly SourceFile[]
  repoRoot: string
  declNames: ReadonlyMap<string, DeclId>
  diagnostics: Diagnostic[]
  assumptions: Assumption[]
  registry: LibraryRegistry
  types: TypeMapContext
  mono?: MonoPlan
}): LowerContext {
  return {
    checker: inputs.checker,
    program: inputs.program,
    sf: inputs.sf,
    sourceFiles: inputs.sourceFiles,
    repoRoot: inputs.repoRoot,
    scope: new Map<string, LocalId>(),
    declNames: new Map<string, DeclId>(inputs.declNames),
    diagnostics: inputs.diagnostics,
    assumptions: inputs.assumptions,
    registry: inputs.registry,
    types: inputs.types,
    assumeCounter: { n: 0 },
    genDepth: { value: 0 },
    mono: inputs.mono,
  }
}

/** Register (or reuse) a local binding in the scope map. */
export function declareLocal(ctx: LowerContext, name: string): LocalId {
  const existing = ctx.scope.get(name)
  if (existing !== undefined) return existing
  const id: LocalId = `l:${name}`
  ctx.scope.set(name, id)
  return id
}

/** Build the source span of a node inside the lowered file. */
export function spanIn(ctx: LowerContext, node: Node): SourceSpan {
  return spanOf(node, ctx.sf, ctx.repoRoot)
}

/** Record an assumption (`as` casts, `!` non-null assertions) and return its
 * id for the `assumeCast` expression node. */
export function freshAssumption(
  ctx: LowerContext,
  node: Node,
  kind: Assumption["k"],
  note: string,
): AssumptionId {
  ctx.assumeCounter.n += 1
  const id: AssumptionId = `a:${kind}.${ctx.assumeCounter.n}`
  const assumption: Assumption = {
    id,
    k: kind,
    span: spanIn(ctx, node),
    note,
  }
  ctx.assumptions.push(assumption)
  return id
}

/** Build an error-category refusal with a registered `TSL-E2xx` code and
 * record it in the context's diagnostic sink. The returned diagnostic can be
 * used as the lowering result at the refusal site. */
export function refuseExpr(
  ctx: LowerContext,
  code: DiagnosticCode,
  node: Node,
  detail: string,
): Diagnostic {
  const diagnostic = refuse(code, node, ctx.sf, detail, ctx.repoRoot)
  ctx.diagnostics.push(diagnostic)
  return diagnostic
}

/** A type-mapper diagnostic embedded where a `TsirType` belongs. `typeAt`
 * casts `mapType`'s diagnostic result to a type, so an unmappable type
 * (`never[]`, an untagged union) can ride into the IR unnoticed. Anything
 * lowered must be free of these: the front-end refuses, it never emits a
 * diagnostic-shaped type (KPI TSL-S1). Returns the first one, in key order. */
export function findEmbeddedDiagnostic(value: unknown): Diagnostic | undefined {
  if (value === null || typeof value !== "object") return undefined
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findEmbeddedDiagnostic(item)
      if (hit !== undefined) return hit
    }
    return undefined
  }
  const record = value as Record<string, unknown>
  if (record["category"] === "error" && typeof record["code"] === "string" && typeof record["message"] === "string") {
    return record as unknown as Diagnostic
  }
  for (const key of Object.keys(record)) {
    const hit = findEmbeddedDiagnostic(record[key])
    if (hit !== undefined) return hit
  }
  return undefined
}
