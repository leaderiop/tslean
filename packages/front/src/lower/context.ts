import type { Assumption, AssumptionId, DeclId, Diagnostic, LocalId, SourceSpan, TsirType } from "@ts-lean/tsir"
import { SymbolFlags, SyntaxKind } from "../tsapi.ts"
import type { Checker, Node, Program, SourceFile } from "../tsapi.ts"
import { unalias } from "../origin.ts"
import type { LibraryRegistry } from "../registry/index.ts"
import type { MonoInstance, MonoPlan } from "../mono.ts"
import type { TypeMapContext } from "../types.ts"
import { spanOf } from "../span.ts"
import { refuse, type DiagnosticCode } from "../diagnostics.ts"

/** Everything the expression lowering needs per run: the live checker and
 * program (origin resolution), the source file being lowered (diagnostic
 * spans), the repository root, the local scope map (`name → LocalId`, filled
 * by the statement lowering), the collected declaration ids (module-level
 * `var` references, resolved by symbol identity), the diagnostics and assumption sinks, the library
 * registry, the shared type-mapper context, and the assumption counter. */
export interface LowerContext {
  readonly checker: Checker
  readonly program: Program
  readonly sf: SourceFile
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
  /** Local scope: parameter and variable names bound inside the lowered
   * function. Module-level declarations are NOT here; they resolve through
   * `resolveModuleDecl` to declaration references. */
  readonly scope: Map<string, LocalId>
  /** The ids of every collected module-level declaration of the program. A
   * reference resolves to one of them through the checker's symbol, never
   * through the identifier's text (two modules may export the same name). */
  readonly declIds: ReadonlySet<DeclId>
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
  /** True while the lowered function mentions its own name in its body (direct
   * recursion). Read-only-array callback methods are interpreted (the monadic
   * facade, whose `partial_fixpoint` monotonicity is proven) only there, where a
   * recursive call inside the callback needs it; elsewhere the pre-existing
   * opaque external stays, so the proofs written against it are unchanged
   * (T-P0-29; re-basing them is T-P2-22). */
  recursiveDecl?: { value: boolean }
  /** Monomorphization plan (T-P0-19): the instances per generic
   * declaration, the instance each call site resolves to, and the names of
   * instance-backed generics. Absent when the module has no generics. */
  readonly mono?: MonoPlan | undefined
}

/** The id of a module-level value declaration: `v:<repo-relative file>#<name>`. */
export function valueDeclId(repoRoot: string, fileName: string, name: string): DeclId {
  const root = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  const rel = fileName.startsWith(root) ? fileName.slice(root.length) : fileName
  return `v:${rel}#${name}` as DeclId
}

/** The collected module-level declaration a reference names, by SYMBOL
 * identity: the checker's symbol at the reference, followed through imports,
 * aliases and re-exports to the declaration, mapped to that declaration's id.
 * `undefined` when the reference is not a module-level declaration of the
 * program (a local, a library value, a declaration of an unlowered file); the
 * caller then falls back to the local scope or refuses. `shorthand` is the
 * `{ name }` property when the reference is a shorthand property value: the
 * symbol at its name is the property, the value's is another one. */
export function resolveModuleDecl(ctx: LowerContext, node: Node, shorthand?: Node): DeclId | undefined {
  const id = moduleDeclId(ctx, node, shorthand)
  return id !== undefined && ctx.declIds.has(id) ? id : undefined
}

/** The id of the module-level declaration a reference names, collected or not
 * (a generic whose every use goes through an instance is not collected, and a
 * bare reference to it is a distinct refusal). */
export function moduleDeclId(ctx: LowerContext, node: Node, shorthand?: Node): DeclId | undefined {
  let symbol = shorthand === undefined ? ctx.checker.getSymbolAtLocation(node) : ctx.checker.getShorthandAssignmentValueSymbol(shorthand)
  if (symbol === undefined) return undefined
  if ((symbol.flags & SymbolFlags.Alias) !== 0) symbol = unalias(ctx.checker, symbol)
  const handle = symbol.valueDeclaration ?? symbol.declarations[0]
  const declaration = handle?.resolve()
  if (declaration === undefined) return undefined
  // A module-level declaration is a function declaration directly under the
  // file, or a variable declaration of a variable statement directly under it
  // (the shapes `moduleLevelNames` collects).
  const list = declaration.parent
  const file =
    declaration.kind === SyntaxKind.FunctionDeclaration
      ? list
      : declaration.kind === SyntaxKind.VariableDeclaration
        ? list?.parent?.parent
        : undefined
  if (file === undefined || file.kind !== SyntaxKind.SourceFile) return undefined
  // The declaration's own name, not `symbol.name`: a default export's symbol
  // is named `default`, while `moduleLevelNames` collects `export default
  // function dflt` as `dflt`.
  const name = (declaration as unknown as { name?: { text?: string } }).name?.text ?? symbol.name
  return valueDeclId(ctx.repoRoot, (file as SourceFile).fileName, name)
}

/** Build a lowering context. `declIds` holds the collected module-level
 * declaration ids so references can point at declarations. */
export function makeLowerContext(inputs: {
  checker: Checker
  program: Program
  sf: SourceFile
  sourceFiles: readonly SourceFile[]
  repoRoot: string
  declIds: ReadonlySet<DeclId>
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
    declIds: inputs.declIds,
    diagnostics: inputs.diagnostics,
    assumptions: inputs.assumptions,
    registry: inputs.registry,
    types: inputs.types,
    assumeCounter: { n: 0 },
    genDepth: { value: 0 },
    recursiveDecl: { value: false },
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

/** A parameter with a default value (`(a: T = d)`) is refused, never lowered
 * with the initializer dropped: `f(undefined)` and `f()` select the default in
 * JavaScript, the Lean parameter would take the caller's `undefined` (an
 * option's `none`, or `null` for a `T | null` parameter) as the value (TSL-E230,
 * T-P0-37). */
export function refuseDefaultParameter(ctx: LowerContext, node: Node, name: string): Diagnostic {
  return refuseExpr(ctx, "TSL-E230", node, `parameter \`${name}\` has a default value: the initializer is not modelled, so an omitted or \`undefined\` argument would not select it`)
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
