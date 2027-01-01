import { baseTypeOf, fieldValueType, iteratedElementOf, programTypeTable, recordsOf } from "./decls.ts"
import type { RecordDecl, TypeTable } from "./decls.ts"
import { typeKey } from "./shared-types.ts"
import type { ArrayItem, ExprField, ExternalId, LibModelId, ObjectSource, Place, SourceSpan, SwitchCase, TsirConst, TsirExpr, TsirFunction, TsirModule, TsirProgram, TsirStmt, TsirType } from "./schema.ts"

/** Field roles of TSIR (T-FLOW-02, D-02 Decision 2): the one place that says,
 * for EVERY field of EVERY node kind, whether the field is
 *  - `data`: not an expression or a statement block (ids, names, flags, types),
 *  - `operand`: a child whose value is consumed and lands at no declared type,
 *  - `{ flow }`: a child whose value lands at a declared type computed by the
 *    rule (the targets themselves are enumerated by T-FLOW-03).
 *
 * The tables are mapped types over `keyof` each node kind with every key
 * required, so a new field or a new kind is a COMPILE error until it is
 * classified. `walk.ts` derives "child" (`operand` or `flow`) from them, in
 * the table's literal key order, which is therefore JS evaluation order: do not
 * reorder keys.
 *
 * A field that holds a nested container (`object.fields`, `spreadMerge.sources`,
 * `array.items`, `switch.cases`, statement blocks) is an `operand`: the
 * per-element role lives on the element record's own table (`exprField`,
 * `source`, `item`, `switchCase`), so a site is never counted twice.
 *
 * This module imports `decls.ts` (which imports types only) and never `walk.ts`:
 * it cannot take part in an import cycle with `walk.ts`, which reads
 * `FIELD_ROLES` inside its functions.
 *
 * Below the tables: the flow enumeration itself (T-FLOW-03, D-02 Decision 3),
 * `programFlows` / `functionFlows` / `constantFlows`. */

export type FlowRule =
  | "declared" // let.init → let.type; a module constant's value → its declared type (constantFlows root, T-FLOW-03)
  | "place" // assign.value → the place's type (local's declared type · a field place's record slot · an index place's element)
  | "result" // return.value; a lambda's expression body → the enclosing result (own fn result, or inherited when the lambda's type is not fn)
  | "thrown" // throw.value → the enclosing function's declared thrown type (lambdas inherit it)
  | "self" // cond.then / cond.else, logic.r, logic.l (under "and" only when `logicLeftFlows`), assumeCast.arg → the parent's own `type`
  | "castTo" // assumeCast.arg → its `to` when it differs from `type` (a second, check-only site on the same value)
  | "slot" // ExprField.value of object / spreadUpdate / spreadMerge-props → the record slot (optional slot: Option T)
  | "element" // ArrayItem "item".value → element (tuple: position); ArrayItem "spread".value → the array type itself
  | "parameter" // call.args → same-program / local function value params; a port operation's args → its own function type; what a row of `Effect` stores or calls → its channel, its calling type; other libCall / extCall args → LibraryFlowFacts or an opaque site

/** Whether the left operand of a `logic` node is a flow site (`self` rule, target the node's own `type`; T-FLOW-32,
 * C01.26, D-02). `a || b` and `a ?? b` yield `a` itself when it is truthy / present, so it always lands at the result.
 * `a && b` yields `a` only when it is falsy (ECMA-262 §13.13.1): a non-boolean falsy value (`0`, `""`, `NaN`) is not
 * one constant, so the left operand of `and` is no flow, EXCEPT a `boolean` one (or a boolean literal) under a
 * non-boolean result (`c && p`, `p: boolean | undefined`): its falsy value is exactly `false`, which lands at the result.
 * The translator reads this to know the type the left operand landed at (`expr.ts#valueLogic`). */
export function logicLeftFlows(logic: { readonly op: "and" | "or" | "nullish"; readonly l: { readonly type: TsirType }; readonly type: TsirType }): boolean {
  return logic.op !== "and" || (isBooleanType(logic.l.type) && !isBooleanType(logic.type))
}

const isBooleanType = (type: TsirType): boolean => type.k === "bool" || (type.k === "lit" && typeof type.value === "boolean")

export const FLOW_RULES: readonly FlowRule[] = ["declared", "place", "result", "thrown", "self", "castTo", "slot", "element", "parameter"]

/** `also`: a SECOND rule on the same field, for the one field that is two
 * sites on one value (`assumeCast.arg`: `self`, plus `castTo`). */
export type FieldRole = "data" | "operand" | { readonly flow: FlowRule; readonly also?: FlowRule }

/** The member of the tagged union `U` whose tag is `K`. Unlike `Extract<U, { k: K }>`
 * it also finds a member tagged with a union of tags (`break | continue`). */
type Member<U extends { readonly k: string }, K extends string> = U extends { readonly k: infer T } ? (K extends T ? U : never) : never
type Roles<N> = { readonly [F in Exclude<keyof N, "k">]-?: FieldRole }
type KindRoles<U extends { readonly k: string }> = { readonly [K in U["k"]]: Roles<Member<U, K>> }

export interface FieldRoleTables {
  readonly stmt: KindRoles<TsirStmt>
  readonly expr: KindRoles<TsirExpr>
  readonly place: KindRoles<Place>
  readonly source: KindRoles<ObjectSource>
  readonly item: KindRoles<ArrayItem>
  readonly exprField: { readonly [F in keyof ExprField]-?: FieldRole }
  readonly switchCase: { readonly [F in keyof SwitchCase]-?: FieldRole }
}

const data = "data" as const
const operand = "operand" as const
const flow = <R extends FlowRule>(rule: R) => ({ flow: rule }) as const
const META = { type: data, span: data } as const

