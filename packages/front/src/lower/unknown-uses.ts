import { isUnknownType, mentionsUnknown, recordOf, recordsOf, typeTable, unaliased } from "@ts-lean/tsir"
import { builtinCallOf, formOfValue } from "@ts-lean/tsir/builtins"
import type { BuiltinFacts } from "@ts-lean/tsir/builtins"
import type { DeclTable } from "@ts-lean/tsir"

import { typeCodeText } from "../types.ts"
import { holdsUnknown } from "../unknown-holders.ts"
import type { LowerContext } from "./context.ts"
import type { Diagnostic, LocalId, SourceSpan, TsirExpr, TsirParam, TsirStmt, TsirType } from "@ts-lean/tsir"

/** The uses of `unknown` values a declaration may make (T-P0-45, H-14).
 *
 * The type mapper admits `unknown` as the carrier `TsLean.Unknown` (`UNKNOWN_TYPE`); this pass decides, over the lowered
 * declaration, whether every use of a value whose type mentions it INSPECTS the value or PASSES IT THROUGH. An inspection
 * is a use whose meaning the carrier answers for every JavaScript value: `typeof v`, `Array.isArray(v)`, `v === null` /
 * `v === undefined` (and `!==`), `Object.hasOwn(v, k)` / `Object.keys(v)` / `Object.values(v)` / `k in v` (the `:unknown` forms; `in`: T-P0-77),
 * `v[k]` on a value narrowed to an object and `xs.length` / `xs[i]` / an element callback on a list of `unknown` values,
 * `xs.includes(v)` (SameValueZero over the carrier). A conditional expression is transparent: its arms are judged at its
 * own position.
 *
 * The PASSTHROUGH (T-P0-46, the passthrough slice of H-14's one construct): a value of a shape that holds `unknown`
 * values only where the program carries them ({@link admittedShape}: the carrier itself, a list, an option or a tuple of
 * such shapes, a function type over them, a plain record whose every field is one, a union of such records, a
 * string-keyed map of them) may be bound (`const`, `let`, a parameter, a callback parameter), handed to a user function
 * (whose own body is judged by this pass), returned, and stored in a record: a record literal stores its values (`{
 * params }`, a conditional spread `...(p === undefined ? {} : { p })`), a spread copies a passthrough record, and a field
 * read takes a value out of one, judged as any other value of its type. `types.ts#mapPropertyField` maps a field typed
 * `unknown` of a plain record (an interface, an alias, an object type), required or optional, to the carrier; an
 * optional one is `Option TsLean.Unknown`, `none` for an absent key. The read of an OPTIONAL `unknown` field is refused:
 * `o.x` is `undefined` for an absent key and for a key present with `undefined` alike, which the option keeps apart, and
 * no read is modelled on it yet.
 *
 * Every other use is refused TSL-E101, naming the use: an element of an array literal of bare `unknown` values, an
 * argument of a library call that is no `:unknown` form (a Map's or a Set's update or read included), comparing two
 * values by `===` (identity, R-Identity), truthiness, a ToString, a numeric operand, a property read of an unnarrowed
 * value, a cast, an assignment, a thrown or a caught value (the thrown-value boundary: T-P0-18/T-P0-33), and a binding
 * whose type holds `unknown` in a shape that is no passthrough (a set, a library type). A module constant holding an
 * `unknown` value is refused by `module.ts` (`typeHoldsUnknown`).
 *
 * A HOLDER record (T-P0-79) is a passthrough record a function keeps an `unknown` value in between two of its own
 * inspections (the explicit stack's frame `{ readonly value: unknown; readonly depth: number }`). A local list of them
 * is built by an array literal and kept by `push`/`unshift`, and a record is taken out by `pop`/`shift` or an element
 * read. A type holds `unknown` through its references too (`unknown-holders.ts#holdsUnknown`). Whether the list updates
 * are admitted at all is the receiver-mutation pass's judgement (`receiver-mutation.ts#admittedLocalBuilders`,
 * TSL-E313). */

/** A refused use: the reason and the span of the expression used. */
export interface UnknownUseRefusal {
  readonly reason: string
  readonly span: SourceSpan
}

/** Does a local builder's update keep only elements, or take one out: its first argument, if it has any, is stored as an
 * element (`push`, `unshift`; not `splice`, whose first is an index), or its result is the element removed (`pop`, `shift`)? */
const updatesElements = (facts: BuiltinFacts): boolean =>
  facts.rebinds === "take" || (facts.rebinds === "update" && facts.valueArgs.some((flow) => flow.arg === 0 && flow.into === "element"))

