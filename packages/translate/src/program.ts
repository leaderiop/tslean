import { endingAt } from "./defects.ts"
import type { TsirConst, TsirExpr, TsirFunction, TsirModule, TsirStmt, TsirType, TsirTypeDecl, ValueCodec } from "@ts-lean/tsir"
import type { TypeDecls } from "./types.ts"
import type { TranslatorCode } from "./refusal.ts"
import type { FixedDetails } from "./externals.ts"
import { fixedDetails, libraryArgTypes } from "./library-args.ts"
import { localBuilderRebindings } from "./builders.ts"
import { addReaching, findNode, forEachNode, idModule, idName, initialisersIn, mentionedFirst, metAgain, settle, stronglyConnected, typeTable, valueCodec, walkExpr } from "@ts-lean/tsir"
import { externalOperands, formOfValue } from "@ts-lean/tsir/builtins"
import type { CallForm } from "@ts-lean/tsir/builtins"

/** The program reference graph (T-REF-01, D-05 Decision 3).
 *
 * ONE index of the whole program, keyed by declaration id, built once per
 * translation. It answers every "who references what" question the
 * translator asks: the references of a declaration with their edge kinds, the
 * emit order of a module's functions, the functions that throw, the functions
 * that reach an external, each module's external uses, and (once the
 * emission's own refusals are known, {@link ProgramIndex.link}) the
 * program-wide refusals and the imports of every module.
 *
 * This file holds the ONLY enumeration of the ids a TSIR value mentions
 * ({@link walkIds}); every question above is a view of it. No function here
 * matches a declaration by its bare name: a reference is a declaration id, and
 * a callee spelled `l:…` is a local function value, an edge to nothing.
 *
 * A single-module translation is a one-module program (D-05 Decision 2). */

/** How a declaration refers to another:
 *  - `call`: a `call` node's callee;
 *  - `value`: a module declaration read as a value (a `var` whose ref is `v:…`:
 *    a constant, or a function passed on or stored);
 *  - `type`: a `ref` type;
 *  - `object`: an `object` expression's declaration;
 *  - `variant`: a union variant's record;
 *  - `external`: an `extCall`'s external. */
export type EdgeKind = "call" | "value" | "type" | "object" | "variant" | "external"
export interface Reference {
  readonly target: string
  readonly edge: EdgeKind
}
/** The program-wide facts an emission consults for its references to declarations (T-P2-55, T-REF-01): what
 * `DeclarationScope.program` reads. */
export interface ProgramFacts {
  /** Every type declaration of the program, by `t:` id. */
  readonly types: TypeDecls
  /** The declared type of every module constant, by `v:` id. */
  readonly constants: ReadonlyMap<string, TsirType>
  /** The signature of every module function, by `v:` id. */
  readonly functions: ReadonlyMap<string, { readonly params: readonly TsirType[]; readonly result: TsirType }>
  /** The functions (by `v:` id) that throw, closed over calls across modules. */
  readonly throwers: ReadonlySet<string>
  /** The program's `tsl-value/0` codec (D-04): the one place that decides which types have a form. */
  readonly codec: ValueCodec
}

/** A strongly connected component of a module's functions (ids). */
export interface EmitGroup {
  readonly members: readonly string[]
  readonly recursive: boolean
}

/** A declaration the translator refused: the registered code and why. */
export interface DeclRefusal {
  readonly code: TranslatorCode
  readonly detail: string
  /** For a declaration that holds or uses a type that met an error of ours: that type (T-P6-772). */
  readonly because?: string
}

/** One `extCall` of a module's functions or constants. */
export interface ExternalUse {
  readonly ext: string
  readonly args: readonly TsirType[]
  readonly type: TsirType
  readonly receiver?: TsirType
  /** What the call fixes of the details its operands' encodings drop (T-P6-293); absent: nothing. */
  readonly fixed?: FixedDetails
}

export type IndexedDeclaration =
  | { readonly kind: "function"; readonly id: string; readonly module: string; readonly node: TsirFunction }
  | { readonly kind: "constant"; readonly id: string; readonly module: string; readonly node: TsirConst }
  | { readonly kind: "type"; readonly id: string; readonly module: string; readonly node: TsirTypeDecl }

