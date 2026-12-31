import { isUnknownType } from "@ts-lean/tsir"
import type { Assumption, AssumptionId, DeclId, Diagnostic, LocalId, SourceSpan, TsirType } from "@ts-lean/tsir"
import { certain, SyntaxKind } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SignatureRef, SourceFile, SymbolRef } from "../tsapi.ts"
import type { LibraryRegistry } from "../registry/index.ts"
import type { MonoPlan } from "../mono.ts"
import type { TypeMapContext } from "../types.ts"
import { spanOf } from "../span.ts"
import { refuse, type DiagnosticCode } from "../diagnostics.ts"
import type { Lowered } from "./expr/lowered.ts"
import type { LoweredStatements } from "./lowered-statements.ts"

/** Everything the expression lowering needs per run: the live checker and
 * program (origin resolution), the source file being lowered (diagnostic
 * spans), the repository root, the lexical local scope (`locals`, keyed by the
 * checker's symbol of each binding), the collected declaration ids (module-level
 * `var` references, resolved by symbol identity), the diagnostics and assumption sinks, the library
 * registry, the shared type-mapper context, and the assumption counter. */
export interface LowerContext {
  /** The checker adapter (ADR-EL-003): every checker query of a migrated file goes through it. */
  readonly adapter: CheckerAdapter
  readonly program: Program
  readonly sf: SourceFile
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
  /** The lexical local scope (T-P0-54): the checker symbol id of every local
   * binding (parameter, `const`/`let`, loop or catch binding, lambda
   * parameter) whose TSIR scope encloses the node being lowered, mapped to its
   * `LocalId`. A reference is a local exactly when the checker's symbol at it
   * is one of these (`localOf`), never when its spelling matches a name seen
   * before: a name table outlived the function that declared it, and an
   * ambient value (`.d.ts`, a host global) named like an earlier function's
   * parameter lowered to that parameter. Entries are added by `bindLocal` and
   * removed on scope exit by `withLocalScope`; between two top-level
   * declarations the map is empty (checked by the module lowering).
   * Module-level declarations are NOT here; they resolve through
   * `resolveModuleDecl` to declaration references. */
  readonly locals: Map<number, LocalId>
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
  /** Monomorphization plan (T-P0-19): the instances per generic
   * declaration, the instance each call site resolves to, and the names of
   * instance-backed generics. Absent when the module has no generics. */
  readonly mono?: MonoPlan | undefined
  /** TEST ONLY (T-P0-47): do not refuse receiver-mutating calls or interior assignments (TSL-E313, TSL-E314). */
  readonly keepReceiverMutation?: boolean | undefined
  /** TEST ONLY (T-P5-02): do not withhold Effect computations (TSL-E400). */
  readonly keepEffectComputations?: boolean | undefined
  /** The lowering of the other kinds of parts. */
  readonly lowerers: Lowerers
}

/** How the parts of a declaration are lowered, for the module that meets a part of another kind. A lambda holds statements, statements hold
 * expressions, and a construct of a library adapter holds both: each asks the context, so that no two modules import each other
 * (T-P6-371). There is one table, `lowerers.ts#LOWERERS`. */
export interface Lowerers {
  readonly expr: (ctx: LowerContext, node: Node) => Lowered
  /** The body of a function, a lambda or a generator. */
  readonly body: (ctx: LowerContext, body: Node) => LoweredStatements
}