/** One walk: the module's declarations (for the judgements that follow references), the caught locals, the refusals. */
interface Walk {
  readonly decls: DeclTable
  readonly caught: Set<LocalId>
  readonly out: UnknownUseRefusal[]
}

/** {@link holdsUnknown} over the walk's declarations. */
const holds = (type: TsirType, w: Walk): boolean => holdsUnknown(type, w.decls)

/** The passthrough record `type` names (aliases followed): a record that holds an `unknown` value and whose every field is
 * a passthrough shape ({@link admittedShape}); else `undefined`. (T-P0-79's holder record, the explicit stack's frame
 * `{ readonly value: unknown; readonly depth: number }`, is one.) */
function holderOf(type: TsirType, w: Walk): ReturnType<typeof recordOf> {
  const record = recordOf(unaliased(type, w.decls), w.decls)
  if (record === undefined) return undefined
  return holds(type, w) && admittedShape(type, w) ? record : undefined
}

/** A list of `unknown` values (`List Unknown`, the carrier's own `arr` payload). */
const isUnknownListType = (type: TsirType): boolean => type.k === "array" && isUnknownType(type.elem)

/** A list of holder records (`Array<Frame>`, `readonly Frame[]`). */
function isHolderList(type: TsirType, w: Walk): boolean {
  const t = unaliased(type, w.decls)
  return t.k === "array" && holderOf(t.elem, w) !== undefined
}

/** The declarations one judgement of a type has met ({@link admittedShape}): `admitted` as a passthrough shape, `free` where no
 * `unknown` value may be ({@link holdsUnknown}'s set). */
interface Met {
  readonly admitted: Set<string>
  readonly free: Set<string>
}

/** Is `type` a PASSTHROUGH shape, one a binding (a parameter, a result, a local, a callback parameter) may hold an
 * `unknown` value in (T-P0-46): a type that holds no `unknown` value, the carrier itself, a list, an option or a tuple of
 * passthrough shapes, a function type over them (a callback), a plain record whose every field is one, a union of such
 * records, an alias of one, a map whose keys hold no `unknown` value and whose values are one? A set, a library type and a
 * function type that throws are not when they hold an `unknown` value.
 *
 * A declaration met again adds nothing: it is either on the path (a recursive record), or it was judged to its end and
 * admitted, since the first shape that is not admitted ends the whole judgement. The same goes for the positions that must
 * hold no `unknown` value, which share one set. So each declaration is read once for either question, however many paths
 * lead to it (T-P6-348). */
function admittedShape(type: TsirType, w: Walk, met: Met = { admitted: new Set(), free: new Set() }): boolean {
  const shape = (t: TsirType): boolean => admittedShape(t, w, met)
  const holdsNone = (t: TsirType): boolean => !holdsUnknown(t, w.decls, met.free)
  switch (type.k) {
    case "array":
      return shape(type.elem)
    case "option":
      return shape(type.some)
    case "tuple":
      return type.elems.every(shape)
    case "fn":
      return type.throws === null ? type.params.every(shape) && shape(type.result) : holdsNone(type)
    case "map":
      // A string-keyed bag (`Record<string, unknown>`, T-P2-25's `map`) passed as it is; its keys hold no `unknown` value.
      // Every read or update of it is a library row with no `unknown` form, refused at its use.
      return holdsNone(type.key) && shape(type.value)
    case "set":
    case "lib":
      return holdsNone(type)
    case "ref": {
      if (met.admitted.has(type.decl)) return true
      met.admitted.add(type.decl)
      const decl = typeTable(w.decls).decl(type.decl)
      switch (decl?.k) {
        case "record":
          return decl.fields.every((f) => shape(f.type))
        case "alias":
          return shape(decl.target)
        case "union":
          return decl.variants.every((v) => shape({ k: "ref", decl: v.record }))
        case "typeofUnion":
          return decl.members.every(shape)
        default:
          // An enum, or an id the table does not resolve: neither holds an `unknown` value.
          return true
      }
    }
    default:
      // The carrier itself, or a type with nothing inside it.
      return true
  }
}

/** The value a read finds at a receiver of type `type`: the receiver itself, or the payload of one that may be `undefined`,
 * `null` or both (aliases followed). Only a link of an optional chain reads such a receiver (`xs?.[i]`, `e?.f`, `e?.xs[i]`;
 * the checker rejects any other read), and either nil skips the read, whose value is then `undefined` (ECMA-262 §13.3.9): no
 * use of an `unknown` value. So a chained read is judged as the same read of the payload (T-P6-210). */
function presentType(type: TsirType, w: Walk): TsirType {
  const t = unaliased(type, w.decls)
  return t.k === "option" ? unaliased(t.some, w.decls) : t
}