export interface ProgramIndex {
  /** Sorted by path: every answer below is independent of the order the modules came in. */
  readonly modules: readonly TsirModule[]
  declaration(id: string): IndexedDeclaration | undefined
  /** Total: every module-level id (`v:`/`t:`/`x:`) the declaration's emitted parts name (a function's parameters,
   * result, thrown type and body; a constant's type and value; a type declaration's fields, target or variants),
   * never its own id. */
  references(id: string): readonly Reference[]
  /** Callee-first strongly connected components of the module's functions over call and value edges, ties in
   * source order; `recursive` when the group has more than one member or a self edge. */
  emitOrder(module: string): readonly EmitGroup[]
  /** The function calls itself, directly or through others: it is defined by a `partial_fixpoint`. */
  recursive(fn: string): boolean
  /** Declared throws, closed over call and value edges across modules. */
  throws(fn: string): boolean
  /** The function's `JsResult` error type is fixed to `TsLean.TslValue` (it is not generic in `ε`): it throws (`throws`),
   * or it reads a function value out of a record field, or writes one typed under its own `ε` into it (a plain
   * `structure` cannot be generic in `ε`, so the field is `_ → JsResult TslValue _`), closed over call and value edges across modules (T-OUT-11). A superset of `throws`. */
  fixedError(fn: string): boolean
  /** The declaration meets a function-typed record field itself or through a callee that does, or it throws a declared type and is called or
   * named by one that does (T-P6-722) (the part of `fixedError` that
   * overrides a DECLARED thrown type too: a record shape's field is `_ → JsResult TslValue _`, whatever the function throws). */
  meetsFunctionField(fn: string): boolean
  /** An `extCall` reachable over call and value edges, across modules. */
  reachesExternal(fn: string): boolean
  /** The functions whose run can read the host clock (T-P6-60): a call whose form `readsClock` in the body, closed over
   * call and value edges across modules (the set `@ts-lean/tsir`'s `clockReaders` gives). Each takes the reads of its run as its
   * first parameter, a `TsLean.JsDate.Clock`. */
  readonly clockReaders: ReadonlySet<string>
  /** Every `extCall` of the module's functions and constants. */
  externalUses(module: string): readonly ExternalUse[]
  /** Those of one function or constant. */
  externalUsesOf(id: string): readonly ExternalUse[]
  /** The emitter-facing view (types, constant types, signatures, throwers by id) a `DeclarationScope` reads. */
  readonly facts: ProgramFacts
  /** Close the emission's local refusals: `TSL-E507` over references (a use of a refused or missing declaration) and
   * `TSL-E511` over import cycles, one fixpoint BY ID visited in id order. */
  link(local: ReadonlyMap<string, DeclRefusal>): Linked
}

export interface Linked {
  /** The refusal of a declaration; `because` is the id that caused an `TSL-E507` or `TSL-E511`. */
  refusal(id: string): (DeclRefusal & { readonly because?: string }) | undefined
  /** The owners of the references of the module's EMITTED declarations and types, sorted. */
  imports(module: string): readonly string[]
  /** The modules whose types `Shapes.lean` holds, each after the modules whose types its own name: a value of a module that imports
   * them back mentions one of these types, and Lean imports cannot be cyclic (T-P6-413). */
  readonly sharedTypes: readonly string[]
  /** Project-level `TSL-E511`: import cycles made by type declarations alone, which no declaration refusal breaks. */
  readonly typeOnlyCycles: readonly (readonly string[])[]
}

/* ------------------------------------------------------------------ *
 * The one walk
 * ------------------------------------------------------------------ */

/** Every key of a TSIR node that holds an id, and the edge it makes. `kinds`
 * restricts the key to the nodes of those `k`s; a key with no `edge` holds a
 * local or an own id (a binder, a capture, an ownership fact), which is
 * mentioned but refers to no declaration. The guard in `program.test.ts`
 * fails when the TSIR schema holds an id under a key that is not listed. */
export const ID_FIELDS: Readonly<Record<string, { readonly kinds?: readonly string[]; readonly edge?: (node: Readonly<Record<string, unknown>>) => EdgeKind }>> = {
  ref: { kinds: ["var"], edge: () => "value" },
  callee: { kinds: ["call"], edge: () => "call" },
  decl: { kinds: ["ref", "object"], edge: (node) => (node.k === "object" ? "object" : "type") },
  record: { edge: () => "variant" },
  ext: { kinds: ["extCall"], edge: () => "external" },
  id: {},
  binding: {},
  catchBinding: {},
  local: {},
  captures: {},
  mutatesParams: {},
  ownedLocals: {},
  borrowedLocals: {},
  escapingLocals: {},
}

const TARGET_PREFIX: Readonly<Record<EdgeKind, string>> = { call: "v:", value: "v:", type: "t:", object: "t:", variant: "t:", external: "x:" }
const ID_PREFIX = /^[vltx]:/

/** Visit every id a TSIR value mentions, in the pre-order the serializer
 * walks it, a type that several paths lead to once (every object under `value`, tagged nodes and untagged records
 * alike, so no child is skipped: the T-P0-38 hazard of kind-filtered walks).
 * Only the keys of {@link ID_FIELDS} are read: a string literal spelled like
 * an id (`"t:x#y"`) is a value, not a reference.
 *
 * `edge` is set when the id is a reference to a declaration (`call` and
 * `value` to a `v:` id, `type`/`object`/`variant` to a `t:`, `external` to an
 * `x:`). A call whose callee has no prefix occurs in hand-written TSIR only:
 * it is a declaration of the module, and is normalised to `v:<module>#<name>`
 * HERE, in exactly this one place. */
function walkIds(value: unknown, modulePath: string, visit: Visit): void {
  forEachNode(value, (node) => {
    idsOf(node, modulePath, visit)
  })
}