export const FIELD_ROLES = {
  stmt: {
    let: { id: data, name: data, type: data, mutable: data, init: flow("declared") },
    assign: { target: operand, value: flow("place") },
    expr: { expr: operand },
    if: { cond: operand, then: operand, else: operand },
    switch: { scrutinee: operand, cases: operand, default: operand },
    forOf: { binding: data, iterable: operand, body: operand, label: data },
    loop: { kind: data, init: operand, cond: operand, update: operand, body: operand, label: data },
    break: { label: data },
    continue: { label: data },
    return: { value: flow("result") },
    throw: { value: flow("thrown") },
    try: { body: operand, catchBinding: data, handler: operand, finalizer: operand },
    genBlock: { lib: data, body: operand },
  },
  expr: {
    lit: { value: data, ...META },
    libConst: { model: data, ...META },
    var: { ref: data, ...META },
    field: { obj: operand, name: data, optionalChain: data, ...META },
    index: { arr: operand, index: operand, ...META },
    call: { callee: data, args: flow("parameter"), ...META },
    libCall: { model: data, form: data, receiver: operand, args: flow("parameter"), ...META },
    extCall: { ext: data, receiver: operand, args: flow("parameter"), ...META },
    num: { op: data, args: operand, ...META },
    strConcat: { parts: operand, ...META },
    eq: { strict: data, negate: data, l: operand, r: operand, ...META },
    rel: { op: data, l: operand, r: operand, ...META },
    // T-FLOW-03 implements the decline of `l` when `op` = "and" (`a && b` yields `a` only when it is falsy, a primitive).
    logic: { op: data, l: flow("self"), r: flow("self"), ...META },
    not: { arg: operand, ...META },
    cond: { test: operand, then: flow("self"), else: flow("self"), ...META },
    object: { decl: data, fields: operand, ...META },
    spreadUpdate: { base: operand, fields: operand, ...META },
    spreadMerge: { sources: operand, ...META },
    array: { items: operand, ...META },
    lambda: { params: data, body: flow("result"), captures: data, ...META },
    typeTest: { op: data, arg: operand, value: data, ...META },
    assumeCast: { arg: { flow: "self", also: "castTo" }, to: data, assumption: data, ...META },
    yieldStar: { arg: operand, ...META },
  },
  place: {
    local: { local: data },
    field: { base: operand, name: data },
    index: { base: operand, index: operand },
  },
  source: {
    props: { fields: operand },
    spread: { value: operand },
    when: { test: operand, then: operand, else: operand },
  },
  item: {
    item: { value: flow("element") },
    spread: { value: flow("element") },
  },
  exprField: { name: data, value: flow("slot") },
  switchCase: { match: data, body: operand, fallsThrough: data },
} as const satisfies FieldRoleTables

export type RoleTable = keyof typeof FIELD_ROLES

/** One-line reasons for every `operand` entry, keyed "<table>.<kind>.<field>"
 * (`exprField` and `switchCase` have no kind: "<table>.<field>"). A test
 * requires exactly one per operand. */
export const OPERAND_REASONS: Readonly<Record<string, string>> = {
  "stmt.assign.target": "the index and base expressions are read to locate the place; the place itself is no value",
  "stmt.expr.expr": "the value is discarded",
  "stmt.if.cond": "tested for truthiness, never stored",
  "stmt.if.then": "a statement block: its own statements carry the roles",
  "stmt.if.else": "a statement block: its own statements carry the roles",
  "stmt.switch.scrutinee": "compared against the case literals, never stored",
  "stmt.switch.cases": "a container of SwitchCase: the per-element roles live on the switchCase table",
  "stmt.switch.default": "a statement block: its own statements carry the roles",
  "stmt.forOf.iterable": "the binding takes the element's own type (TS allows no annotation on a for-of binding), so nothing lands at a declared type",
  "stmt.forOf.body": "a statement block: its own statements carry the roles",
  "stmt.loop.init": "a statement block: its own statements carry the roles",
  "stmt.loop.cond": "tested for truthiness, never stored",
  "stmt.loop.update": "a statement block: its own statements carry the roles",
  "stmt.loop.body": "a statement block: its own statements carry the roles",
  "stmt.try.body": "a statement block: its own statements carry the roles",
  "stmt.try.handler": "a statement block: its own statements carry the roles",
  "stmt.try.finalizer": "a statement block: its own statements carry the roles",
  "stmt.genBlock.body": "a statement block: its own statements carry the roles",
  "expr.field.obj": "read at its own type; a field read stores nothing",
  "expr.index.arr": "read at its own type; an index read stores nothing",
  "expr.index.index": "read at its own type as a key; nothing is stored",
  "expr.libCall.receiver": "the value the member operates on, at its own type",
  "expr.extCall.receiver": "the value the member operates on, at its own type",
  "expr.num.args": "numeric operands: consumed by the operator, never stored",
  "expr.strConcat.parts": "concatenated, never stored at a declared type",
  "expr.eq.l": "compared, never stored",
  "expr.eq.r": "compared, never stored",
  "expr.rel.l": "compared (code units or ToNumeric), never stored",
  "expr.rel.r": "compared (code units or ToNumeric), never stored",
  "expr.not.arg": "tested for truthiness, never stored",
  "expr.cond.test": "tested for truthiness, never stored",
  "expr.object.fields": "a container of ExprField: the site is exprField.value (slot), so classifying the container as a flow would count it twice",
  "expr.spreadUpdate.base": "the spread's key set is R-Exact's spread check (updateSites / realmSixGap); the translator keeps the base value as `{ base with … }`",
  "expr.spreadUpdate.fields": "a container of ExprField: the site is exprField.value (slot), so classifying the container as a flow would count it twice",
  "expr.spreadMerge.sources": "a container of ObjectSource: the per-element roles live on the source table",
  "expr.array.items": "a container of ArrayItem: the site is item.value (element), so classifying the container as a flow would count it twice",
  "expr.typeTest.arg": "inspected by the test, never stored",
  "expr.yieldStar.arg": "adapter-owned; the translator refuses it with TSL-E500",
  "place.field.base": "a place read to locate the written slot; nothing lands at a declared type here",
  "place.index.base": "a place read to locate the written element; nothing lands at a declared type here",
  "place.index.index": "read at its own type as a key; nothing is stored",
  "source.props.fields": "a container of ExprField: the site is exprField.value (slot)",
  "source.spread.value": "same as spreadUpdate.base: the spread's key set is R-Exact's spread check; the translator keeps the source value",
  "source.when.test": "tested for truthiness, never stored",
  "source.when.then": "a container of ObjectSource: the per-element roles live on the source table",
  "source.when.else": "a container of ObjectSource: the per-element roles live on the source table",
  "switchCase.body": "a statement block: its own statements carry the roles",
}

/** The flow rules a role names (both of a two-site role), or `[]` for `data` / `operand`. */
export function flowRules(role: FieldRole): readonly FlowRule[] {
  if (typeof role === "string") return []
  return role.also === undefined ? [role.flow] : [role.flow, role.also]
}

/** The child (non-`data`) fields of a node kind, in the table's literal key order, which is evaluation order. */
export function childFields(table: RoleTable, kind?: string): ReadonlyArray<readonly [field: string, role: FieldRole]> {
  const entry = (kind === undefined ? FIELD_ROLES[table] : (FIELD_ROLES[table] as Readonly<Record<string, unknown>>)[kind]) as Readonly<Record<string, FieldRole>> | undefined
  if (entry === undefined) return []
  let fields = CHILD_FIELDS.get(entry)
  if (fields === undefined) CHILD_FIELDS.set(entry, (fields = Object.entries(entry).filter(([, role]) => role !== "data")))
  return fields
}
/** Every walk asks at every node, and the table is a constant. */
const CHILD_FIELDS = new WeakMap<Readonly<Record<string, FieldRole>>, ReadonlyArray<readonly [field: string, role: FieldRole]>>()

// ---------------------------------------------------------------------------
// The container shapes (T-FLOW-12, D-02 Decision 2)
// ---------------------------------------------------------------------------

/** What a child (non-`data`) field holds. `bodyOrExpr` is the one field whose value decides (a lambda's body is
 * a statement block or a single expression); `fieldShape` resolves it. */
export type FieldShape = "expr" | "exprs" | "block" | "place" | "cases" | "exprFields" | "sources" | "items"
type FieldShapeSpec = FieldShape | "bodyOrExpr"

