import { isUnknownType, mentionsUnknown } from "@ts-lean/tsir"
import type { FormId } from "@ts-lean/tsir/builtins"

import { typeCodeText } from "../types.ts"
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
 * of a list. */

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

/** Is `type` a shape a binding (a parameter, a result, a local) may hold an `unknown` value in: the carrier itself, a
 * list of it, a function type over such shapes (a callback), or a type that does not mention it? */
function admittedShape(type: TsirType): boolean {
  if (!mentionsUnknown(type)) return true
  if (isUnknownType(type)) return true
  if (type.k === "array") return isUnknownType(type.elem)
  if (type.k === "fn") return type.params.every(admittedShape) && admittedShape(type.result) && type.throws === null
  return false
}

/** The position an expression is used in, as the refusal names it. */
type Position =
  | { readonly k: "admitted" }
  | { readonly k: "refused"; readonly what: string }

const ADMITTED: Position = { k: "admitted" }
const refused = (what: string): Position => ({ k: "refused", what })

/** Judge a lowered declaration: its parameters, its body and its result. The first refused use, in source order of the
 * walk, or `undefined` when every use of an `unknown` value inspects it. */
export function unknownUseRefusal(params: readonly TsirParam[], body: readonly TsirStmt[] | TsirExpr, result: TsirType | null, span: SourceSpan): UnknownUseRefusal | undefined {
  for (const param of params) {
    if (!admittedShape(param.type)) return { reason: `the parameter \`${param.name}\` holds an \`unknown\` value inside a ${param.type.k} type`, span }
  }
  if (result !== null && !admittedShape(result)) return { reason: `the result holds an \`unknown\` value inside a ${result.k} type`, span }
  const caught = new Set<LocalId>()
  const out: UnknownUseRefusal[] = []
  if (Array.isArray(body)) stmts(body as readonly TsirStmt[], caught, out)
  else expr(body as TsirExpr, ADMITTED, caught, out)
  const first = out[0]
  // A `let` without an initialiser has no span of its own: the declaration's.
  return first !== undefined && first.span.file === "" ? { ...first, span } : first
}

function stmts(list: readonly TsirStmt[], caught: Set<LocalId>, out: UnknownUseRefusal[]): void {
  for (const s of list) stmt(s, caught, out)
}