type Node = Readonly<Record<string, unknown>>
type Visit = (id: string, edge: EdgeKind | undefined, node: Node) => void

/** {@link walkIds} for one node. */
function idsOf(node: Node, modulePath: string, visit: Visit): void {
  const see = (key: string, field: unknown, spec: (typeof ID_FIELDS)[string]): void => {
    if (typeof field !== "string") {
      if (Array.isArray(field)) for (const item of field) if (typeof item === "string" && ID_PREFIX.test(item)) visit(item, undefined, node)
      return
    }
    const edge = spec.edge?.(node)
    if (edge !== undefined) {
      if (field.startsWith(TARGET_PREFIX[edge])) {
        visit(field, edge, node)
        return
      }
      if (edge === "call" && !ID_PREFIX.test(field)) {
        visit(`v:${modulePath}#${field}`, "call", node)
        return
      }
    }
    if (ID_PREFIX.test(field)) visit(field, undefined, node)
  }
  for (const key of Object.keys(node)) {
    const spec = ID_FIELDS[key]
    if (spec === undefined || (spec.kinds !== undefined && !spec.kinds.includes(String(node.k)))) continue
    see(key, node[key], spec)
  }
}

/** Every id string (`v:`, `t:`, `l:`, `x:`) under `value`: the names a
 * declaration spells, which the fresh-name supply keeps clear of
 * (`lean-names.ts` maps them to Lean spellings). Not the same question as
 * {@link ProgramIndex.references}, which is module-level declarations only. */
export function mentionedIds(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof value === "string") {
    if (ID_PREFIX.test(value)) out.add(value)
    return out
  }
  walkIds(value, "", (id) => out.add(id))
  return out
}

/** `node` with what `change` gives for each of its children, the fields `without` left out; `node` itself when nothing changes. */
export function withChildren(node: object, without: ReadonlySet<string>, change: (child: unknown) => unknown): object {
  const children = node as Readonly<Record<string, unknown>>
  const changed: Record<string, unknown> = {}
  for (const key of Object.keys(node)) {
    if (without.has(key)) continue
    const own = change(children[key])
    if (own !== children[key]) changed[key] = own
  }
  return Object.keys(changed).length === 0 ? node : { ...node, ...changed }
}

/** The type declarations (`t:`) a TSIR type mentions, in the order it
 * mentions them. */
export function referencedTypes(type: unknown): readonly string[] {
  const out = new Set<string>()
  walkIds(type, "", (id, edge) => {
    if (edge === "type") out.add(id)
  })
  return [...out]
}

/* ------------------------------------------------------------------ *
 * Graph algorithms
 * ------------------------------------------------------------------ */

const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** The strongly connected components with more than one node, each sorted, in
 * a deterministic order. */
function importCycles(nodes: readonly string[], edges: ReadonlyMap<string, ReadonlySet<string>>): readonly (readonly string[])[] {
  return stronglyConnected([...nodes].sort(), (v) => [...(edges.get(v) ?? [])].sort())
    .filter((group) => group.length > 1)
    .map((group) => group.sort())
    .sort((a, b) => byId(a[0]!, b[0]!))
}

/** A declaration id as a diagnostic names it: `name` in its own module,
 * `name of <module>` otherwise. */
export const displayDecl = (id: string, from: string): string => {
  const path = idModule(id)
  const name = idName(id)
  return path === undefined || path === from ? name : `${name} of ${path}`
}

/* ------------------------------------------------------------------ *
 * The index
 * ------------------------------------------------------------------ */

type Declaration = TsirFunction | TsirConst

/** What a module constant or function names of the program: the parts the
 * translator emits. */
const emittedParts = (decl: Declaration): unknown => ("body" in decl ? [decl.params, decl.result, decl.throws, decl.body] : [decl.type, decl.value])
/** The one part besides them that can hold an expression. */
const specsOf = (decl: Declaration): unknown => ("specs" in decl ? decl.specs : null)
/** What a type declaration names of the program. */
// A dispatch on the kind of the declaration being indexed, not an alias resolution: the lens does not apply (T-VAL-08).
const typeParts = (decl: TsirTypeDecl): unknown => (decl.k === "record" ? decl.fields : decl.k === "alias" ? decl.target : decl.k === "union" ? decl.variants : decl.k === "typeofUnion" ? decl.members : [])

/** What the questions about a whole declaration read of its emitted parts, from one walk (T-P6-711). */
interface Contents {
  /** The declarations it refers to, each edge once, in the order of the walk. */
  readonly references: readonly Reference[]
  readonly externalCalls: readonly Node[]
  readonly libraryForms: ReadonlySet<CallForm>
  /** The nodes that can read a function out of a field or write one into it ({@link meetsFunctionField}). */
  readonly fieldNodes: readonly Node[]
}