/** The lowering of an expression node (`expr/lower.ts#lowerExprKind`): a typed TSIR expression, or a refusal it has recorded. */
export function lowerExpr(ctx: LowerContext, node: Node): Lowered {
  return ctx.lowerers.expr(ctx, node)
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

/** The symbol that a reference names, through imports and aliases, and its declaration. */
function declarationNamed(ctx: LowerContext, node: Node, shorthand: Node | undefined): { readonly symbol: SymbolRef; readonly declaration: Node | undefined } | undefined {
  const at = shorthand === undefined ? certain(() => ctx.adapter.symbolAt(node)) : certain(() => ctx.adapter.shorthandValueSymbol(shorthand))
  if (at === undefined) return undefined
  const symbol = certain(() => ctx.adapter.canonicalSymbol(at))
  return { symbol, declaration: certain(() => ctx.adapter.primaryDeclaration(symbol)) }
}

/** The initializer of a `const` that is a function of the module: an arrow or a function expression (T-P0-08). */
export function functionInitializer(declaration: Node | undefined): Node | undefined {
  if (declaration?.kind !== SyntaxKind.VariableDeclaration) return undefined
  const { initializer } = declaration as unknown as { readonly initializer?: Node }
  return initializer?.kind === SyntaxKind.ArrowFunction || initializer?.kind === SyntaxKind.FunctionExpression ? initializer : undefined
}

/** A reference to a module-level declaration names a function of the module, which is there whatever type its constant is declared at. */
export const namesFunction = (ctx: LowerContext, node: Node, shorthand?: Node): boolean => functionInitializer(declarationNamed(ctx, node, shorthand)?.declaration) !== undefined

/** The id of the module-level declaration a reference names, collected or not
 * (a generic whose every use goes through an instance is not collected, and a
 * bare reference to it is a distinct refusal). */
export function moduleDeclId(ctx: LowerContext, node: Node, shorthand?: Node): DeclId | undefined {
  const { symbol, declaration } = declarationNamed(ctx, node, shorthand) ?? {}
  if (symbol === undefined || declaration === undefined) return undefined
  // A module-level declaration is a function declaration directly under the
  // file, or a variable declaration of a variable statement directly under it
  // (the shapes `moduleLevelNames` collects).
  const parentOf = (node: Node | undefined): Node | undefined => (node === undefined ? undefined : certain(() => ctx.adapter.parentOf(node)))
  const list = parentOf(declaration)
  const file =
    declaration.kind === SyntaxKind.FunctionDeclaration
      ? list
      : declaration.kind === SyntaxKind.VariableDeclaration
        ? parentOf(parentOf(list))
        : undefined
  if (file === undefined || file.kind !== SyntaxKind.SourceFile) return undefined
  // The declaration's own name, not `symbol.name`: a default export's symbol
  // is named `default`, while `moduleLevelNames` collects `export default
  // function dflt` as `dflt`.
  // The first signature of an overload set may have no name where its implementation has one (T-P6-669).
  const view = (one: Node | undefined) => one as unknown as { readonly name?: { readonly text?: string }; readonly body?: Node } | undefined
  const implementation = () => view(certain(() => ctx.adapter.declarationsOf(symbol)).find((one) => view(one)?.body !== undefined))
  const name = (view(declaration)?.name ?? implementation()?.name)?.text ?? ctx.adapter.symbolName(symbol)
  return valueDeclId(ctx.repoRoot, (file as SourceFile).fileName, name)
}

/** ADR-EL-006 clause (e) (T-P6-27): which checker types the two compiler flags outside the strict family make evidence.
 * `indexReads` is `noUncheckedIndexedAccess`: with it off the checker types an index read `xs[i]` as the element, where
 * JavaScript reads `undefined` out of range. `optionalPresence` is `exactOptionalPropertyTypes`: with it off an optional
 * property `k?: T` may be present with the value `undefined`, so its type does not tell a present key from an absent
 * one. A flag that is off is never an assumption: each construct that would rest on the weakened type is lowered from
 * the model or refused at its site (`TSL-E246`). */
export interface FlagEvidence {
  readonly indexReads: boolean
  readonly optionalPresence: boolean
}

const flagEvidenceByProgram = new WeakMap<object, FlagEvidence>()

/** The {@link FlagEvidence} of the context's program, read once per program from the options the checker runs with. */
export function flagEvidence(ctx: LowerContext): FlagEvidence {
  const key = ctx.program as unknown as object
  const known = flagEvidenceByProgram.get(key)
  if (known !== undefined) return known
  const options = ctx.program.getCompilerOptions()
  const evidence: FlagEvidence = {
    indexReads: options.noUncheckedIndexedAccess === true,
    optionalPresence: options.exactOptionalPropertyTypes === true,
  }
  flagEvidenceByProgram.set(key, evidence)
  return evidence
}

/** Build a lowering context. A caller outside the lowering takes `lowerers.ts#makeLowerContext`, which knows the lowerers. `declIds` holds the collected module-level
 * declaration ids so references can point at declarations. */
export function newLowerContext(inputs: {
  adapter: CheckerAdapter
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
  keepReceiverMutation?: boolean
  keepEffectComputations?: boolean
}, lowerers: Lowerers): LowerContext {
  return {
    adapter: inputs.adapter,
    program: inputs.program,
    sf: inputs.sf,
    sourceFiles: inputs.sourceFiles,
    repoRoot: inputs.repoRoot,
    locals: new Map<number, LocalId>(),
    declIds: inputs.declIds,
    diagnostics: inputs.diagnostics,
    assumptions: inputs.assumptions,
    registry: inputs.registry,
    types: inputs.types,
    assumeCounter: { n: 0 },
    genDepth: { value: 0 },
    mono: inputs.mono,
    keepReceiverMutation: inputs.keepReceiverMutation === true,
    keepEffectComputations: inputs.keepEffectComputations === true,
    lowerers,
  }
}

/** Bind a local declared at `nameNode` (a parameter's or a variable's name)
 * in the current lexical scope, and return its id. The id is unique among the
 * bindings of the declaration being lowered (`l:<name>`, then `l:<name>#2`,
 * `l:<name>#3`… in lowering order; `#` is not an identifier character, so no
 * source name spells a numbered id), and the binding is keyed by the checker's
 * symbol of the declaration: a reference resolves to exactly the binding its
 * symbol names (`localOf`), whatever other binding of that name is in scope.
 * A name with no symbol (a binding pattern) binds nothing: a reference to one
 * of its elements does not resolve (TSL-E213). */
export function bindLocal(ctx: LowerContext, nameNode: Node, name: string): LocalId {
  const id = freshLocalId(ctx, name)
  const symbol = certain(() => ctx.adapter.symbolAt(nameNode))
  if (symbol !== undefined) ctx.locals.set(ctx.adapter.symbolId(symbol), id)
  return id
}

/** Every `LocalId` issued in the declaration being lowered (T-P0-58,
 * EL-COMP-005 §5.1), per context: a binding takes `l:<name>` when no earlier
 * binding of the declaration has it, else `l:<name>#<k>` with the least free
 * `k ≥ 2`. One id per binding, never per name: a block's `const x` shadowing
 * an outer `x` used to share its id, and a bare block, spliced into its parent
 * list, then outlived its scope (`bareConst(3)` was 6 in Lean, 5 in Node).
 * Cleared by `beginDeclaration` at every top-level declaration and function
 * instance. Kept off `LowerContext` like the label state of `stmt.ts`. */
const issuedIds = new WeakMap<LowerContext, Set<string>>()

function issued(ctx: LowerContext): Set<string> {
  let ids = issuedIds.get(ctx)
  if (ids === undefined) {
    ids = new Set()
    issuedIds.set(ctx, ids)
  }
  return ids
}

/** The next unissued id for a binding of `name` in the current declaration. */
function freshLocalId(ctx: LowerContext, name: string): LocalId {
  const ids = issued(ctx)
  let id: LocalId = `l:${name}`
  for (let k = 2; ids.has(id); k++) id = `l:${name}#${k}`
  ids.add(id)
  return id
}

/** Issue the id of a local the lowering synthesizes, with no source
 * declaration and no symbol (T-P0-61: the temp that holds the value of an
 * update hoisted out of a value position). The id is `l:<base>'`, numbered like
 * any binding (`l:<base>'#2`, …): `'` is not a JavaScript identifier
 * character, so no source binding's id contains it, and a `'` in a local id
 * tells a synthesized local from a source one (`stmt.ts` `isSynthesized`).
 * Like any binding it is named apart from the visible ones in Lean
 * (`scoped-names.ts`), and a module declaration is referenced by its qualified
 * name, so it captures no reference either way. */
export function freshSynthesizedLocal(ctx: LowerContext, base: string): LocalId {
  return freshLocalId(ctx, `${base}'`)
}

/** Reserve an id the lowering binds without a source declaration (a method's
 * `l:self`), so no source binding of that name takes it. */
export function reserveLocalId(ctx: LowerContext, id: LocalId): void {
  const ids = issued(ctx)
  if (ids.has(id)) bug(`local id ${id} reserved twice in one declaration`)
  ids.add(id)
}

/** Start lowering a new top-level declaration or function instance: local ids
 * are unique per declaration, and numbering restarts. */
export function beginDeclaration(ctx: LowerContext): void {
  if (ctx.locals.size !== 0) bug(`${ctx.locals.size} local binding(s) in scope at the start of a declaration`)
  issued(ctx).clear()
  elementNames.get(ctx)?.clear()
  carrierNames.get(ctx)?.clear()
  textNames.get(ctx)?.clear()
  partNames.get(ctx)?.clear()
}

/** The type `T | undefined` of a value the checker types `T`. */
export type ElementOption = Extract<TsirType, { readonly k: "option" }>

/** The locals of the declaration being lowered that are bound to an index read with `noUncheckedIndexedAccess` off
 * (T-P6-90, ADR-EL-006 clause (e)), each with the type of what it holds, `T | undefined`: the checker types every read of
 * the name `T`. Keyed by `LocalId`, so cleared with the issued ids. */
const elementNames = new WeakMap<LowerContext, Map<string, ElementOption>>()

/** Record that the local `id` holds an index read of type `held`. */
export function bindElementName(ctx: LowerContext, id: LocalId, held: ElementOption): void {
  let names = elementNames.get(ctx)
  if (names === undefined) {
    names = new Map()
    elementNames.set(ctx, names)
  }
  names.set(id, held)
}

/** The type the local `id` holds when it is bound to an index read ({@link bindElementName}), else `undefined`. */
export function elementNameType(ctx: LowerContext, id: string): ElementOption | undefined {
  return elementNames.get(ctx)?.get(id)
}

/** The locals of the declaration being lowered that hold an `unknown` value, or a list of them, where the checker types the
 * name otherwise (`any`, `any[]`, `{}`), each with the type of what it holds (T-P6-215): the parameter of a callback and the
 * binding of a `for…of` over such a list, and a name bound to a read of one. Keyed as {@link elementNames}. */
const carrierNames = new WeakMap<LowerContext, Map<string, TsirType>>()

/** Is `type` the carrier of an `unknown` value, or a list of `unknown` values (its `arr` payload)? */
export function isCarrierType(type: TsirType): boolean {
  return isUnknownType(type) || (type.k === "array" && isUnknownType(type.elem))
}

/** Record that the local `id` holds `held`, a carrier type ({@link isCarrierType}). */
export function bindCarrierName(ctx: LowerContext, id: LocalId, held: TsirType): void {
  let names = carrierNames.get(ctx)
  if (names === undefined) {
    names = new Map()
    carrierNames.set(ctx, names)
  }
  names.set(id, held)
}

/** What the local `id` holds when it is one of {@link carrierNames}, else `undefined`. */
export function carrierNameType(ctx: LowerContext, id: string): TsirType | undefined {
  return carrierNames.get(ctx)?.get(id)
}

/** The locals of the declaration being lowered that hold a list a match array gave (`const rest = m.slice(1)`, T-P6-356), which the checker types
 * `string[]`. Keyed as {@link elementNames}. */
const textNames = new WeakMap<LowerContext, Set<string>>()

/** Record that the local `id` holds such a list. */
export function bindTextName(ctx: LowerContext, id: LocalId): void {
  const names = textNames.get(ctx)
  if (names === undefined) textNames.set(ctx, new Set([id]))
  else names.add(id)
}

export function isTextName(ctx: LowerContext, id: string): boolean {
  return textNames.get(ctx)?.has(id) === true
}

/** The parameters of callbacks and the bindings of a `for…of` that hold an element of a match array (T-P6-356), which the checker types `string`: a
 * capture that took no part is `undefined`. Keyed as {@link elementNames}. */
const partNames = new WeakMap<LowerContext, Set<string>>()

/** Record that the local `id` holds such an element. */
export function bindPartName(ctx: LowerContext, id: LocalId): void {
  const names = partNames.get(ctx)
  if (names === undefined) partNames.set(ctx, new Set([id]))
  else names.add(id)
}

export function isPartName(ctx: LowerContext, id: string): boolean {
  return partNames.get(ctx)?.has(id) === true
}

/** The local a reference names: the binding in scope whose symbol is the
 * checker's symbol at `node` (at a shorthand property `{ name }`, the value's
 * symbol, not the property's). `undefined` when the reference is not a local
 * in scope, whatever its spelling. */
export function localOf(ctx: LowerContext, node: Node, shorthand?: Node): LocalId | undefined {
  const symbol = shorthand === undefined ? certain(() => ctx.adapter.symbolAt(node)) : certain(() => ctx.adapter.shorthandValueSymbol(shorthand))
  return symbol === undefined ? undefined : ctx.locals.get(ctx.adapter.symbolId(symbol))
}

/** Run `body` in a nested lexical scope: the bindings it adds are removed on
 * exit (normal or not), and the enclosing ones are restored. Every construct
 * whose TSIR child scopes its bindings goes through here: a function body, a
 * lambda, a block, a loop, a catch clause, a switch case, a generator body. */
export function withLocalScope<A>(ctx: LowerContext, body: () => A): A {
  const saved = new Map(ctx.locals)
  try {
    return body()
  } finally {
    ctx.locals.clear()
    for (const [symbol, id] of saved) ctx.locals.set(symbol, id)
  }
}

/** Throw an internal-invariant violation (CONVENTIONS §1): a front-end bug,
 * never a property of the input. */
export function bug(message: string): never {
  throw new Error(`ts-lean internal error: ${message}`)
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

/** A REST parameter typed by a (fixed) tuple (`(...a: [number, string]) => …`) is refused (T-P0-67): the call passes the
 * members as separate arguments, and the lowered function has ONE tuple-typed parameter, a different function (the
 * type mapper refused every such tuple until fixed tuples were admitted, so this refusal keeps that behaviour). */
export function refuseTupleRestParameter(ctx: LowerContext, parameter: Node, name: string): Diagnostic {
  return refuseExpr(ctx, "TSL-E230", parameter, `tuple-typed rest parameter \`...${name}\`: the call passes its members as separate arguments`)
}

/** A REST parameter whose type is neither an array nor a tuple (T-CHK-25; a type the checker admits as a rest type but the
 * mapper does not reduce to a list, e.g. a union of arrays). An ARRAY rest is modelled (the `rest` flag of `tsir/0.6`:
 * the function takes ONE list, a call packs its trailing arguments into it); a tuple rest is refused by
 * `refuseTupleRestParameter`. */
export function refuseOtherRestParameter(ctx: LowerContext, parameter: Node, name: string): Diagnostic {
  return refuseExpr(ctx, "TSL-E230", parameter, `rest parameter \`...${name}\` is neither an array nor a tuple: it has no list to pack the trailing arguments into`)
}

/** A call of a function whose signature has a TUPLE-typed rest parameter (T-P0-67, T-CHK-25): the members are separate
 * arguments of their own types, which the one list the call would pack cannot carry. */
export function refuseTupleRestCall(ctx: LowerContext, callee: Node, name: string): Diagnostic {
  return refuseExpr(ctx, "TSL-E230", callee, `call of \`${name}\`, whose signature has a tuple-typed rest parameter: the call passes the members as separate arguments`)
}

/** The signature `fn` writes itself, which its parameter types and an inferred result are read from. The checker lists a
 * function's own signature as its only call signature, except for the implementation of an overload set (T-P6-93): there it
 * lists the overloads and never the implementation's, so ONE listed signature may be another's. `undefined` when the function
 * has no call signature (a constructor), or has others beside its own (a module augmentation adds an overload to a function
 * that has none): a call may then be typed by a signature the body does not answer for. */
export function ownSignature(ctx: LowerContext, fn: Node): SignatureRef | undefined {
  const type = certain(() => ctx.adapter.typeAt(fn))
  const listed = type === undefined ? [] : certain(() => ctx.adapter.callSignatures(type))
  const own = certain(() => ctx.adapter.signatureOfDeclaration(fn))
  const besideOthers = listed.length > 1 && listed.some((signature) => signature === own)
  return listed.length === 0 || besideOthers ? undefined : own
}