/** The non-`data` fields of one role entry `E`, each mapped to a shape. Derived from `typeof FIELD_ROLES`, so the
 * shape table below has EXACTLY the child fields of the role table: a new container field (or a reclassified
 * one) is a compile error here until it is given a shape, and a shape for a `data` field is an excess-property
 * error. Neither traversal can default. */
type ChildShapes<E> = { readonly [F in keyof E as E[F] extends "data" ? never : F]: FieldShapeSpec }
type ShapeTable = {
  readonly [T in RoleTable]: T extends "exprField" | "switchCase" ? ChildShapes<(typeof FIELD_ROLES)[T]> : { readonly [K in keyof (typeof FIELD_ROLES)[T]]: ChildShapes<(typeof FIELD_ROLES)[T][K]> }
}

/** The ONE place that says what each child field holds. `walk.ts` (the walker) and the enumeration below both
 * dispatch through `fieldShape`; neither has a dispatch of its own. */
export const FIELD_SHAPES = {
  stmt: {
    let: { init: "expr" },
    assign: { target: "place", value: "expr" },
    expr: { expr: "expr" },
    if: { cond: "expr", then: "block", else: "block" },
    switch: { scrutinee: "expr", cases: "cases", default: "block" },
    forOf: { iterable: "expr", body: "block" },
    loop: { init: "block", cond: "expr", update: "block", body: "block" },
    break: {},
    continue: {},
    return: { value: "expr" },
    throw: { value: "expr" },
    try: { body: "block", handler: "block", finalizer: "block" },
    genBlock: { body: "block" },
  },
  expr: {
    lit: {},
    libConst: {},
    var: {},
    field: { obj: "expr" },
    index: { arr: "expr", index: "expr" },
    call: { args: "exprs" },
    libCall: { receiver: "expr", args: "exprs" },
    extCall: { receiver: "expr", args: "exprs" },
    num: { args: "exprs" },
    strConcat: { parts: "exprs" },
    eq: { l: "expr", r: "expr" },
    rel: { l: "expr", r: "expr" },
    logic: { l: "expr", r: "expr" },
    not: { arg: "expr" },
    cond: { test: "expr", then: "expr", else: "expr" },
    object: { fields: "exprFields" },
    spreadUpdate: { base: "expr", fields: "exprFields" },
    spreadMerge: { sources: "sources" },
    array: { items: "items" },
    lambda: { body: "bodyOrExpr" },
    typeTest: { arg: "expr" },
    assumeCast: { arg: "expr" },
    yieldStar: { arg: "expr" },
  },
  place: {
    local: {},
    field: { base: "place" },
    index: { base: "place", index: "expr" },
  },
  source: {
    props: { fields: "exprFields" },
    spread: { value: "expr" },
    when: { test: "expr", then: "sources", else: "sources" },
  },
  item: {
    item: { value: "expr" },
    spread: { value: "expr" },
  },
  exprField: { value: "expr" },
  switchCase: { body: "block" },
} as const satisfies ShapeTable

/** What `field` of a node of `table` (and `kind`; `undefined` for the untagged `exprField` / `switchCase`
 * records) holds. A table, kind or field the shape table does not know THROWS: no caller ever defaults a shape.
 * A value that disagrees with the shape (a list where one expression is declared, a single node where a list is)
 * throws too. */
export function fieldShape(table: RoleTable, kind: string | undefined, field: string, value: unknown): FieldShape {
  if (!Object.hasOwn(FIELD_SHAPES, table)) return internal(`unknown role table ${String(table)}`)
  const entries = FIELD_SHAPES[table] as Readonly<Record<string, unknown>>
  const entry = kind === undefined ? entries : entries[kind]
  const spec =
    typeof entry === "object" && entry !== null && Object.hasOwn(entry, field)
      ? (entry as Readonly<Record<string, FieldShapeSpec | undefined>>)[field]
      : undefined
  if (spec === undefined || (kind === undefined) !== (table === "exprField" || table === "switchCase"))
    return internal(`no container shape for ${table}${kind === undefined ? "" : `.${kind}`}.${field}`)
  const shape: FieldShape = spec === "bodyOrExpr" ? (Array.isArray(value) ? "block" : "expr") : spec
  const list = shape === "exprs" || shape === "block" || shape === "cases" || shape === "exprFields" || shape === "sources" || shape === "items"
  if (list !== Array.isArray(value)) return internal(`${table}${kind === undefined ? "" : `.${kind}`}.${field} is declared "${shape}" but holds ${Array.isArray(value) ? "a list" : "a single node"}`)
  return shape
}

// ---------------------------------------------------------------------------
// The enumeration (T-FLOW-03, D-02 Decisions 3 and 4)
// ---------------------------------------------------------------------------

export interface FlowSite {
  /** The expression whose value flows. */
  readonly value: TsirExpr
  /** The declared type it lands in (a `fn` type for a callback: its calling type). Keeps the declared spelling. */
  readonly to: TsirType
  readonly rule: FlowRule
  /** Stable position: "body[2].then[0].value.args[1]", "value" for a constant's root. */
  readonly path: string
  /** The value's span. */
  readonly span: SourceSpan
  /** True only for `castTo`: exactness checks it, no conversion happens there. */
  readonly checkOnly: boolean
  /** The value is the left operand of `??` or `||`: an absent value there chooses the other operand and does not land. Said by the
   *  node, since `path` holds names of the program (a field named `l`, T-P6-451). */
  readonly choosing?: true
  /** The value is the function that a row of `Effect` calls: with what, which `to` types as its one parameter (T-P6-342). */
  readonly handed?: HandedByRow
}

/** A channel of a computation of `Effect`: what it succeeds with, or what it fails with. */
export type Channel = "success" | "failure"

/** What a row of `Effect` gives the function it calls: each value that the computation `of` has on `channel`. */
export interface HandedByRow {
  readonly of: TsirExpr
  readonly channel: Channel
}

/** An argument of a callee TSIR cannot see into: related at lowering (front `lowerOpaqueCall`, T-FLOW-08). */
export interface OpaqueSite {
  readonly value: TsirExpr
  readonly callee: LibModelId | ExternalId
  readonly index: number
  readonly path: string
}

export interface DeclFlows {
  /** Pre-order walk order (a field's site precedes the sites inside its value), fields in `FIELD_ROLES` order. */
  readonly sites: readonly FlowSite[]
  readonly opaque: readonly OpaqueSite[]
  /** The conversion target of a value node: the target of its non-`checkOnly` site; undefined when the node is at
   *  no site. (A node object at two DIFFERENT positions with different targets is an internal error, thrown when
   *  the declaration's flows are built.) */
  targetOf(value: TsirExpr): TsirType | undefined
}

export interface LibraryFlowFacts {
  /** Per argument: the type the model calls it at (a callback: its `fn` calling type), `undefined` for an argument
   *  the model does not type; `undefined` overall for an opaque callee. Instantiated with this call's receiver,
   *  argument and result types. `types` resolves the aliases of a type a fact reads (`flatMap`'s callback result, T-FLOW-21);
   *  a caller without a declaration table leaves it out and an alias there stays unresolved. */
  parameterTypes(call: Extract<TsirExpr, { k: "libCall" | "extCall" }>, types?: TypeTable): readonly (TsirType | undefined)[] | undefined
}