function contentsOf(value: unknown, modulePath: string): Contents {
  const references = new Map<string, Reference>()
  const externalCalls: Node[] = []
  const libraryForms = new Set<CallForm>()
  const fieldNodes: Node[] = []
  forEachNode(value, (node) => {
    idsOf(node, modulePath, (target, edge) => {
      if (edge === undefined) return
      if (edge === "external") externalCalls.push(node)
      const key = `${edge}\u0000${target}`
      if (!references.has(key)) references.set(key, { target, edge })
    })
    if (node.k === "libCall") {
      const form = formOfValue(node.form)
      if (form !== undefined) libraryForms.add(form)
    }
    if (node.k === "field" || Array.isArray(node.fields)) fieldNodes.push(node)
  })
  return { references: [...references.values()], externalCalls, libraryForms, fieldNodes }
}

/** The contents of the declarations met, each with the path of its module: kept as long as the declaration itself. */
const CONTENTS = new WeakMap<Declaration, { readonly modulePath: string; readonly contents: Contents }>()

function contentsOfDeclaration(decl: Declaration, modulePath: string): Contents {
  let kept = CONTENTS.get(decl)
  if (kept?.modulePath !== modulePath) CONTENTS.set(decl, (kept = { modulePath, contents: contentsOf(emittedParts(decl), modulePath) }))
  return kept.contents
}

/** The types that the functions written in the value of a constant throw, a caught one too: the block of a `try` runs at the error type of
 * the declaration. What a function it names throws is that function's. */
export function thrownInside(constant: TsirConst): readonly TsirType[] {
  const thrown: TsirType[] = []
  walkExpr(constant.value, { stmt: (s) => { if (s.k === "throw") thrown.push(s.value.type) } })
  return thrown
}

/** Does `type` mention a function type, through the containers a value keeps its elements in and through aliases? A
 * reference to a record, a union or an enum does not: such a value is a plain `structure` whose own fields are the
 * function-typed places. */
export function mentionsFunction(type: TsirType, types: TypeDecls, seen: Set<string | object> = new Set()): boolean {
  if (type.k !== "fn" && metAgain(type, seen)) return false
  switch (type.k) {
    case "fn":
      return true
    case "array":
      return mentionsFunction(type.elem, types, seen)
    case "tuple":
      return type.elems.some((e) => mentionsFunction(e, types, seen))
    case "option":
      return mentionsFunction(type.some, types, seen)
    case "map":
      return mentionsFunction(type.value, types, seen)
    case "ref": {
      // Through the declaration lens (T-VAL-08): an alias to a structural type is that type; a record, a union, an enum,
      // an alias-only cycle or an unknown id mentions none. `seen` (refs entered) stops a type recursive through an alias.
      if (seen.has(type.decl)) return false
      seen.add(type.decl)
      const resolved = typeTable(types).resolve(type)
      return resolved.k === "type" && mentionsFunction(resolved.ty, types, seen)
    }
    default:
      return false
  }
}

/** Is `value` the name of a module function that gives a function, or a choice of such names? What a library function makes with it
 * (`ns.map(later)`) holds closures of the calling block. A lambda is none: its place gives it its type. Before a `??` stands a value that
 * is counted itself ({@link carriesLocalFunction}): a local, a call, a field. */
const namesMaker = (value: TsirExpr, types: TypeDecls): boolean => {
  if (value.k === "cond") return namesMaker(value.then, types) || namesMaker(value.else, types)
  if (value.k === "assumeCast") return namesMaker(value.arg, types)
  if (value.k !== "var") return false
  const type = value.type.k === "ref" ? typeTable(types).resolve(value.type) : { k: "type" as const, ty: value.type }
  return type.k === "type" && type.ty.k === "fn" && mentionsFunction(type.ty.result, types)
}

/** Does `value` (an expression) carry a function that is typed under the declaration's own error type: a local or a
 * parameter of a function type, a call of one, or a call that gives one, by the declaration itself or by a library function that is handed
 * the name of one that does (the call runs in the declaration's own block, T-P6-722)? An empty list counts: its text names the type of
 * its elements. Such a function is `_ → JsResult ε _` when the declaration is generic. */
const carriesLocalFunction = (value: unknown, types: TypeDecls): boolean =>
  findNode(value, (node) =>
    (node.k === "var" && String(node.ref).startsWith("l:") && node.type !== undefined && mentionsFunction(node.type as TsirType, types)) ||
    (node.k === "call" && (String(node.callee).startsWith("l:") || mentionsFunction(node.type as TsirType, types))) ||
    ((node.k === "libCall" || node.k === "extCall") && (node.args as readonly TsirExpr[]).some((arg) => namesMaker(arg, types))) ||
    (node.k === "array" && Array.isArray(node.items) && node.items.length === 0 && mentionsFunction(node.type as TsirType, types)),
  ) !== undefined

/** Does a function in `value` throw a declared record: by a `throw` of its own, or by a module function that it calls or names? */
const throwsRecord = (value: unknown, reachesRecord: ReadonlySet<string>): boolean =>
  findNode(value, (node) =>
    (node.k === "call" && reachesRecord.has(String(node.callee))) ||
    (node.k === "var" && reachesRecord.has(String(node.ref))) ||
    (node.k === "throw" && (node.value as TsirExpr).type.k === "ref"),
  ) !== undefined

