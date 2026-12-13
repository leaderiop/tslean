import { isUnknownType, mentionsUnknown, recordOf, unaliased } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import type { DeclTable } from "@ts-lean/tsir"
import type { FormId } from "@ts-lean/tsir/builtins"

import { typeCodeText } from "../types.ts"
import { holdsUnknown } from "../unknown-holders.ts"
import type { LowerContext } from "./context.ts"
import type { Diagnostic, LocalId, SourceSpan, TsirExpr, TsirParam, TsirStmt, TsirType } from "@ts-lean/tsir"

/** The uses of `unknown` values a declaration may make (T-P0-45, H-14).
 *
 * The type mapper admits `unknown` as the carrier `TsLean.Unknown` (`UNKNOWN_TYPE`); this pass decides, over the lowered
 * declaration, whether every use of a value whose type mentions it INSPECTS the value. An inspection is a use whose
 * meaning the carrier answers for every JavaScript value: `typeof v`, `Array.isArray(v)`, `v === null` / `v === undefined`
 * (and `!==`), `Object.hasOwn(v, k)` / `Object.keys(v)` / `Object.values(v)` (the `:unknown` forms), `v[k]` on a value
 * narrowed to an object and `xs.length` / `xs[i]` / an element callback on a list of `unknown` values, `xs.includes(v)`
 * (SameValueZero over the carrier), handing the value to a user function (whose own body is judged by this pass) or
 * binding it (`const`, a parameter, a callback parameter), and returning it. A conditional expression is transparent:
 * its arms are judged at its own position.
 *
 * Every other use is refused TSL-E101, naming the use: storing the value in a record, an array literal, a Map or a Set
 * (a passthrough, T-P0-46), comparing two values by `===` (identity, R-Identity), truthiness, a ToString, a property read
 * of an unnarrowed value, a library call that is no `:unknown` form, a caught value (the thrown-value boundary:
 * T-P0-18/T-P0-33), and a parameter, result or local whose type holds `unknown` other than as itself or as the element
 * of a list.
 *
 * A HOLDER record (T-P0-79) is a record with a required field typed exactly `unknown` and no other field that holds one
 * (the explicit stack's frame `{ readonly value: unknown; readonly depth: number }`; the type mapper admits the carrier
 * only in a required field of an anonymous object type, `types.ts#mapPropertyField`). A value of it is a slot the
 * function keeps an `unknown` value in between two of its own inspections, so it is admitted only where it stays inside
 * the function: built by an object literal (whose carrier field is then no passthrough), held by a local typed the
 * record, the record or `undefined`, or a list of the record, kept in such a list by an array literal or
 * `push`/`unshift` and taken out by `pop`/`shift` or an element read, tested against `undefined`, and read field by field
 * (the read of its carrier field is an `unknown` value, judged as any other). Every other use refuses it as a stored
 * `unknown` value: a parameter, a result, a module constant, a callback parameter, a call argument, an
 * assignment, a comparison, any other library call, a map, a set, a record or a tuple holding it. A type holds `unknown`
 * through its references too (`unknown-holders.ts#holdsUnknown`). Whether the list updates are admitted at all is the
 * receiver-mutation pass's judgement (`receiver-mutation.ts#admittedLocalBuilders`, TSL-E313). */

/** A refused use: the reason and the span of the expression used. */
export interface UnknownUseRefusal {
  readonly reason: string
  readonly span: SourceSpan
}

/** The library forms whose receiver or arguments may be `unknown` values (or lists of them). */
const INSPECTING_FORMS: ReadonlySet<FormId> = new Set<FormId>([
  "Object.hasOwn:unknown",
  "Object.keys:unknown",
  "Object.values:unknown",
  "Array.includes:unknown",
  "Array.some",
  "Array.every",
])

/** The `Array` members that keep a holder record in a local list or take one out of it (T-P0-79). */
const HOLDER_LIST_MEMBERS: ReadonlySet<string> = new Set(["push", "unshift", "pop", "shift"])