/** Every library call opaque. A port operation is no library call: its type is the program's own ({@link PORT_OPERATION_MODEL}). */
export const NO_LIBRARY_FACTS: LibraryFlowFacts = { parameterTypes: () => undefined }

export interface ProgramFlowContext {
  readonly types: TypeTable
  /** Same-program function (or function-valued constant) parameter types by `v:` id. */
  signature(callee: string): readonly TsirType[] | undefined
  /** The fields a record leaves out: its constants, and the discriminant of each union that has it as a variant. None is a record slot, so an
   *  `object` of that record lands nothing at one. Omitted: no variant records. */
  variantTags?(record: string): ReadonlySet<string> | undefined
  /** The type of the value that a field place writes into, as the checker reads it there. A union local is written at one of its variants, and a
   *  place says only the declared type of its local (T-P6-336). Omitted, or `undefined`: nothing more is known. */
  written?(place: Place): TsirType | undefined
}

const internal = (message: string): never => {
  throw new Error(`ts-lean internal error: ${message}`)
}

export type FunctionType = Extract<TsirType, { readonly k: "fn" }>

/** A function type split at its rest parameter (`tsir/0.6`, T-CHK-25): the parameters before it, and the element type of the
 * rest list (`undefined` when the type has no rest parameter). The schema guarantees the last parameter of a rest type is an array. */
export function restSplit(fn: FunctionType): { readonly fixed: readonly TsirType[]; readonly elem: TsirType | undefined } {
  if (fn.rest !== true) return { fixed: fn.params, elem: undefined }
  const last = fn.params[fn.params.length - 1]
  return { fixed: fn.params.slice(0, -1), elem: last?.k === "array" ? last.elem : undefined }
}

type CallExpr = Extract<TsirExpr, { readonly k: "call" }>

/** Is `arg` one the front-end made for `call`: the list of its trailing arguments, or the `undefined` of an optional parameter that is
 * omitted before an empty one? It has the place of the call, all of it, which no argument that is written has, nor the receiver of a method. */
const isMadeFor = (call: CallExpr, arg: TsirExpr): boolean => call.span.end > call.span.start && arg.span.start === call.span.start && arg.span.end === call.span.end

/** The arguments JavaScript gives the callee of `call`, one by one. The front-end passes them as the type the callee is READ at says:
 * one for one, or, for a rest parameter, the trailing ones in one list (`packed`). What the callee is stored with, or the type of an
 * instance, may say another thing. `count` is how many there are, `Infinity` where a spread among them leaves that open. */
export function givenArguments(call: CallExpr): { readonly items: readonly ArrayItem[]; readonly packed: boolean; readonly count: number } {
  const last = call.args.at(-1)
  const list = last?.k === "array" && isMadeFor(call, last) ? last : undefined
  const items = [...call.args.filter((arg) => !isMadeFor(call, arg)).map((value): ArrayItem => ({ k: "item", value })), ...(list?.items ?? [])]
  return { items, packed: list !== undefined, count: items.some((item) => item.k === "spread") ? Infinity : items.length }
}

/** One argument position of a function value against the type of the place it lands in: the type the place's caller passes
 * (`dst`) and the type the value's parameter has there (`src`), with the path the flow reports it at. */
export interface AlignedParam {
  readonly dst: TsirType
  readonly src: TsirType
  readonly label: string
}

/** The positions where a caller of the type `dst` hands an argument to a value of the type `src`, in order. Without rest on
 * either side they are the parameters one for one up to the shorter list. A REST parameter makes the pairing structural,
 * never positional over the packed list: the arguments a rest value takes past its fixed parameters each have the rest
 * ELEMENT type, and the arguments a rest slot's caller passes in its list reach the value's remaining parameters one by
 * one, then its rest element. A fixed-arity value in a rest slot is paired as far as it goes (the translator refuses it:
 * a call with fewer arguments reads `undefined`, one with more drops them). */
export function alignFunctionParams(src: FunctionType, dst: FunctionType): readonly AlignedParam[] {
  const s = restSplit(src)
  const d = restSplit(dst)
  const out: AlignedParam[] = []
  const at = (i: number): string => `(param ${i + 1})`
  if (s.elem === undefined && d.elem === undefined) {
    for (let i = 0; i < Math.min(src.params.length, dst.params.length); i++) out.push({ dst: dst.params[i] as TsirType, src: src.params[i] as TsirType, label: at(i) })
    return out
  }
  if (s.elem === undefined) {
    for (let i = 0; i < src.params.length; i++) out.push({ dst: (i < d.fixed.length ? d.fixed[i] : d.elem) as TsirType, src: src.params[i] as TsirType, label: at(i) })
    return out
  }
  if (d.elem === undefined) {
    for (let i = 0; i < dst.params.length; i++) out.push({ dst: dst.params[i] as TsirType, src: (i < s.fixed.length ? s.fixed[i] : s.elem) as TsirType, label: at(i) })
    return out
  }
  for (let i = 0; i < d.fixed.length; i++) out.push({ dst: d.fixed[i] as TsirType, src: (i < s.fixed.length ? s.fixed[i] : s.elem) as TsirType, label: at(i) })
  for (let j = d.fixed.length; j < s.fixed.length; j++) out.push({ dst: d.elem, src: s.fixed[j] as TsirType, label: at(j) })
  out.push({ dst: d.elem, src: s.elem, label: at(dst.params.length - 1) })
  return out
}

/** What a call of a value of DECLARED type `type` calls (T-FLOW-15). TSIR records the declared type of a local or a
 *  constant, and TypeScript only lets an optional function be called once it is narrowed (`g === undefined ? -1 : g(n, 1)`),
 *  so the options (any alias depth: `| undefined`, `| null`, both) are looked through to the `fn` they wrap: the `none` arm
 *  is no call and no flow position. `"unknown"`: a type TSIR cannot know (`opaque`, `lib`). `undefined`: not callable. */
function callableOf(types: TypeTable, type: TsirType): Extract<TsirType, { readonly k: "fn" }> | "unknown" | undefined {
  let current = type
  // Every step strips one `option` layer or follows one alias chain, so the walk ends at the depth of the type.
  for (;;) {
    const resolved = types.resolve(current)
    if (resolved.k !== "type") return undefined
    switch (resolved.ty.k) {
      case "fn":
        return resolved.ty
      case "option":
        current = resolved.ty.some
        break
      case "opaque":
      case "lib":
        return "unknown"
      default:
        return undefined
    }
  }
}

/** A local or place whose type TSIR cannot know (a for-of binding over a library iterable, a catch binding without a thrown
 * type, a property of a library or opaque value). */
const UNKNOWN_LOCAL: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } }

/** The library model of `Effect<A, E, R>` (`pkg:effect/Effect#Effect`, the Effect adapter's `EFFECT_TYPE`, which this package
 *  cannot import): the type of an `Effect.gen` block's lambda result. */