/** Does the declaration meet the `TsLean.TslValue` error type of a record shape's function-typed field (T-OUT-11)? A
 * record shape is a plain `structure` with no `ε`, so such a field is `_ → JsResult TslValue _`, and a function whose own
 * error type is the generic `ε` meets it in two ways:
 *  - it READS a value that mentions a function type out of a record field (`o.g`, `o.h.g`, `o.gs`), then applies it,
 *    passes it on or returns it;
 *  - it WRITES one: a record literal (`{ g: f }`, `{ ...o, g: f }`) whose function-typed field is given a function typed
 *    under `ε` (a parameter or local of a function type, what a call gives, or a lambda that calls one), or one that throws a declared
 *    record ({@link throwsRecord}).
 * A module function or a lambda that closes over no such function instantiates `ε` at the field and stays generic. */
const meetsFunctionField = (contents: Contents, types: TypeDecls, reachesRecord: ReadonlySet<string>): boolean =>
  contents.fieldNodes.some((node) =>
    (node.k === "field" && typeof node.name === "string" && "obj" in node && node.type !== undefined && mentionsFunction(node.type as TsirType, types)) ||
    (Array.isArray(node.fields) && (node.fields as readonly unknown[]).some((field) => {
      const value = (field as { readonly value?: { readonly type?: TsirType } } | null)?.value
      return value?.type !== undefined && mentionsFunction(value.type, types) && (carriesLocalFunction(value, types) || throwsRecord(value, reachesRecord))
    })),
  )

/** The declarations of the modules by id, and what each refers to, its own id included (a self edge is recursion); memoised. */
function graphOf(modules: readonly TsirModule[]): { readonly declarations: ReadonlyMap<string, IndexedDeclaration>; readonly raw: (id: string) => readonly Reference[] } {
  const declarations = new Map<string, IndexedDeclaration>()
  for (const m of modules) {
    for (const node of m.types) declarations.set(node.id, { kind: "type", id: node.id, module: m.path, node })
    for (const node of m.constants) declarations.set(node.id, { kind: "constant", id: node.id, module: m.path, node })
    for (const node of m.functions) declarations.set(node.id, { kind: "function", id: node.id, module: m.path, node })
  }
  const memo = new Map<string, readonly Reference[]>()
  const raw = (id: string): readonly Reference[] => {
    const cached = memo.get(id)
    if (cached !== undefined) return cached
    const decl = declarations.get(id)
    const out = decl === undefined ? [] : (decl.kind === "type" ? contentsOf(typeParts(decl.node), decl.module) : contentsOfDeclaration(decl.node, decl.module)).references
    memo.set(id, out)
    return out
  }
  return { declarations, raw }
}

/** Every declaration that one of the program refers to, itself or through others, with itself: what the source says, where Lean
 * has one name for several types (T-P6-458). */
export function reachedDeclarations(modules: readonly TsirModule[]): (id: string) => ReadonlySet<string> {
  const { raw } = graphOf(modules)
  return (id) => new Set(mentionedFirst([id], (node) => raw(node).map((r) => r.target)))
}