/** One walk: the module's declarations (for the judgements that follow references), the caught locals, the refusals. */
interface Walk {
  readonly decls: DeclTable
  readonly caught: Set<LocalId>
  readonly out: UnknownUseRefusal[]
}

/** {@link holdsUnknown} over the walk's declarations. */
const holds = (type: TsirType, w: Walk): boolean => holdsUnknown(type, w.decls)

/** The holder record `type` names (aliases followed): a record with a required field typed exactly the carrier, every
 * other field holding no `unknown` value; else `undefined`. */
function holderOf(type: TsirType, w: Walk): ReturnType<typeof recordOf> {
  const record = recordOf(unaliased(type, w.decls), w.decls)
  if (record === undefined) return undefined
  const slot = (f: { readonly type: TsirType; readonly optional: boolean }): boolean => isUnknownType(f.type) && !f.optional
  return record.fields.some(slot) && record.fields.every((f) => slot(f) || !holds(f.type, w)) ? record : undefined
}

/** A list of `unknown` values (`List Unknown`, the carrier's own `arr` payload). */
const isUnknownListType = (type: TsirType): boolean => type.k === "array" && isUnknownType(type.elem)

/** A list of holder records (`Array<Frame>`, `readonly Frame[]`). */
function isHolderList(type: TsirType, w: Walk): boolean {
  const t = unaliased(type, w.decls)
  return t.k === "array" && holderOf(t.elem, w) !== undefined
}

/** Is `type` a shape a binding (a parameter, a result, a callback parameter) may hold an `unknown` value in: the carrier
 * itself, a list of it, a function type over such shapes (a callback), or a type that holds no `unknown` value? */
function admittedShape(type: TsirType, w: Walk): boolean {
  if (!holds(type, w)) return true
  if (isUnknownType(type)) return true
  if (type.k === "array") return isUnknownType(type.elem)
  if (type.k === "fn") return type.params.every((t) => admittedShape(t, w)) && admittedShape(type.result, w) && type.throws === null
  return false
}

/** The shapes a LOCAL may hold: those of {@link admittedShape}, and (T-P0-79) a holder record, a holder record or
 * `undefined` (what `pop`/`shift` return), and a list of holder records. */
function admittedLocalShape(type: TsirType, w: Walk): boolean {
  if (admittedShape(type, w)) return true
  const t = unaliased(type, w.decls)
  if (t.k === "option") return t.none === "undef" && holderOf(t.some, w) !== undefined
  return holderOf(t, w) !== undefined || isHolderList(t, w)
}

/** The position an expression is used in, as the refusal names it. */
type Position =
  | { readonly k: "admitted" }
  | { readonly k: "refused"; readonly what: string }

const ADMITTED: Position = { k: "admitted" }
const refused = (what: string): Position => ({ k: "refused", what })

/** Judge a lowered declaration: its parameters, its body and its result. The first refused use, in source order of the
 * walk, or `undefined` when every use of an `unknown` value inspects it. `decls` resolves the references of the types
 * (the module's declarations): without it, no reference is followed and no holder record is admitted. */
export function unknownUseRefusal(params: readonly TsirParam[], body: readonly TsirStmt[] | TsirExpr, result: TsirType | null, span: SourceSpan, decls: DeclTable = new Map()): UnknownUseRefusal | undefined {
  const w: Walk = { decls, caught: new Set<LocalId>(), out: [] }
  for (const param of params) {
    if (!admittedShape(param.type, w)) return { reason: `the parameter \`${param.name}\` holds an \`unknown\` value inside a ${param.type.k} type`, span }
  }
  if (result !== null && !admittedShape(result, w)) return { reason: `the result holds an \`unknown\` value inside a ${result.k} type`, span }
  if (Array.isArray(body)) stmts(body as readonly TsirStmt[], w)
  else expr(body as TsirExpr, ADMITTED, w)
  const first = w.out[0]
  // A `let` without an initialiser has no span of its own: the declaration's.
  return first !== undefined && first.span.file === "" ? { ...first, span } : first
}