const EFFECT_TYPE_MODEL = "pkg:effect/Effect#Effect"

/** The argument of a library's type that says which services a value of it waits for, for a type that has one. Whoever runs the value
 * supplies them. */
export const servicesOf = (type: Extract<TsirType, { readonly k: "lib" }>): TsirType | undefined => (type.model === EFFECT_TYPE_MODEL ? type.args[2] : undefined)

/** The model of a port operation call `port.op(args)` (`pkg:effect/Context#Service.op`, the Effect adapter's `PORT_OP`, which this
 *  package cannot import). The operation is a value of the program: the `receiver` is the function called, and its type is the
 *  signature, so no library fact is asked for it (T-P6-240). */
const PORT_OPERATION_MODEL = "pkg:effect/Context#Service.op"

/** What is on a channel of a computation that a row of `Effect` makes: the argument `value` itself (`argument`), what the function `value`
 *  returns (`returned`), what is on the channel of the computation `value` (`computation`), or of each one that the function `value`
 *  returns (`run`). */
export interface OnChannel {
  readonly k: "argument" | "returned" | "computation" | "run"
  readonly value: TsirExpr
}

/** A row of `Effect` (`pkg:effect/Effect#…`, EL-COMP-011 §4). `callback`: which argument is the function it calls, if any, and `hands`: the
 *  channel of the first argument whose value it calls that function with (`catchTag`: the variant that the second one names). Then what is
 *  on each channel of the computation it makes, by the arguments. */
interface Row {
  readonly callback?: number
  readonly hands?: Channel
  readonly success: readonly (readonly [OnChannel["k"], number])[]
  readonly failure: readonly (readonly [OnChannel["k"], number])[]
}

/** The rows whose values are followed. Of any other (`all`, `result`, `option`) nothing is said. */
const ROWS: ReadonlyMap<string, Row> = new Map<string, Row>([
  ["pkg:effect/Effect#succeed", { success: [["argument", 0]], failure: [] }],
  ["pkg:effect/Effect#fail", { success: [], failure: [["argument", 0]] }],
  ["pkg:effect/Effect#sync", { callback: 0, success: [["returned", 0]], failure: [] }],
  ["pkg:effect/Effect#map", { callback: 1, hands: "success", success: [["returned", 1]], failure: [["computation", 0]] }],
  ["pkg:effect/Effect#flatMap", { callback: 1, hands: "success", success: [["run", 1]], failure: [["computation", 0], ["run", 1]] }],
  ["pkg:effect/Effect#catch", { callback: 1, hands: "failure", success: [["computation", 0], ["run", 1]], failure: [["run", 1]] }],
  ["pkg:effect/Effect#catchTag", { callback: 2, hands: "failure", success: [["computation", 0], ["run", 2]], failure: [["computation", 0], ["run", 2]] }],
])

/** The channel of its first argument whose value a library call hands to the function it is given; `undefined` where it is not known to. */
export const handsOver = (model: string): Channel | undefined => ROWS.get(model)?.hands

/** What is on `channel` of the computation that `call` makes: each part may give a value, and nothing else does. `undefined`: not known. A
 *  generator block succeeds with what it returns, and its failures are those of each computation it runs, which are not followed. */
export function onChannel(call: Extract<TsirExpr, { readonly k: "libCall" }>, channel: Channel): readonly OnChannel[] | undefined {
  const block = call.model === "pkg:effect/Effect#gen" && channel === "success" ? call.args[0] : undefined
  if (block !== undefined) return [{ k: "returned", value: block }]
  return ROWS.get(call.model)?.[channel].flatMap(([k, arg]) => (call.args[arg] === undefined ? [] : [{ k, value: call.args[arg] }]))
}

/** What a computation of type `shape`, its aliases resolved, succeeds and fails with; `undefined` for a type that is no computation. */
export function channelTypes(shape: TsirType): Readonly<Record<Channel, TsirType>> | undefined {
  return shape.k === "lib" && shape.model === EFFECT_TYPE_MODEL && shape.args.length === 3 ? { success: shape.args[0]!, failure: shape.args[1]! } : undefined
}

type Entry = Readonly<Record<string, unknown>>

interface Context {
  readonly result: TsirType | undefined
  readonly thrown: TsirType | undefined
}

/** What the enclosing container tells its element records. */
interface Owner {
  /** The record type a field value lands in (`slot`). */
  readonly slot?: TsirType | undefined
  /** The field's name (`slot`). */
  readonly name?: string
  /** The array literal's type and the item's position (`element`). */
  readonly array?: TsirType
  readonly index?: number
}

type Pending =
  | { readonly k: "site"; readonly to: TsirType; readonly rule: FlowRule; readonly checkOnly: boolean; readonly choosing?: boolean; readonly handed?: HandedByRow }
  | { readonly k: "opaque"; readonly callee: LibModelId | ExternalId; readonly index: number }

class Enumeration {
  readonly sites: FlowSite[] = []
  readonly opaque: OpaqueSite[] = []
  private readonly locals = new Map<string, TsirType>()
  private readonly targets = new Map<TsirExpr, { readonly path: string; readonly key: string; readonly to: TsirType }>()
  private emitting = false

  private readonly context: ProgramFlowContext
  private readonly library: LibraryFlowFacts

  constructor(context: ProgramFlowContext, library: LibraryFlowFacts) {
    this.context = context
    this.library = library
  }

  /** Two passes of the SAME role-driven traversal: the first only collects local types (a `let` may follow a use
   * in a loop), the second computes the sites. */
  run(traverse: () => void, params: readonly { readonly id: string; readonly type: TsirType }[]): void {
    for (const param of params) this.locals.set(param.id, param.type)
    this.emitting = false
    traverse()
    this.emitting = true
    traverse()
  }

  targetOf(value: TsirExpr): TsirType | undefined {
    return this.targets.get(value)?.to
  }

  // --- traversal -----------------------------------------------------------

  block(stmts: readonly TsirStmt[], path: string, ctx: Context): void {
    stmts.forEach((s, i) => this.node("stmt", s as unknown as Entry, s.k, `${path}[${i}]`, ctx))
  }

  /** A value at a position: push its sites (second pass), then descend into it. */
  value(e: TsirExpr, path: string, ctx: Context, pending: readonly Pending[] = []): void {
    if (this.emitting) {
      for (const p of pending) {
        if (p.k === "opaque") this.opaque.push({ value: e, callee: p.callee, index: p.index, path })
        else this.addSite({ value: e, to: p.to, rule: p.rule, path, span: e.span, checkOnly: p.checkOnly, ...(p.choosing === true ? { choosing: true } : {}), ...(p.handed === undefined ? {} : { handed: p.handed }) })
      }
    }
    this.node("expr", e as unknown as Entry, e.k, path, ctx)
  }