/** Index `modules` as ONE program. */
export function indexProgram(modules: readonly TsirModule[]): ProgramIndex {
  const sorted = [...modules].sort((a, b) => byId(a.path, b.path))
  const { declarations, raw } = graphOf(sorted)
  const moduleOf = new Map(sorted.map((m) => [m.path as string, m] as const))
  // A local builder's update is emitted as a rebinding, never as the external it names (T-P2-31, `builders.ts`): it is no
  // external use (no Lean `opaque` is declared for it). It stays an external edge: the error type of a function is what
  // the front end says it throws, and an update of an owned local throws nothing (T-P6-322), so the edge fixes no error type.
  const rebound = new Set<object>()
  for (const m of sorted) for (const fn of m.functions) for (const call of localBuilderRebindings(fn).keys()) rebound.add(call)

  const references = (id: string): readonly Reference[] => raw(id).filter((r) => r.target !== id)
  const callsAndReads = (id: string): readonly string[] => raw(id).filter((r) => r.edge === "call" || r.edge === "value").map((r) => r.target)

  // Throwers: declared throws, closed over call and value edges across modules.
  const functionIds = sorted.flatMap((m) => m.functions.map((f) => f.id as string))
  const throwers = new Set(sorted.flatMap((m) => m.functions.filter((f) => f.throws !== null).map((f) => f.id as string)))
  // External reach: an extCall in the function, closed the same way.
  const reach = new Set(functionIds.filter((id) => raw(id).some((r) => r.edge === "external")))
  const close = (set: Set<string>): Set<string> => addReaching(set, functionIds, callsAndReads)
  const clockReaders = new Set(sorted.flatMap((m) => m.functions.filter((f) => [...contentsOfDeclaration(f, m.path).libraryForms].some((form) => form.readsClock === true)).map((f) => f.id as string)))
  close(throwers)
  close(reach)
  close(clockReaders)

  const types: TypeDecls = new Map(sorted.flatMap((m) => m.types.map((d) => [d.id as string, d] as const)))
  // Fixed error type: a thrower, or a declaration (function or constant) that meets a function-typed record field,
  // closed over calls and reads of functions AND constants: a constant of a function type is `_ → JsResult ε _` with an
  // auto-bound `ε`, so a function that reads a fixed constant, and a constant that reads one, are fixed too (T-OUT-11).
  const everyDeclaration = sorted.flatMap((m): readonly Declaration[] => [...m.functions, ...m.constants])
  const declarationIds = everyDeclaration.map((decl) => decl.id as string)
  const closeOver = (seed: Set<string>): Set<string> => addReaching(seed, declarationIds, callsAndReads)
  // One that throws a declared record has that record as its error type, and Lean converts no error at a call. So what a declaration with
  // the field's error type calls or names has it too, and what calls or names that (T-P6-722).
  const reachesRecord = closeOver(new Set(everyDeclaration.filter((decl) => "params" in decl && decl.throws?.k === "ref").map((decl) => decl.id as string)))
  const meetingField = sorted.flatMap((m) => [...m.functions, ...m.constants].filter((decl) => meetsFunctionField(contentsOfDeclaration(decl, m.path), types, reachesRecord)))
  const fieldFixed = closeOver(new Set(meetingField.map((decl) => decl.id as string)))
  for (let added = [...fieldFixed]; added.length > 0; ) {
    const met = added.flatMap(callsAndReads).filter((id) => reachesRecord.has(id) && !fieldFixed.has(id))
    added = [...closeOver(new Set(met))].filter((id) => !fieldFixed.has(id))
    for (const id of added) fieldFixed.add(id)
  }
  // A constant throws nothing itself: a function written in it does.
  const throwingConstants = everyDeclaration.filter((decl) => !("params" in decl) && thrownInside(decl).length > 0).map((decl) => decl.id as string)
  const fixed = closeOver(new Set([...throwers, ...fieldFixed, ...throwingConstants]))
  const facts: ProgramFacts = {
    types,
    constants: new Map(sorted.flatMap((m) => m.constants.map((c) => [c.id as string, c.type] as const))),
    functions: new Map(sorted.flatMap((m) => m.functions.map((f) => [f.id as string, { params: f.params.map((p) => p.type), result: f.result }] as const))),
    throwers,
    codec: valueCodec(typeTable(types)),
  }

  const orderMemo = new Map<string, readonly EmitGroup[]>()
  const emitOrder = (path: string): readonly EmitGroup[] => {
    const cached = orderMemo.get(path)
    if (cached !== undefined) return cached
    const m = moduleOf.get(path)
    const constantIds = m === undefined ? [] : m.constants.map((c) => c.id as string)
    const functionIds = m === undefined ? [] : m.functions.map((f) => f.id as string)
    // A constant that reaches one of the module's functions over call and value edges (through constants too) can only
    // be defined after it (T-OUT-13): it is visited after the functions. A constant that reaches none keeps its
    // place first, in source order, so a module without such a constant is emitted exactly as before.
    const functionSet = new Set(functionIds)
    const reaching = addReaching(new Set(functionIds), constantIds, callsAndReads)
    const dependent = { has: (id: string): boolean => reaching.has(id) && !functionSet.has(id) }
    const ids = [...constantIds.filter((id) => !dependent.has(id)), ...functionIds, ...constantIds.filter((id) => dependent.has(id))]
    // The components come callee-first already.
    const groups = stronglyConnected(ids, (id) => callsAndReads(id)).map((group): EmitGroup => {
      const members = group.length > 1 ? [...group].sort() : [group[0]!]
      // A group is ordered by source position when it has one member only; a mutual block is ordered by id.
      return { members, recursive: group.length > 1 || callsAndReads(group[0]!).includes(group[0]!) }
    })
    orderMemo.set(path, groups)
    return groups
  }

  /** The members of the recursive groups of every module, made on first use. */
  let fixpoints: ReadonlySet<string> | undefined

  const usesMemo = new Map<string, readonly ExternalUse[]>()
  const constantValue = (id: string): TsirExpr | undefined => {
    const declaration = declarations.get(id)
    return declaration?.kind === "constant" ? declaration.node.value : undefined
  }
  const table = typeTable(types)
  const externalUses = (path: string): readonly ExternalUse[] => {
    const cached = usesMemo.get(path)
    if (cached !== undefined) return cached
    const m = moduleOf.get(path)
    // Functions first, then constants.
    const out = m === undefined ? [] : [...m.functions, ...m.constants].flatMap((owner) => usesIn(owner, m))
    usesMemo.set(path, out)
    return out
  }
  const externalUsesOf = (id: string): readonly ExternalUse[] => {
    const owner = declarations.get(id)
    return owner === undefined || owner.kind === "type" ? [] : usesIn(owner.node, moduleOf.get(owner.module)!)
  }
  /** The whole node (specs included), not only the emitted parts. */
  const usesIn = (owner: Declaration, m: TsirModule): readonly ExternalUse[] => {
    const out: ExternalUse[] = []
    for (const node of [...contentsOfDeclaration(owner, m.path).externalCalls, ...contentsOf(specsOf(owner), m.path).externalCalls]) {
      if (rebound.has(node)) continue
      // The program's declaration table, as the emitter's `extCall` reads it: both declare the same calling type (T-FLOW-31).
      const call = node as unknown as Extract<TsirExpr, { readonly k: "extCall" }>
      const args = libraryArgTypes(call, table)
      const fixed = fixedDetails(externalOperands(call, table, initialisersIn(owner, constantValue)))
      const receiver = node.receiver as { readonly type: TsirType } | undefined
      out.push({ ext: String(node.ext), args, type: node.type as TsirType, ...(receiver === undefined ? {} : { receiver: receiver.type }), ...(fixed === undefined ? {} : { fixed }) })
    }
    return out
  }

  const link = (local: ReadonlyMap<string, DeclRefusal>): Linked => linkProgram(sorted, declarations, references, local)

  const index: ProgramIndex = {
    modules: sorted,
    declaration: (id) => declarations.get(id),
    references,
    emitOrder,
    recursive: (fn) => {
      fixpoints ??= new Set(sorted.flatMap((m) => emitOrder(m.path).filter((g) => g.recursive).flatMap((g) => g.members)))
      return fixpoints.has(fn)
    },
    throws: (fn) => throwers.has(fn),
    fixedError: (fn) => fixed.has(fn),
    meetsFunctionField: (fn) => fieldFixed.has(fn),
    reachesExternal: (fn) => reach.has(fn),
    clockReaders,
    externalUses,
    externalUsesOf,
    facts,
    link,
  }
  return index
}