function stmt(s: TsirStmt, caught: Set<LocalId>, out: UnknownUseRefusal[]): void {
  switch (s.k) {
    case "let":
      if (!admittedShape(s.type)) {
        out.push({ reason: `the local \`${s.name}\` holds an \`unknown\` value inside a ${s.type.k} type`, span: s.init?.span ?? spanOfFirst(s) })
        return
      }
      if (s.init !== null) expr(s.init, ADMITTED, caught, out)
      return
    case "assign":
      expr(s.value, refused("the value of an assignment (a stored `unknown` value)"), caught, out)
      return
    case "expr":
      expr(s.expr, refused("a discarded expression statement"), caught, out)
      return
    case "if":
      expr(s.cond, refused("a condition (truthiness)"), caught, out)
      stmts(s.then, caught, out)
      stmts(s.else, caught, out)
      return
    case "switch":
      expr(s.scrutinee, refused("a `switch` scrutinee (identity)"), caught, out)
      for (const c of s.cases) stmts(c.body, caught, out)
      if (s.default !== null) stmts(s.default, caught, out)
      return
    case "forOf":
      expr(s.iterable, refused("a `for…of` iterable"), caught, out)
      stmts(s.body, caught, out)
      return
    case "loop":
      stmts(s.init, caught, out)
      if (s.cond !== null) expr(s.cond, refused("a loop condition"), caught, out)
      stmts(s.update, caught, out)
      stmts(s.body, caught, out)
      return
    case "break":
    case "continue":
      return
    case "return":
      if (s.value !== null) expr(s.value, ADMITTED, caught, out)
      return
    case "throw":
      expr(s.value, refused("a thrown value"), caught, out)
      return
    case "try":
      if (s.catchBinding !== null) caught.add(s.catchBinding)
      stmts(s.body, caught, out)
      if (s.handler !== null) stmts(s.handler, caught, out)
      if (s.finalizer !== null) stmts(s.finalizer, caught, out)
      return
    case "genBlock":
      stmts(s.body, caught, out)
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

/** The TSL-E101 reason for an `unknown` value used as `what` (the lowering's own refusals of a conversion use it too). */
export function unknownUseReason(what: string): string {
  return `an \`unknown\` value used as ${what}: only an inspected \`unknown\` is admitted (\`typeof\`, \`Array.isArray\`, \`=== null\` / \`=== undefined\`, \`Object.hasOwn\` / \`keys\` / \`values\`, an element or property read after narrowing, \`includes\`, a pass to a function that accepts it)`
}

/** Judge `e` used at `position`, then its sub-expressions at the positions `e` gives them. */
function expr(e: TsirExpr, position: Position, caught: Set<LocalId>, out: UnknownUseRefusal[]): void {
  if (e.k === "var" && caught.has(e.ref as LocalId) && mentionsUnknown(e.type)) {
    out.push({ reason: "a caught value is `unknown`: the thrown-value boundary is not an inspected `unknown` (T-P0-18, T-P0-33)", span: e.span })
    return
  }
  if (mentionsUnknown(e.type) && position.k === "refused" && e.k !== "cond") {
    out.push({ reason: unknownUseReason(position.what), span: e.span })
    return
  }
  const sub = (child: TsirExpr, at: Position): void => expr(child, at, caught, out)
  switch (e.k) {
    case "lit":
    case "libConst":
    case "var":
      return
    case "field":
      // `xs.length` of a list of `unknown` values; every other property read of an `unknown` value is no inspection.
      sub(e.obj, e.name === "length" && e.obj.type.k === "array" && isUnknownType(e.obj.type.elem) ? ADMITTED : refused(`the object of the property read \`.${e.name}\``))
      return
    case "index": {
      // `o[k]` of an `unknown` value narrowed to an object (a string key), `xs[i]` of a list of them.
      const arr = e.arr.type
      const admitted = (isUnknownType(arr) && e.index.type.k === "str") || (arr.k === "array" && isUnknownType(arr.elem))
      sub(e.arr, admitted ? ADMITTED : refused("the object of an element read"))
      sub(e.index, refused("an element-read key"))
      return
    }
    case "call":
      for (const a of e.args) sub(a, ADMITTED)
      return
    case "libCall": {
      const inspecting = e.form !== null && INSPECTING_FORMS.has(e.form)
      const at = inspecting ? ADMITTED : refused(`an argument of the library call \`${e.model}\``)
      if (e.receiver !== null) sub(e.receiver, at)
      for (const a of e.args) sub(a, at)
      return
    }
    case "extCall":
      if (e.receiver !== undefined) sub(e.receiver, refused(`the receiver of the external \`${e.ext}\``))
      for (const a of e.args) sub(a, refused(`an argument of the external \`${e.ext}\``))
      return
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
    case "object":
      for (const f of e.fields) sub(f.value, refused(`the field \`${f.name}\` of an object literal (a stored \`unknown\` value)`))
      return
    case "spreadUpdate":
      sub(e.base, refused("a spread base"))
      for (const f of e.fields) sub(f.value, refused(`the field \`${f.name}\` of an object literal (a stored \`unknown\` value)`))
      return
    case "spreadMerge":
      for (const source of e.sources) objectSource(source, sub)
      return
    case "array":
      for (const item of e.items) sub(item.value, refused("an element of an array literal (a stored `unknown` value)"))
      return
    case "lambda":
      for (const param of e.params) {
        if (!admittedShape(param.type)) {
          out.push({ reason: `the callback parameter \`${param.name}\` holds an \`unknown\` value inside a ${param.type.k} type`, span: e.span })
          return
        }
      }
      if (Array.isArray(e.body)) stmts(e.body as readonly TsirStmt[], caught, out)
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