  private addSite(site: FlowSite): void {
    this.sites.push(site)
    if (site.checkOnly) return
    const key = typeKey(site.to)
    const seen = this.targets.get(site.value)
    if (seen === undefined) this.targets.set(site.value, { path: site.path, key, to: site.to })
    else if (seen.path !== site.path && seen.key !== key) internal(`TSIR node reached at two flow positions (${seen.path}, ${site.path})`)
  }

  private node(table: RoleTable, entry: Entry, kind: string | undefined, path: string, parent: Context, owner: Owner = {}): void {
    let ctx = parent
    if (table === "expr" && kind === "lambda") {
      const type = entry.type as TsirType
      ctx = { result: type.k === "fn" ? type.result : parent.result, thrown: parent.thrown }
      for (const param of entry.params as readonly { readonly id: string; readonly type: TsirType }[]) this.locals.set(param.id, param.type)
    }
    if (table === "stmt" && kind === "genBlock") ctx = this.genBlockContext(parent)
    if (table === "stmt") this.declareLocals(entry, kind, parent)
    // Called once per call node: `undefined` is an opaque callee.
    const facts = this.emitting && table === "expr" && (kind === "libCall" || kind === "extCall") ? this.library.parameterTypes(entry as unknown as Extract<TsirExpr, { k: "libCall" | "extCall" }>, this.context.types) : undefined
    // `exprField` and `item` records ARE the value's position: their path is the value's path.
    const leaf = table === "exprField" || table === "item"
    for (const [field, role] of childFields(table, kind)) {
      const value = entry[field]
      if (value === null || value === undefined) continue
      const at = leaf ? path : `${path}.${field}`
      const rules = flowRules(role)
      const pend = (index: number | undefined): readonly Pending[] =>
        this.emitting ? rules.flatMap((rule) => this.pending(rule, table, kind, field, entry, ctx, owner, index, facts)) : []
      switch (fieldShape(table, kind, field, value)) {
        case "expr":
          this.value(value as TsirExpr, at, ctx, pend(undefined))
          break
        case "exprs":
          ;(value as readonly TsirExpr[]).forEach((e, i) => this.value(e, `${at}[${i}]`, ctx, pend(i)))
          break
        case "block":
          this.block(value as readonly TsirStmt[], at, ctx)
          break
        case "place":
          this.node("place", value as Entry, (value as Place).k, at, ctx)
          break
        case "cases":
          ;(value as readonly SwitchCase[]).forEach((c, i) => this.node("switchCase", c as unknown as Entry, undefined, `${at}[${i}]`, ctx))
          break
        case "exprFields": {
          const slot = table === "expr" ? (kind === "object" ? ({ k: "ref", decl: entry.decl } as TsirType) : (entry.type as TsirType)) : owner.slot
          for (const f of value as readonly ExprField[]) this.node("exprField", f as unknown as Entry, undefined, `${at}.${f.name}`, ctx, { slot, name: f.name })
          break
        }
        case "sources": {
          const slot = table === "expr" ? (entry.type as TsirType) : owner.slot
          ;(value as readonly ObjectSource[]).forEach((src, i) => this.node("source", src as unknown as Entry, src.k, `${at}[${i}]`, ctx, { slot }))
          break
        }
        case "items":
          ;(value as readonly ArrayItem[]).forEach((item, i) => this.node("item", item as unknown as Entry, item.k, `${at}[${i}]`, ctx, { array: entry.type as TsirType, index: i }))
          break
      }
    }
  }

  /** The context of a generator block's statements (T-FLOW-18, C01.14). The block is the body of the zero-parameter lambda
   *  the front end builds for `Effect.gen`, whose calling type is `() => Effect<A, E, R>`: that is the result of the LAMBDA,
   *  and a `return` inside the block hands a value of the success channel `A` to the author-declared type (an explicit
   *  type argument `Effect.gen<never, Len>`, a declared generator return type or an inferred one), so `A` is the result
   *  position of the block's returns. The error and requirement channels are not data positions: a yielded effect's
   *  channels must embed into the block's (front `lowerYieldStar`, TSL-E405), and a `throw` in a block is refused
   *  (TSL-E404), so the thrown type stays the enclosing function's, as everywhere. A block that is not the body of an Effect-typed result (a synthetic
   *  program) keeps the surrounding context. */
  private genBlockContext(parent: Context): Context {
    if (parent.result === undefined) return parent
    const success = channelTypes(this.shape(parent.result))?.success
    return success === undefined ? parent : { result: success, thrown: parent.thrown }
  }

  private declareLocals(entry: Entry, kind: string | undefined, ctx: Context): void {
    if (kind === "let") this.locals.set(entry.id as string, entry.type as TsirType)
    else if (kind === "forOf") this.locals.set(entry.binding as string, this.elementOfIterable((entry.iterable as TsirExpr).type))
    else if (kind === "try" && entry.catchBinding !== null) this.locals.set(entry.catchBinding as string, ctx.thrown ?? UNKNOWN_LOCAL)
  }

  // --- targets ---------------------------------------------------------------

  private pending(
    rule: FlowRule,
    table: RoleTable,
    kind: string | undefined,
    field: string,
    entry: Entry,
    ctx: Context,
    owner: Owner,
    index: number | undefined,
    facts: readonly (TsirType | undefined)[] | undefined,
  ): readonly Pending[] {
    const site = (to: TsirType | undefined, checkOnly = false, choosing = false): readonly Pending[] => (to === undefined ? [] : [{ k: "site", to, rule, checkOnly, choosing }])
    switch (rule) {
      case "declared":
        return site(entry.type as TsirType)
      case "place":
        return site(this.placeType(entry.target as Place))
      case "result":
        return site(ctx.result)
      case "thrown":
        return site(ctx.thrown)
      case "self":
        // `a && b` yields `a` only when it is falsy: the left operand of `and` is a flow only when that is `false` (`logicLeftFlows`).
        if (table === "expr" && kind === "logic" && field === "l" && !logicLeftFlows(entry as unknown as Extract<TsirExpr, { readonly k: "logic" }>)) return []
        return site(entry.type as TsirType, false, table === "expr" && kind === "logic" && field === "l" && entry.op !== "and")
      case "castTo": {
        const to = entry.to as TsirType
        return typeKey(to, true) === typeKey(entry.type as TsirType, true) ? [] : site(to, true)
      }
      case "slot":
        return site(this.slotOf(owner.slot as TsirType, owner.name as string))
      case "element":
        return site(kind === "spread" ? this.arrayTarget(owner.array as TsirType) : this.elementAt(owner.array as TsirType, owner.index as number))
      case "parameter":
        return this.parameter(kind, entry, index as number, facts)
    }
  }