/** The emitted declarations' references that name another module, by owner. */
function owners(path: string, ids: Iterable<string>): string[] {
  const found = new Set<string>()
  for (const id of ids) {
    const owner = idModule(id)
    if (owner !== undefined && owner !== path) found.add(owner)
  }
  return [...found].sort()
}

/** `TSL-E507` over references, to a fixpoint BY ID visited in id order
 * (whatever order the modules came in: the determinism gate translates the
 * modules reversed, and which refused declaration a refusal names must not
 * depend on it), then `TSL-E511` over import cycles, then `TSL-E507` again. */
function linkProgram(
  modules: readonly TsirModule[],
  declarations: ReadonlyMap<string, IndexedDeclaration>,
  references: (id: string) => readonly Reference[],
  local: ReadonlyMap<string, DeclRefusal>,
): Linked {
  const refusals = new Map<string, DeclRefusal & { readonly because?: string }>(local)
  // The module-level declarations (constants and functions) with what each mentions.
  const mentions = new Map<string, readonly string[]>()
  const owner = new Map<string, string>()
  for (const m of modules) {
    for (const d of [...m.constants, ...m.functions]) {
      mentions.set(d.id as string, [...new Set(references(d.id as string).filter((r) => r.edge !== "external").map((r) => r.target))].sort())
      owner.set(d.id as string, m.path)
    }
  }
  const types = new Set([...declarations.values()].filter((d) => d.kind === "type").map((d) => d.id))
  const typeEdges = new Map<string, Set<string>>()
  for (const m of modules) {
    const out = new Set<string>()
    for (const t of m.types) {
      for (const r of references(t.id as string)) {
        const path = idModule(r.target)
        if (path !== undefined && path !== m.path) out.add(path)
      }
    }
    typeEdges.set(m.path, out)
  }

  const ids = [...mentions.keys()].sort(byId)
  const closeOverUses = (): void => {
    settle(ids, (id, reads) => endingAt(`the link of ${id}`, () => {
      if (refusals.has(id)) return false
      const from = owner.get(id)!
      const mentioned = mentions.get(id)!
      const used = mentioned.filter((u) => u.startsWith("v:"))
      const missing = used.find((u) => !owner.has(u)) ?? mentioned.filter((u) => u.startsWith("t:") && !types.has(u))[0]
      const refused = used.find((u) => {
        reads(u)
        return refusals.has(u)
      })
      if (missing !== undefined) {
        refusals.set(id, { code: "TSL-E507", detail: `uses ${missing.startsWith("t:") ? "the type " : ""}${displayDecl(missing, from)}, which is not a declaration of the translated program`, because: missing })
      } else if (refused !== undefined) {
        refusals.set(id, { code: "TSL-E507", detail: `uses ${displayDecl(refused, from)}, which the translator refused (${refusals.get(refused)!.code})`, because: refused })
      } else return false
      return true
    }))
  }
  const shared = new Set<string>()
  /** Whether a mention of `id` needs its module: a type that `Shapes.lean` holds does not. */
  const imported = (id: string): boolean => !(id.startsWith("t:") && shared.has(idModule(id)!))
  const moduleGraph = (): Map<string, Set<string>> => {
    const edges = new Map<string, Set<string>>(modules.map((m) => [m.path, new Set([...typeEdges.get(m.path)!].filter((path) => !shared.has(path)))]))
    for (const [id, mentioned] of mentions) {
      if (refusals.has(id)) continue
      const from = owner.get(id)!
      for (const path of owners(from, mentioned.filter(imported))) if (edges.has(path)) edges.get(from)!.add(path)
    }
    return edges
  }
  const paths = modules.map((m) => m.path as string)

  closeOverUses()
  const typeOnlyCycles = importCycles(paths, typeEdges)
  const sharedTypes: string[] = []
  const share = (path: string): void => {
    if (shared.has(path) || !typeEdges.has(path)) return
    shared.add(path)
    for (const next of [...typeEdges.get(path)!].sort(byId)) share(next)
    sharedTypes.push(path)
  }
  // A type that a module of a cycle names of another one: the module of that type, and those that its types name, give them to `Shapes.lean`.
  // Types that name each other across modules have no such order, and the project is refused.
  for (const cycle of typeOnlyCycles.length > 0 ? [] : importCycles(paths, moduleGraph())) {
    const named = new Set(cycle.flatMap((path) => [...typeEdges.get(path)!, ...ids.filter((id) => owner.get(id) === path).flatMap((id) => owners(path, mentions.get(id)!.filter((u) => u.startsWith("t:"))))]))
    for (const path of cycle) if (named.has(path)) share(path)
  }
  for (const cycle of importCycles(paths, moduleGraph())) {
    const members = new Set(cycle)
    const described = `modules ${cycle.join(", ")} import one another, and a Lean import cannot be cyclic`
    for (const id of ids) {
      const from = owner.get(id)!
      if (refusals.has(id) || !members.has(from)) continue
      const across = mentions.get(id)!.filter((u) => {
        const path = idModule(u)
        return path !== undefined && path !== from && members.has(path) && imported(u)
      })
      if (across.length > 0) refusals.set(id, { code: "TSL-E511", detail: `mentions ${displayDecl(across[0]!, from)}: ${described}`, because: across[0]! })
    }
  }
  closeOverUses()

  const moduleOfPath = new Map(modules.map((m) => [m.path as string, m] as const))
  return {
    refusal: (id) => refusals.get(id),
    imports: (path) => {
      const m = moduleOfPath.get(path)
      if (m === undefined) return []
      const ids = new Set<string>()
      for (const t of m.types) for (const r of references(t.id as string)) ids.add(r.target)
      for (const d of [...m.constants, ...m.functions]) {
        if (refusals.has(d.id as string)) continue
        for (const r of references(d.id as string)) ids.add(r.target)
      }
      return owners(path, [...ids].filter(imported))
    },
    sharedTypes,
    typeOnlyCycles,
  }
}