/** Does `type` hold an `unknown` value, references followed, over the declarations `decls`? (A module constant's own
 * type, `module.ts`.) */
export function typeHoldsUnknown(type: TsirType, decls: DeclTable): boolean {
  return holdsUnknown(type, decls)
}

function stmts(list: readonly TsirStmt[], w: Walk): void {
  for (const s of list) stmt(s, w)
}

function stmt(s: TsirStmt, w: Walk): void {
  switch (s.k) {
    case "let":
      if (!admittedLocalShape(s.type, w)) {
        w.out.push({ reason: `the local \`${s.name}\` holds an \`unknown\` value inside a ${s.type.k} type`, span: s.init?.span ?? spanOfFirst(s) })
        return
      }
      if (s.init !== null) expr(s.init, ADMITTED, w)
      return
    case "assign":
      expr(s.value, refused("the value of an assignment (a stored `unknown` value)"), w)
      return
    case "expr":
      expr(s.expr, holderListUpdate(s.expr, w) ? ADMITTED : refused("a discarded expression statement"), w)
      return
    case "if":
      expr(s.cond, refused("a condition (truthiness)"), w)
      stmts(s.then, w)
      stmts(s.else, w)
      return
    case "switch":
      expr(s.scrutinee, refused("a `switch` scrutinee (identity)"), w)
      for (const c of s.cases) stmts(c.body, w)
      if (s.default !== null) stmts(s.default, w)
      return
    case "forOf":
      // A list of `unknown` values (an `unknown` value narrowed by `Array.isArray`, T-P0-79): each element is bound to the
      // loop's binding, an `unknown` value judged at its own uses. The array iterator reads every index from 0 to the
      // length in order (ECMA-262 §23.1.5.1, a hole read as `undefined`), the carrier's list holds one item per index, and
      // the emitted loop visits them in order.
      expr(s.iterable, isUnknownListType(s.iterable.type) ? ADMITTED : refused("a `for…of` iterable"), w)
      stmts(s.body, w)
      return
    case "loop":
      stmts(s.init, w)
      if (s.cond !== null) expr(s.cond, refused("a loop condition"), w)
      stmts(s.update, w)
      stmts(s.body, w)
      return
    case "break":
    case "continue":
      return
    case "return":
      if (s.value !== null) expr(s.value, ADMITTED, w)
      return
    case "throw":
      expr(s.value, refused("a thrown value"), w)
      return
    case "try":
      if (s.catchBinding !== null) w.caught.add(s.catchBinding)
      stmts(s.body, w)
      if (s.handler !== null) stmts(s.handler, w)
      if (s.finalizer !== null) stmts(s.finalizer, w)
      return
    case "genBlock":
      stmts(s.body, w)
      return
  }
}

/** A statement's own span, for a `let` without an initialiser: there is none, so the refusal is located at the
 * declaration through this placeholder, which `unknownUseRefusal` replaces with the declaration's span. */
function spanOfFirst(_s: TsirStmt): SourceSpan {
  return { file: "", start: 0, end: 0, line: 1, column: 1 }
}

/** Is `e` a nil: an operand typed `undefined` or `null`, a constant or not (a parameter typed `null`, `const NIL = null`,
 * a read narrowed to a nil)? The translator emits every such comparison as a nil test (`nilOperandKind`, review F9). */
function isNil(e: TsirExpr): boolean {
  return e.type.k === "undef" || e.type.k === "null"
}

/** Is `e` an `Array` `push`/`unshift`/`pop`/`shift` on a list of holder records (T-P0-79)? Its receiver and arguments are
 * then admitted; the receiver-mutation pass decides whether the update itself is (TSL-E313). */
function holderListUpdate(e: TsirExpr, w: Walk): boolean {
  const call = builtinCallOf(e)
  if (call === undefined || call.ref.owner !== "Array" || !HOLDER_LIST_MEMBERS.has(call.ref.member)) return false
  const receiver = (e as { readonly receiver?: TsirExpr | null }).receiver
  return receiver !== null && receiver !== undefined && isHolderList(receiver.type, w)
}