  private parameter(kind: string | undefined, entry: Entry, index: number, facts: readonly (TsirType | undefined)[] | undefined): readonly Pending[] {
    if (kind === "libCall" || kind === "extCall") {
      const to = kind === "libCall" && entry.model === PORT_OPERATION_MODEL ? this.operationParameter(entry.receiver as TsirExpr | null, index) : facts?.[index]
      if (to !== undefined) return [{ k: "site", to, rule: "parameter", checkOnly: false }]
      const row = kind === "libCall" ? this.rowParameter(entry as unknown as Extract<TsirExpr, { k: "libCall" }>, index) : undefined
      if (row !== undefined) return [{ k: "site", rule: "parameter", checkOnly: false, ...row }]
      return [{ k: "opaque", callee: (kind === "libCall" ? entry.model : entry.ext) as LibModelId | ExternalId, index }]
    }
    const callee = entry.callee as string
    let params: readonly TsirType[] | undefined
    if (callee.startsWith("l:")) {
      const local = this.locals.get(callee)
      if (local === undefined) return internal(`call of unknown local ${callee}`)
      const callable = callableOf(this.context.types, local)
      // A local TSIR cannot type (a for-of binding over a library iterable, a catch binding, an opaque or library
      // value) has no declared parameters: no site, exactly as for an assignment to such a place (`UNKNOWN_LOCAL`). Nor has a value
      // that is no function where a type predicate claims one (T-P6-336): the translator refuses the call (`emitCall`).
      if (callable === "unknown" || callable === undefined) return []
      params = callable.params
    } else {
      params = this.context.signature(callee)
      if (params === undefined) return internal(`call of unknown function ${callee}`)
    }
    const to = params[index]
    return to === undefined ? [] : [{ k: "site", to, rule: "parameter", checkOnly: false }]
  }

  /** The type the argument `index` of a port operation lands at: the parameter of the operation, a function value (the arguments from
   *  a rest parameter on are its one list, T-P6-249). `undefined` past the last parameter, and for an operation that is not there or no
   *  function (no front end writes one): such an argument stays opaque. */
  private operationParameter(operation: TsirExpr | null, index: number): TsirType | undefined {
    const fn = operation === null ? undefined : this.shape(operation.type)
    return fn?.k === "fn" ? fn.params[index] : undefined
  }

  /** Where the argument `index` of a row of `Effect` lands (T-P6-342): the channel that `succeed` and `fail` store it on, or the type a row
   *  calls its function at. What the function gives lands in the success of `sync` and `map`; the other rows run the computation it gives,
   *  whose channels embed into theirs (EL-COMP-011 §4), so its result stays its own. `undefined` for a computation or a tag. */
  private rowParameter(call: Extract<TsirExpr, { k: "libCall" }>, index: number): { readonly to: TsirType; readonly handed?: HandedByRow } | undefined {
    const row = ROWS.get(call.model)
    const given = call.args[index]
    if (row === undefined || given === undefined) return undefined
    const own = channelTypes(this.shape(call.type))
    const stored = index === 0 ? (["success", "failure"] as const).find((channel) => row[channel].some(([k]) => k === "argument")) : undefined
    if (stored !== undefined) return own === undefined ? undefined : { to: own[stored] }
    const fn = this.shape(given.type)
    if (row.callback !== index || fn.k !== "fn") return undefined
    const result = row.success.some(([k]) => k === "returned") ? own?.success : undefined
    const calling = (params: readonly TsirType[]): TsirType => ({ k: "fn", params, result: result ?? fn.result, throws: fn.throws })
    const of = call.args[0]
    if (row.hands === undefined || of === undefined) return { to: calling([]) }
    const held = channelTypes(this.shape(of.type))?.[row.hands]
    const handed = held !== undefined && row.callback === 2 ? this.variantOf(held, call.args[1]) : held
    return handed === undefined ? undefined : { to: calling([handed]), handed: { of, channel: row.hands } }
  }

  /** The variant that the text `tag` names of a union told apart by `_tag`, as `catchTag` does. */
  private variantOf(union: TsirType, tag: TsirExpr | undefined): TsirType | undefined {
    const shape = this.shape(union)
    const decl = shape.k === "ref" ? this.context.types.decl(shape.decl) : undefined
    const variant = decl?.k === "union" && decl.tagField === "_tag" && tag?.k === "lit" ? decl.variants.find((v) => v.tag === tag.value) : undefined
    return variant === undefined ? undefined : { k: "ref", decl: variant.record }
  }

  /** The type behind `type`, aliases resolved; a `ref` to a declaration stays a `ref`. */
  private shape(type: TsirType): TsirType {
    const resolved = this.context.types.resolve(type)
    return resolved.k === "unresolved" ? type : resolved.ty
  }

  /** A record's fields by name, built once per record: a literal with N properties looks N slots up, and a linear scan per
   *  slot is quadratic in the record's width (T-CHK-16: a 20,000-field record took seconds in this scan alone). */
  private readonly fieldIndex = new Map<RecordDecl, ReadonlyMap<string, readonly RecordDecl["fields"][number][]>>()

  private fieldsNamed(decl: RecordDecl): ReadonlyMap<string, readonly RecordDecl["fields"][number][]> {
    let index = this.fieldIndex.get(decl)
    if (index === undefined) {
      const built = new Map<string, RecordDecl["fields"][number][]>()
      for (const field of decl.fields) {
        const same = built.get(field.name)
        if (same === undefined) built.set(field.name, [field])
        else same.push(field)
      }
      index = built
      this.fieldIndex.set(decl, index)
    }
    return index
  }

  /** The declared type of a record slot; undefined for a union's discriminant (carried by the variant constructor) and a constant, of a union
   *  one that each of its variants with the field leaves out. */
  private slotOf(record: TsirType, name: string): TsirType | undefined {
    const decl = this.shape(record)
    const named = decl.k === "ref" ? this.context.types.decl(decl.decl) : undefined
    if (named?.k === "union" && named.tagField === name) return undefined
    if (named?.k === "record" && this.context.variantTags?.(named.id)?.has(name) === true) return undefined
    const fields = recordsOf(record, { resolve: (id) => this.context.types.decl(id) }).flatMap((decl) => this.fieldsNamed(decl).get(name) ?? [])
    const first = fields[0]
    if (first === undefined && named?.k === "union" && named.variants.some((variant) => this.context.variantTags?.(variant.record)?.has(name) === true)) return undefined
    if (first === undefined) return internal(`record slot ${name} not found in ${JSON.stringify(record)}`)
    const to = fieldValueType(first)
    if (fields.some((f) => typeKey(fieldValueType(f)) !== typeKey(to))) {
      return internal(`record slot ${name} has different types in the variants of ${JSON.stringify(record)}`)
    }
    return to
  }

  /** The type the item at `index` of an array literal of type `array` lands at; `undefined` when the literal's type holds
   *  no such element. A type-valid program never gets there: the literal's type is an array or a tuple and the index is
   *  in range. An ILL-typed argument does: `Number.parseFloat([["a", 1]])` types the literal at the parameter's `string`
   *  (the lowering takes the contextual type when the literal's own type has no TSIR type), and a tuple literal can be
   *  longer than its tuple type. The project loader reports the type error (TSL-E001) and the type-valid pipeline refuses
   *  the project before any pass runs (T-PIPE-04), but `extractProgram` is a public entry too, so the position is a
   *  site with no declared target (like a property of a value that is no record), never a throw (T-CHK-16, C09.14). */
  private elementAt(array: TsirType, index: number): TsirType | undefined {
    const shape = this.shape(array)
    if (shape.k === "array") return shape.elem
    if (shape.k === "tuple") return shape.elems[index]
    return undefined
  }

