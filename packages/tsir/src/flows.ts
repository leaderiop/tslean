import type { ArrayItem, ExprField, ObjectSource, Place, SwitchCase, TsirExpr, TsirStmt } from "./schema.ts"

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
 * This module imports types only: it cannot take part in an import cycle with
 * `walk.ts`, which reads `FIELD_ROLES` inside its functions. */

export type FlowRule =
  | "declared" // let.init → let.type; a module constant's value → its declared type (constantFlows root, T-FLOW-03)
  | "place" // assign.value → the place's type (local's declared type · a field place's record slot · an index place's element)
  | "result" // return.value; a lambda's expression body → the enclosing result (own fn result, or inherited when the lambda's type is not fn)
  | "thrown" // throw.value → the enclosing function's declared thrown type (lambdas inherit it)
  | "self" // cond.then / cond.else, logic.r, logic.l (declines when op = "and"), assumeCast.arg → the parent's own `type`
  | "castTo" // assumeCast.arg → its `to` when it differs from `type` (a second, check-only site on the same value)
  | "slot" // ExprField.value of object / spreadUpdate / spreadMerge-props → the record slot (optional slot: Option T)
  | "element" // ArrayItem "item".value → element (tuple: position); ArrayItem "spread".value → the array type itself
  | "parameter" // call.args → same-program / local function value params; libCall / extCall args → LibraryFlowFacts or an opaque site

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
    libCall: { model: data, receiver: operand, args: flow("parameter"), ...META },
    extCall: { ext: data, receiver: operand, args: flow("parameter"), ...META },
    num: { op: data, args: operand, ...META },
    strConcat: { parts: operand, ...META },
    eq: { strict: data, negate: data, l: operand, r: operand, ...META },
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
  return Object.entries(entry).filter(([, role]) => role !== "data")
}