/** The records `type` names ({@link presentType}): a record, or a union's variant records. */
function passthroughRecords(type: TsirType, w: Walk): ReturnType<typeof recordsOf> {
  return recordsOf(presentType(type, w), w.decls)
}

/** Is `type`, a record literal's own type, a passthrough record the module declares? A literal whose record does not
 * resolve (a refused declaration, a class whose type is refused) stores its `unknown` values nowhere the model has: each
 * one is refused as a stored value, as before T-P0-46. */
function storesPassthrough(type: TsirType, w: Walk): boolean {
  return passthroughRecords(type, w).length > 0 && admittedShape(type, w)
}

/** Is `type` a record, a union of records or an option of one with a field `name` that is OPTIONAL and typed the
 * carrier? Its read is refused (T-P0-46): `o.x` is `undefined` for an absent key and for a key present with `undefined`
 * alike, which the carrier's option keeps apart. */
function optionalUnknownField(type: TsirType, name: string, w: Walk): boolean {
  return passthroughRecords(type, w).some((r) => r.fields.some((f) => f.name === name && f.optional && isUnknownType(f.type)))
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
      if (!admittedShape(s.type, w)) {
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
  if (call === undefined || call.ref.owner !== "Array" || !updatesElements(call.row.facts)) return false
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
      // `xs.length` of a list of passthrough values, `t.length` of a tuple of them (its arity, whatever the members are,
      // T-P6-216), a field of a passthrough record (T-P0-79, T-P0-46) but an optional `unknown` one; every other property read
      // of an `unknown` value is no inspection.
      const obj = e.obj.type
      if (holds(obj, w) && optionalUnknownField(obj, e.name, w)) {
        w.out.push({ reason: `a read of the optional \`unknown\` field \`.${e.name}\` (an absent key and a key present with \`undefined\` read alike, which the carrier's option keeps apart; T-P0-46 passes the field through, it does not read it)`, span: e.span })
        return
      }
      const held = presentType(obj, w).k
      const read = (e.name === "length" && (held === "array" || held === "tuple")) || passthroughRecords(obj, w).length > 0
      const admitted = read && admittedShape(obj, w)
      sub(e.obj, admitted ? ADMITTED : refused(`the object of the property read \`.${e.name}\``))
      return
    }
    case "index": {
      // `o[k]` of an `unknown` value narrowed to an object (a string key), `xs[i]` of a list or `t[i]` of a tuple of
      // passthrough values (T-P0-79, T-P0-46): the element read is judged at its own position.
      const arr = e.arr.type
      const list = presentType(arr, w).k
      const admitted = (isUnknownType(arr) && e.index.type.k === "str") || ((list === "array" || list === "tuple") && admittedShape(arr, w))
      sub(e.arr, admitted ? ADMITTED : refused("the object of an element read"))
      sub(e.index, refused("an element-read key"))
      return
    }
    case "call":
      // A user function may take a passthrough value (its own body is judged, T-P0-46).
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
      const inspecting = formOfValue(e.form)?.unknownOperands === "inspected"
      const at = inspecting || passthroughCall(e, w) ? ADMITTED : refused(`an argument of the library call \`${e.model}\``)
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
      // The literal of a passthrough record (T-P0-79, T-P0-46): it stores its `unknown` values in their fields.
      const stored = storesPassthrough(e.type, w)
      for (const f of e.fields) sub(f.value, stored ? ADMITTED : refused(`the field \`${f.name}\` of an object literal (a stored \`unknown\` value)`))
      return
    }
    case "spreadUpdate": {
      const stored = storesPassthrough(e.type, w)
      sub(e.base, stored ? ADMITTED : refused("a spread base"))
      for (const f of e.fields) sub(f.value, stored ? ADMITTED : refused(`the field \`${f.name}\` of an object literal (a stored \`unknown\` value)`))
      return
    }
    case "spreadMerge": {
      const stored = storesPassthrough(e.type, w)
      for (const source of e.sources) objectSource(source, stored, sub)
      return
    }
    case "array": {
      // The holder records of a list literal of them (T-P0-79), a passthrough tuple or a list of passthrough tuples or
      // records (T-P6-74); a spread copies a list, which is not admitted.
      const stored = isHolderList(e.type, w) || storesInLiteral(e.type, w)
      for (const item of e.items) sub(item.value, stored && item.k === "item" ? ADMITTED : refused("an element of an array literal (a stored `unknown` value)"))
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

/** A source of a merged record literal; `stored`: the literal's own type is a passthrough record (T-P0-46), so its
 * sources store their `unknown` values in it. */
function objectSource(source: ObjectSourceOf, stored: boolean, sub: (child: TsirExpr, at: Position) => void): void {
  switch (source.k) {
    case "props":
      for (const f of source.fields) sub(f.value, stored ? ADMITTED : refused(`the field \`${f.name}\` of an object literal (a stored \`unknown\` value)`))
      return
    case "spread":
      sub(source.value, stored ? ADMITTED : refused("a spread source"))
      return
    case "when":
      sub(source.test, refused("a condition (truthiness)"))
      for (const s of source.then) objectSource(s, stored, sub)
      for (const s of source.else) objectSource(s, stored, sub)
      return
  }
}

/** Is `e` a library call that moves values of a passthrough shape without inspecting them (its row's `unknownOperands`,
 * T-P6-74), whose receiver, arguments and result are passthrough shapes ({@link admittedShape})? Then each is admitted at
 * the call and judged at its own uses: a callback's parameters and body by the `lambda` case, and a `filter` callback
 * returns a boolean (`elementCallbackForm`'s predicate rule), so the call tests no `unknown` value for truthiness. A form
 * that keeps the receiver's elements is refused when its type says otherwise ({@link keepsElement}). Every other library
 * call over an `unknown` value stays refused. */
function passthroughCall(e: Extract<TsirExpr, { readonly k: "libCall" }>, w: Walk): boolean {
  const operands = formOfValue(e.form)?.unknownOperands
  if ((operands !== "moved" && operands !== "kept") || !admittedShape(e.type, w)) return false
  if (e.receiver !== null && !admittedShape(e.receiver.type, w)) return false
  if (operands === "kept" && (e.receiver === null || !keepsElement(e.receiver.type, e.type, w))) return false
  return e.args.every((a) => admittedShape(a.type, w))
}

/** Does a `filter` over a list of `receiver` keep its elements as they are, at the result `result` (T-P6-74)? The
 * result's element is the receiver's, or the payload of an optional receiver element (`(W | undefined)[]` kept as `W[]`
 * by a presence predicate, which the translator unwraps). A type predicate that narrows anything else (`x is string`
 * over `unknown[]`, `p is [string, string]` over pairs, an inferred `typeof c === "number"`) would type the result at the
 * narrowed element while `filterM` keeps the receiver's: refused (TSL-E101 at the call). */
function keepsElement(receiver: TsirType, result: TsirType, w: Walk): boolean {
  const r = unaliased(receiver, w.decls)
  const t = unaliased(result, w.decls)
  if (r.k !== "array" || t.k !== "array") return false
  if (sameType(r.elem, t.elem, w)) return true
  const elem = unaliased(r.elem, w.decls)
  return elem.k === "option" && sameType(elem.some, t.elem, w)
}

/** Structural equality of two types, aliases resolved at every level (nominal declarations compared by name). */
function sameType(a: TsirType, b: TsirType, w: Walk): boolean {
  const x = unaliased(a, w.decls)
  const y = unaliased(b, w.decls)
  if (x.k !== y.k) return false
  switch (x.k) {
    case "array":
      return sameType(x.elem, (y as typeof x).elem, w)
    case "option":
      return sameType(x.some, (y as typeof x).some, w)
    case "tuple": {
      const ys = (y as typeof x).elems
      return x.elems.length === ys.length && x.elems.every((t, i) => sameType(t, ys[i]!, w))
    }
    case "map": {
      const m = y as typeof x
      return x.plain === m.plain && sameType(x.key, m.key, w) && sameType(x.value, m.value, w)
    }
    default:
      return JSON.stringify(x) === JSON.stringify(y)
  }
}

/** Does an array literal of type `type` store its `unknown` values in a passthrough shape (T-P6-74)? A tuple of
 * passthrough shapes (`readonly [string, unknown]`), or a list of passthrough shapes whose element is no bare `unknown`
 * (a list of such tuples or records). A list literal of bare `unknown` values (`[v]` as `unknown[]`) stays refused: an
 * element of an array literal of bare `unknown` values is not modelled (spec 008 TSL-E101). */
function storesInLiteral(type: TsirType, w: Walk): boolean {
  const t = unaliased(type, w.decls)
  if (t.k === "tuple") return admittedShape(t, w)
  return t.k === "array" && !isUnknownType(t.elem) && admittedShape(t, w)
}

/** The located TSL-E101 of a use of an `unknown` value that does not inspect it (T-P0-45), recorded in the module's
 * diagnostics with the type code's own title and hint. */
export function refuseUnknownUse(ctx: LowerContext, use: UnknownUseRefusal): Diagnostic {
  const text = typeCodeText("TSL-E101")
  const diagnostic = { code: "TSL-E101", category: "error", message: `${text.title}: ${use.reason}`, span: use.span, hint: text.hint } as Diagnostic
  ctx.diagnostics.push(diagnostic)
  return diagnostic
}