  /** The array type a spread item flows to, `undefined` when the literal is no array (see `elementAt`). */
  private arrayTarget(array: TsirType): TsirType | undefined {
    const shape = this.shape(array)
    return shape.k === "array" || shape.k === "tuple" ? array : undefined
  }

  private elementOfIterable(iterable: TsirType): TsirType {
    const decls: Exclude<Parameters<typeof baseTypeOf>[1], ReadonlyMap<string, unknown>> = { resolve: (id) => this.context.types.decl(id) }
    const shape = baseTypeOf(iterable, decls)
    if (shape.k !== "tuple") return iteratedElementOf(shape, decls) ?? UNKNOWN_LOCAL
    const first = shape.elems[0]
    return first !== undefined && shape.elems.every((e) => typeKey(e) === typeKey(first)) ? first : UNKNOWN_LOCAL
  }

  /** The type of a place's base, an option looked through: TypeScript only lets a place be reached below an option
   *  once it is narrowed (`if (o.opt !== undefined) o.opt.n = 1`), so the value at the base IS the payload
   *  (T-FLOW-04; an option holds no record slot, and `slotOf` would throw). */
  private baseType(place: Place): TsirType {
    let type = this.placeType(place) ?? internal("an assignment below a discriminant, which is a text or a boolean")
    for (let shape = this.shape(type); shape.k === "option"; shape = this.shape(type)) type = shape.some
    return type
  }

  /** The declared type of a place; undefined for a union's discriminant, no record slot ({@link slotOf}): what is assigned to it lands
   *  nowhere, as what an `object` gives it does (T-P6-243). */
  private placeType(place: Place): TsirType | undefined {
    switch (place.k) {
      case "local":
        return this.locals.get(place.local) ?? internal(`assignment to unknown local ${place.local}`)
      case "field": {
        const base = this.baseType(place.base)
        const shape = this.shape(base)
        // A property of a value that is no record has no declared slot here: an array's `length` is a number, any
        // other (a library or opaque value's property, which the front refuses to assign today, TSL-E314) lands at a
        // type TSIR cannot know. The site exists with an opaque target; nothing converts or checks at it.
        if ((shape.k === "array" || shape.k === "tuple") && place.name === "length") return { k: "num" }
        const records = recordsOf(base, { resolve: (id) => this.context.types.decl(id) }).length
        if (records === 0) return UNKNOWN_LOCAL
        // The variants of a union can have the field at different types: the write is into the one that the checker knows of.
        return this.slotOf((records > 1 ? this.context.written?.(place) : undefined) ?? base, place.name)
      }
      case "index": {
        const base = this.shape(this.baseType(place.base))
        if (base.k === "array") return base.elem
        if (base.k === "map") return base.value
        if (base.k === "tuple") {
          const at = place.index.k === "lit" && typeof place.index.value === "number" ? base.elems[place.index.value] : undefined
          if (at !== undefined) return at
          const first = base.elems[0]
          if (first !== undefined && base.elems.every((e) => typeKey(e) === typeKey(first))) return first
        }
        // A string, a library or an opaque value has no element type TSIR knows, and neither has a HETEROGENEOUS tuple at an
        // index that is no in-range literal: the front refuses a non-literal tuple index (TSL-E115 family, T-CHK-06) and
        // an out-of-range literal is a type error, so only hand-built or synthetic TSIR gets here. Like every other
        // position of no known type (spec 005 §6.1, `place`: "any other ... has the opaque type") it is a site nothing
        // converts or checks at, never a throw (T-CHK-16, C09.22).
        return UNKNOWN_LOCAL
      }
    }
  }
}

function build(context: ProgramFlowContext, library: LibraryFlowFacts, params: readonly { readonly id: string; readonly type: TsirType }[], ctx: Context, traverse: (e: Enumeration) => void): DeclFlows {
  const e = new Enumeration(context, library)
  e.run(() => traverse(e), params)
  return { sites: e.sites, opaque: e.opaque, targetOf: (value) => e.targetOf(value) }
}

export function functionFlows(fn: TsirFunction, context: ProgramFlowContext, library: LibraryFlowFacts): DeclFlows {
  const ctx: Context = { result: fn.result, thrown: fn.throws ?? undefined }
  return build(context, library, fn.params, ctx, (e) => e.block(fn.body, "body", ctx))
}

export function constantFlows(constant: TsirConst, context: ProgramFlowContext, library: LibraryFlowFacts): DeclFlows {
  const ctx: Context = { result: undefined, thrown: undefined }
  return build(context, library, [], ctx, (e) => e.value(constant.value, "value", ctx, [{ k: "site", to: constant.type, rule: "declared", checkOnly: false }]))
}

/** The one place a `ProgramFlowContext` is built (D-02 Decision 3): same-program signatures by `v:` id (functions,
 *  and constants; one whose type resolves to no `fn` has an empty signature), and the
 *  discriminant field of every union variant record. Exactness, the translator and the SMT encoder all enumerate in this context, so they cannot disagree on a site's target.
 *  `types` defaults to the table of `modules`; a caller that already holds that table may pass it. */
export function programFlowContext(modules: ReadonlyArray<TsirModule>, types: TypeTable = programTypeTable(modules)): ProgramFlowContext {
  const signatures = new Map<string, readonly TsirType[]>()
  for (const module of modules) {
    for (const fn of module.functions) signatures.set(fn.id, fn.params.map((p) => p.type))
    for (const constant of module.constants) {
      const callable = callableOf(types, constant.type)
      // A constant TSIR cannot type (`opaque`, `lib`) has no declared parameters, exactly as a local of such a type
      // (`UNKNOWN_LOCAL`, `parameter`): its call lands its arguments at no site (T-FLOW-17). Nor has one that is no function (T-P6-336).
      signatures.set(constant.id, callable === "unknown" || callable === undefined ? [] : callable.params)
    }
  }
  const tags = new Map<string, Set<string>>()
  const leavesOut = (record: string, field: string): unknown => tags.set(record, (tags.get(record) ?? new Set()).add(field))
  for (const module of modules) {
    for (const decl of module.types) {
      if (decl.k === "union") for (const variant of decl.variants) leavesOut(variant.record, decl.tagField)
      else if (decl.k === "record") for (const constant of decl.constants ?? []) leavesOut(decl.id, constant.name)
    }
  }
  return { types, signature: (callee) => signatures.get(callee), variantTags: (record) => tags.get(record) }
}

export function programFlows(program: TsirProgram, library: LibraryFlowFacts, written?: ProgramFlowContext["written"]): ReadonlyMap<string, DeclFlows> {
  const context: ProgramFlowContext = { ...programFlowContext(program.modules), ...(written === undefined ? {} : { written }) }
  const out = new Map<string, DeclFlows>()
  for (const module of program.modules) {
    for (const fn of module.functions) out.set(fn.id, functionFlows(fn, context, library))
    for (const constant of module.constants) out.set(constant.id, constantFlows(constant, context, library))
  }
  return out
}