/** The TSL-E101 reason for an `unknown` value used as `what` (the lowering's own refusals of a conversion use it too). */
export function unknownUseReason(what: string): string {
  return `an \`unknown\` value used as ${what}: only an inspected \`unknown\` is admitted (\`typeof\`, \`Array.isArray\`, \`=== null\` / \`=== undefined\`, \`Object.hasOwn\` / \`keys\` / \`values\`, an element or property read after narrowing, \`includes\`, a pass to a function that accepts it)`
}

/** Judge `e` used at `position`, then its sub-expressions at the positions `e` gives them. */
function expr(e: TsirExpr, position: Position, w: Walk): void {
  if (e.k === "var" && w.caught.has(e.ref as LocalId) && holds(e.type, w)) {
    w.out.push({ reason: "a caught value is `unknown`: the thrown-value boundary is not an inspected `unknown` (T-P0-18, T-P0-33)", span: e.span })
    return
  }
  if (position.k === "refused" && e.k !== "cond" && holds(e.type, w)) {
    w.out.push({ reason: unknownUseReason(position.what), span: e.span })
    return
  }
  const sub = (child: TsirExpr, at: Position): void => expr(child, at, w)
  switch (e.k) {
    case "lit":
    case "libConst":
    case "var":
      return
    case "field": {
      // `xs.length` of a list of `unknown` values or of holder records, a field of a holder record (T-P0-79); every other
      // property read of an `unknown` value is no inspection.
      const obj = e.obj.type
      const admitted =
        (e.name === "length" && obj.k === "array" && (isUnknownType(obj.elem) || isHolderList(obj, w))) ||
        holderOf(obj, w)?.fields.some((f) => f.name === e.name) === true
      sub(e.obj, admitted ? ADMITTED : refused(`the object of the property read \`.${e.name}\``))
      return
    }
    case "index": {
      // `o[k]` of an `unknown` value narrowed to an object (a string key), `xs[i]` of a list of them or of holder records.
      const arr = e.arr.type
      const admitted = (isUnknownType(arr) && e.index.type.k === "str") || (arr.k === "array" && isUnknownType(arr.elem)) || isHolderList(arr, w)
      sub(e.arr, admitted ? ADMITTED : refused("the object of an element read"))
      sub(e.index, refused("an element-read key"))
      return
    }
    case "call":
      // A user function may take the carrier or a list of it (its own body is judged); a holder record leaves the function.
      for (const a of e.args) sub(a, admittedShape(a.type, w) ? ADMITTED : refused("an argument of a call (a stored `unknown` value leaves the function)"))
      return
    case "libCall":
    case "extCall": {
      if (holderListUpdate(e, w)) {
        const receiver = (e as { readonly receiver?: TsirExpr | null }).receiver
        if (receiver !== null && receiver !== undefined) sub(receiver, ADMITTED)
        for (const a of e.args) sub(a, holderOf(a.type, w) !== undefined ? ADMITTED : refused("an argument of a list update"))
        return
      }
      if (e.k === "extCall") {
        if (e.receiver !== undefined) sub(e.receiver, refused(`the receiver of the external \`${e.ext}\``))
        for (const a of e.args) sub(a, refused(`an argument of the external \`${e.ext}\``))
        return
      }
      const inspecting = e.form !== null && INSPECTING_FORMS.has(e.form)
      const at = inspecting ? ADMITTED : refused(`an argument of the library call \`${e.model}\``)
      if (e.receiver !== null) sub(e.receiver, at)
      for (const a of e.args) sub(a, at)
      return
    }
    case "num":
      for (const a of e.args) sub(a, refused("a numeric operand"))
      return
    case "strConcat":
      for (const p of e.parts) sub(p, refused("a string concatenation operand (ToString)"))
      return
    case "eq": {
      // `v === null` / `v === undefined`: a nullness test; any other `===` of an `unknown` value is identity.
      const nil = isNil(e.l) || isNil(e.r)
      sub(e.l, nil ? ADMITTED : refused("an operand of `===` (identity)"))
      sub(e.r, nil ? ADMITTED : refused("an operand of `===` (identity)"))
      return
    }
    case "rel":
      // T-P6-20: `<`, `<=`, `>`, `>=` convert an operand (ToPrimitive, ToNumeric) by the kind it holds.
      sub(e.l, refused("an operand of a relational comparison"))
      sub(e.r, refused("an operand of a relational comparison"))
      return
    case "logic":
      sub(e.l, refused(`an operand of \`${e.op === "and" ? "&&" : e.op === "or" ? "||" : "??"}\``))
      sub(e.r, refused(`an operand of \`${e.op === "and" ? "&&" : e.op === "or" ? "||" : "??"}\``))
      return
    case "not":
      sub(e.arg, refused("the operand of `!` (truthiness)"))
      return
    case "cond":
      sub(e.test, refused("a condition (truthiness)"))
      sub(e.then, position)
      sub(e.else, position)
      return
    case "object": {
      // The literal of a holder record (T-P0-79): its carrier field is the record's slot, and its other fields hold no
      // `unknown` value. Every other record's stored `unknown` value is a passthrough.
      const holder = holderOf(e.type, w) !== undefined
      for (const f of e.fields) sub(f.value, holder ? ADMITTED : refused(`the field \`${f.name}\` of an object literal (a stored \`unknown\` value)`))
      return
    }
    case "spreadUpdate":
      sub(e.base, refused("a spread base"))
      for (const f of e.fields) sub(f.value, refused(`the field \`${f.name}\` of an object literal (a stored \`unknown\` value)`))
      return
    case "spreadMerge":
      for (const source of e.sources) objectSource(source, sub)
      return
    case "array": {
      // The holder records of a list literal of them (T-P0-79); a spread copies a list, which is not admitted.
      const holders = isHolderList(e.type, w)
      for (const item of e.items) sub(item.value, holders && item.k === "item" ? ADMITTED : refused("an element of an array literal (a stored `unknown` value)"))
      return
    }
    case "lambda":
      for (const param of e.params) {
        if (!admittedShape(param.type, w)) {
          w.out.push({ reason: `the callback parameter \`${param.name}\` holds an \`unknown\` value inside a ${param.type.k} type`, span: e.span })
          return
        }
      }
      if (Array.isArray(e.body)) stmts(e.body as readonly TsirStmt[], w)
      else sub(e.body as TsirExpr, ADMITTED)
      return
    case "typeTest":
      sub(e.arg, ADMITTED)
      return
    case "assumeCast":
      sub(e.arg, refused("the operand of a cast or a non-null assertion"))
      return
    case "yieldStar":
      sub(e.arg, refused("a `yield*` operand"))
      return
  }
}

type ObjectSourceOf = Extract<TsirExpr, { readonly k: "spreadMerge" }>["sources"][number]

function objectSource(source: ObjectSourceOf, sub: (child: TsirExpr, at: Position) => void): void {
  switch (source.k) {
    case "props":
      for (const f of source.fields) sub(f.value, refused(`the field \`${f.name}\` of an object literal (a stored \`unknown\` value)`))
      return
    case "spread":
      sub(source.value, refused("a spread source"))
      return
    case "when":
      sub(source.test, refused("a condition (truthiness)"))
      for (const s of source.then) objectSource(s, sub)
      for (const s of source.else) objectSource(s, sub)
      return
  }
}

/** The located TSL-E101 of a use of an `unknown` value that does not inspect it (T-P0-45), recorded in the module's
 * diagnostics with the type code's own title and hint. */
export function refuseUnknownUse(ctx: LowerContext, use: UnknownUseRefusal): Diagnostic {
  const text = typeCodeText("TSL-E101")
  const diagnostic = { code: "TSL-E101", category: "error", message: `${text.title}: ${use.reason}`, span: use.span, hint: text.hint } as Diagnostic
  ctx.diagnostics.push(diagnostic)
  return diagnostic
}