/** Whether any declaration of the program reads local time (a call whose form's row says `readsLocalTime`: the local
 * getters and setters of `Date`, T-P6-54, and its string parse, T-P6-55): the Lean terms of those forms take the zone
 * instance `TsLean.JsDate.Zone`. Such a program's function blocks and oracles bind the zone with
 * `variable [TsLean.JsDate.Zone]`: Lean adds the instance argument to exactly the definitions that use it (directly or
 * through a callee), so every theorem about them quantifies over all zones (realm.8, spec 007 §10), and only the DRT oracle supplies one. A program that reads no local
 * time is emitted byte for byte as before. */
export function programReadsLocalTime(modules: readonly TsirModule[]): boolean {
  const reads = (contents: Contents): boolean => [...contents.libraryForms].some((form) => form.readsLocalTime !== undefined)
  return modules.some((m) => [...m.functions, ...m.constants].some((decl) => reads(contentsOfDeclaration(decl, m.path)) || reads(contentsOf(specsOf(decl), m.path))))
}

const STATEMENTS: ReadonlySet<string> = new Set(["let", "assign", "expr", "if", "switch", "forOf", "loop", "break", "continue", "return", "throw", "try", "genBlock"] satisfies readonly TsirStmt["k"][])
const isBlock = (list: readonly unknown[]): list is readonly TsirStmt[] => list.length > 0 && STATEMENTS.has((list[0] as { readonly k?: string } | null)?.k ?? "")

/** A TSIR node with every outermost block of statements in it given to `rewrite` (T-P6-358); the node itself where none changed. */
export function withBlocks<T>(node: T, rewrite: (block: readonly TsirStmt[]) => readonly TsirStmt[]): T {
  const within = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      const list = value as readonly unknown[]
      if (isBlock(list)) return rewrite(list)
      const items = list.map(within)
      return items.every((item, i) => item === list[i]) ? list : items
    }
    if (typeof value !== "object" || value === null) return value
    const changed = Object.entries(value).filter(([key]) => key !== "type" && key !== "span" && key !== "params").flatMap(([key, part]) => {
      const now = within(part)
      return now === part ? [] : [[key, now] as const]
    })
    return changed.length === 0 ? value : { ...value, ...Object.fromEntries(changed) }
  }
  return within(node) as T
}

/** The line that binds the zone in a function block or an oracle of a program that reads local time (T-P6-54). */
export const ZONE_VARIABLE = "variable [TsLean.JsDate.Zone]"
