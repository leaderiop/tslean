import { builtinCallOf, DATE_FORM_MEMBERS } from "@ts-lean/tsir/builtins"
import type { LOCAL_BUILDER_MEMBERS } from "@ts-lean/tsir/builtins"
import { exprParts, FIELD_ROLES, stmtParts, type TsirExpr, type TsirFunction, type TsirStmt, type TsirType } from "@ts-lean/tsir"
import type { FacadeEmission } from "./facade.ts"
import { FACADE, setKey } from "./facade.ts"

/** Local builders as rebindings (T-P2-31, spec 007 §4a, ADR-EL-012).
 *
 * `const out = []; for (…) out.push(x); return out` and `const groups = new Map(); … groups.set(k, v); return groups`
 * update a value the function allocated and no other name holds. The value semantics has no in-place update, but it
 * does not need one there: the update of an OWNED, NON-ESCAPING local is the rebinding of that local to the updated
 * value, `out := out ++ [x]`, `groups := JsMap.set groups k v`. The front end decides which calls those are
 * (`admittedLocalBuilders`, `packages/front/src/lower/receiver-mutation.ts`: a fresh local, never assigned, never
 * aliased, captured or handed out except by `return`), so `TSL-E313` refuses every other receiver-mutating call on a
 * local; the get-then-push idiom (`const e = m.get(k); … e.push(r)`) reaches this module already rewritten as a `set`
 * of the map (`desugarMapWriteBacks`).
 *
 * This module is the translator's side: which statement is a rebinding ({@link localBuilderRebindings}), the term each
 * member's update is ({@link REBINDINGS}), and the body in which those statements are assignments of the local
 * ({@link rebindStatements}), so that every rule the emitter has for an assigned local applies unchanged: `let mut`,
 * the state a loop carries (`TsLean.Loop.run`, `for … in` over a `let mut`), the state a `try` carries to its handler.
 * A receiver-mutating call on a bare local that is not a rebinding has no emission: `emitExpr` refuses it (`TSL-E500`),
 * never drops the update the way an opaque call bound to `_` would. */

/** One update: its Lean function, whether it is fallible, and its arguments (the receiver included). */
export interface RebindingCall {
  /** The local's current value, as an application argument. */
  readonly receiver: string
  /** The arguments, as application arguments (parenthesised), in source order. */
  readonly args: readonly string[]
  /** The same arguments, unparenthesised (a list literal separates them with commas). */
  readonly bareArgs: readonly string[]
  /** The local's type, aliases followed. */
  readonly type: TsirType
  /** The Lean spelling of the local's type. */
  readonly leanType: string
}

export type RebindingRow = (call: RebindingCall) => FacadeEmission

const listOf = (bare: readonly string[]): string => `(TsLean.List.ofArray [${bare.join(", ")}])`

/** A map's or a set's keyed update: the key wrapped in the `JsKey` its key type names, the fallible `…M` variant over
 * number keys (two erased `frac` keys cannot be told apart, T-P1-21), as `Set.has` and `Map.new:entries` do. */
const keyed = (pure: string, fallible: string, valueArgs: number): RebindingRow => (call) => {
  const key = call.type.k === "map" ? setKey(call.type.key) : call.type.k === "set" ? setKey(call.type.elem) : "TsLean.JsKey.str"
  const numeric = key === "TsLean.JsKey.num"
  return { fn: numeric ? fallible : pure, monadic: numeric, args: [call.receiver, `(${key} ${call.args[0]})`, ...call.args.slice(1, 1 + valueArgs)] }
}

/** The `Date` setters a local builder may be updated by (T-P6-53): the members of T-P6-52's `Date.setUTC` form, and of
 * T-P6-54's `Date.setLocal` (the local-time setters over the parametric zone, realm.8). */
const DATE_SETTERS: readonly string[] = [...DATE_FORM_MEMBERS].filter(([, row]) => FACADE[row.form].dateSetter === true).map(([member]) => member)

/** A `Date` setter's update (T-P6-53, spec 007 §4a): the cell of the new time value the setter returns,
 * `TsLean.JsDate.ofTime =<< TsLean.JsDate.<member> d a (some b | none) …`. ECMA-262 §21.4.4.27-36: each setter stores
 * `TimeClip(…)` in the [[DateValue]] slot and returns that same Number, so the rebound cell is `new Date(returned)`
 * (`ofTime` of a time value is that time value: TimeClip is the identity on one). The arguments are the facade's
 * (`facade.ts`, `Date.setUTC`, whose form takes at least one): the first as given, every later one an `Option`, `none` when absent (the date's own
 * field). Fallible like the setter itself (a non-integral argument fails `nonIntegral`). The member count of optional
 * arguments is the catalogue form's (`DATE_FORM_MEMBERS`, the lib signature's most arguments). */
const dateSetter = (member: string): RebindingRow => (call) => {
  const optional = (DATE_FORM_MEMBERS.get(member)?.maxArgs ?? 1) - 1
  const rest = Array.from({ length: optional }, (_, i) => (call.args[i + 1] === undefined ? "none" : `(some ${call.args[i + 1]})`))
  return { fn: `TsLean.JsDate.ofTime =<< TsLean.JsDate.${member}`, monadic: true, args: [call.receiver, call.args[0]!, ...rest] }
}

/** The catalogue's rebindable members (the `rebinds` fact, which the front end's receiver-mutation pass reads too). */
type BuilderMembers = typeof LOCAL_BUILDER_MEMBERS
/** One term for each rebindable member: a missing one and one the catalogue does not list are type errors. */
type RebindingRows = { readonly [O in keyof BuilderMembers]: { readonly [M in keyof BuilderMembers[O]]: RebindingRow } }
/** The members of `T` whose result, the element taken out, may be kept. */
type Taking<T> = { [M in keyof T]: T[M] extends "take" ? M : never }[keyof T]
type TakenRows = { readonly [O in keyof BuilderMembers as Taking<BuilderMembers[O]> extends never ? never : O]: { readonly [M in Taking<BuilderMembers[O]>]: string } }

/** The update term of each rebindable member, by the catalogue's canonical owner and member. Each is the
 * ECMA-262 effect of the member on its receiver, as a function of the receiver's value:
 *
 * - `push(…items)` appends the items in order (§23.1.3.23), `unshift(…items)` prepends them in order (§23.1.3.37);
 * - `pop()` removes the last element (§23.1.3.22), `shift()` the first (§23.1.3.27), and an empty array stays empty;
 * - `splice(start, deleteCount, …items)` replaces the clamped run by the items (§23.1.3.31, T-P2-139):
 *   `TsLean.Array.splice` (`lean/TsLean/Array.lean`) clamps `start` and `deleteCount` like Node, and fails `nonIntegral`
 *   on a fractional one the model erased, so the update is fallible; an omitted `deleteCount` deletes to the end
 *   (`posInf`, step 9). The front end admits only a `number` `start` and `deleteCount` (`rebindableArgs`);
 * - `Map#set(k, v)` / `delete(k)` / `clear()` (§24.1.3) and `Set#add(v)` / `delete(v)` / `clear()` (§24.2.4) are the
 *   `JsMap` / `JsSet` functional updates (`lean/TsLean/Map.lean`, `Set.lean`): an existing key keeps its position, a new
 *   one is appended, so insertion order is JavaScript's;
 * - `Date#setTime(t)` and `setUTC<Field>(…)` (§21.4.4.27-36, T-P6-53), and the local `set<Field>(…)` (§21.4.4.20-26,
 *   T-P6-54) store the new time value in the cell ({@link dateSetter}); their members are those of the setter forms, which
 *   `local-builder-rebinding.test.ts` compares with the catalogue's (a computed table has no keys for `tsc` to check). */
export const REBINDINGS: RebindingRows = {
  Array: {
    push: (call) => ({ fn: "TsLean.Array.concat", monadic: false, args: [call.receiver, listOf(call.bareArgs)] }),
    unshift: (call) => ({ fn: "TsLean.Array.concat", monadic: false, args: [listOf(call.bareArgs), call.receiver] }),
    pop: (call) => ({ fn: "_root_.List.dropLast", monadic: false, args: [call.receiver] }),
    shift: (call) => ({ fn: "_root_.List.tail", monadic: false, args: [call.receiver] }),
    splice: (call) => ({
      fn: "TsLean.Array.splice",
      monadic: true,
      args: [call.receiver, call.args[0] ?? "(TsLean.JsNum.int 0)", call.args[1] ?? (call.args.length === 0 ? "(TsLean.JsNum.int 0)" : "TsLean.JsNum.posInf"), listOf(call.bareArgs.slice(2))],
    }),
  },
  Map: {
    set: keyed("TsLean.JsMap.set", "TsLean.JsMap.setM", 1),
    delete: keyed("TsLean.JsMap.delete", "TsLean.JsMap.deleteM", 0),
    clear: (call) => ({ fn: `(TsLean.JsMap.empty : ${call.leanType})`, monadic: false, args: [] }),
  },
  Set: {
    add: keyed("TsLean.JsSet.add", "TsLean.JsSet.addM", 0),
    delete: keyed("TsLean.JsSet.delete", "TsLean.JsSet.deleteM", 0),
    clear: () => ({ fn: "TsLean.JsSet.empty", monadic: false, args: [] }),
  },
  Date: Object.fromEntries(DATE_SETTERS.map((member) => [member, dateSetter(member)])) as RebindingRows["Date"],
}

/** The element a TAKING call hands out (T-P0-79): `const x = xs.pop()` keeps the removed element, the last one or
 * `undefined` on an empty array (ECMA-262 §23.1.3.22), `xs.shift()` the first one (§23.1.3.27). Each is the Lean
 * `Option` of the element, read from the builder's value BEFORE its update (the rebinding follows it). The
 * members are the catalogue's `rebinds: "take"`. */
export const TAKEN_ELEMENTS: TakenRows = {
  Array: {
    pop: "_root_.List.getLast?",
    shift: "_root_.List.head?",
  },
}

/** The row of `owner`'s `member` in a table by owner and member, own properties only. */
function ownRow<Row>(table: { readonly [owner: string]: { readonly [member: string]: Row } }, owner: string, member: string): Row | undefined {
  const rows = Object.hasOwn(table, owner) ? table[owner] : undefined
  return rows !== undefined && Object.hasOwn(rows, member) ? rows[member] : undefined
}

/** The Lean function giving the element `owner`'s `member` takes out, own properties only. */
export function takenElementFn(owner: string, member: string): string | undefined {
  return ownRow<string>(TAKEN_ELEMENTS, owner, member)
}

/** The element reads {@link rebindStatements} put before a taking call's rebinding: a copy of the call node, keyed to the
 * rebinding it reads the builder of (`emitExpr` emits it as the {@link TAKEN_ELEMENTS} term of the builder's value). */
const TAKEN_READS = new WeakMap<TsirExpr, TakenRead>()

/** The read of a taken element: the rebinding that removes it, and the call the read is a copy of. What the program
 * records for the call by identity (the conversion of its value where it lands, T-P6-138) belongs to the read. */
export interface TakenRead {
  readonly rebinding: Rebinding
  readonly call: TsirExpr
}

/** The taken element `expr` reads, when `expr` is one of {@link TAKEN_READS}. */
export function takenReadOf(expr: TsirExpr): TakenRead | undefined {
  return TAKEN_READS.get(expr)
}

/** The row of `owner`'s `member`, own properties only (a member named like an `Object.prototype` property is no row). */
export function rebindingRow(owner: string, member: string): RebindingRow | undefined {
  return ownRow<RebindingRow>(REBINDINGS, owner, member)
}

/** Every Lean name a row may emit (`local-builder-rebinding.test.ts` elaborates each one in real Lean). */
export const REBINDING_NAMES: readonly string[] = [
  "TsLean.List.ofArray",
  "TsLean.Array.concat",
  "_root_.List.dropLast",
  "_root_.List.tail",
  "TsLean.Array.splice",
  "TsLean.JsNum.int",
  "TsLean.JsNum.posInf",
  "TsLean.JsMap.set",
  "TsLean.JsMap.setM",
  "TsLean.JsMap.delete",
  "TsLean.JsMap.deleteM",
  "TsLean.JsMap.empty",
  "TsLean.JsSet.add",
  "TsLean.JsSet.addM",
  "TsLean.JsSet.delete",
  "TsLean.JsSet.deleteM",
  "TsLean.JsSet.empty",
  "TsLean.JsKey.str",
  "TsLean.JsKey.num",
  "TsLean.JsKey.bool",
  "_root_.List.getLast?",
  "_root_.List.head?",
  "TsLean.JsDate.ofTime",
  ...DATE_SETTERS.map((member) => `TsLean.JsDate.${member}`),
]

/** A rebinding: the local the call updates, and the member (canonical owner and name) whose row emits it. */
export interface Rebinding {
  readonly local: string
  readonly owner: string
  readonly member: string
}

/** The local a receiver-mutating call writes when its receiver is a bare local (`l:`), with its owner and member;
 * `undefined` for any other call (a fresh or non-local receiver, a static writer, an indirect invocation). */
export function localWriteOf(expr: TsirExpr): Rebinding | undefined {
  const call = builtinCallOf(expr)
  const writes = call?.row.facts.writes
  if (call === undefined || writes === null || writes === undefined || writes.operand !== "receiver" || call.row.facts.indirect) return undefined
  const receiver = call.written
  if (receiver === null || receiver === undefined || receiver.k !== "var" || !String(receiver.ref).startsWith("l:")) return undefined
  return { local: String(receiver.ref), owner: call.ref.owner, member: call.ref.member }
}

/** The statement-kind children of a statement the function body runs in its own frame: every block but a `genBlock`'s
 * (lambda bodies are expressions, never visited here). */
function frameBlocks(s: TsirStmt): readonly (readonly TsirStmt[])[] {
  switch (s.k) {
    case "if":
      return [s.then, s.else]
    case "switch":
      return [...s.cases.map((c) => c.body), ...(s.default === null ? [] : [s.default])]
    case "forOf":
      return [s.body]
    case "loop":
      return [s.init, s.update, s.body]
    case "try":
      return [s.body, ...(s.handler === null ? [] : [s.handler]), ...(s.finalizer === null ? [] : [s.finalizer])]
    default:
      return []
  }
}

/** The block bodies of the lambdas that statement `s` holds outside its own {@link frameBlocks} (T-P2-140): in its
 * expressions, and anywhere in a `genBlock` it is or holds, but not inside another lambda (whose body is the frame that
 * reaches its own lambdas). An expression-bodied lambda declares no local; the lambdas in its body are searched. A node
 * kind the schema does not have is not searched: the emitter refuses it by name (`refusal.ts`, D-05 Decision 1). */
function lambdaBlocks(s: TsirStmt): readonly (readonly TsirStmt[])[] {
  const out: (readonly TsirStmt[])[] = []
  const inExpr = (e: TsirExpr): void => {
    if (!Object.hasOwn(FIELD_ROLES.expr, e.k)) return
    if (e.k === "lambda") {
      if (Array.isArray(e.body)) out.push(e.body as readonly TsirStmt[])
      else inExpr(e.body as TsirExpr)
      return
    }
    for (const part of exprParts(e)) if (!Array.isArray(part)) inExpr(part as TsirExpr)
  }
  const inStmt = (st: TsirStmt, inGen: boolean): void => {
    if (!Object.hasOwn(FIELD_ROLES.stmt, st.k)) return
    const gen = inGen || st.k === "genBlock"
    for (const part of stmtParts(st)) {
      if (!Array.isArray(part)) inExpr(part as TsirExpr)
      // A block of the frame is visited as the frame; a `genBlock`'s is no frame of a rebinding, only searched.
      else if (gen) for (const inner of part as readonly TsirStmt[]) inStmt(inner, true)
    }
  }
  inStmt(s, false)
  return out
}

/** The rebindings of `fn`: each receiver-mutating STATEMENT (`out.push(x);`, its result discarded) of a member of
 * {@link REBINDINGS}, and each TAKING call that is the whole initialiser of a `let` (`const frame = stack.pop()`, a member
 * of {@link TAKEN_ELEMENTS}, T-P0-79), whose receiver is a bare local declared by a `let` of the same frame, keyed by the
 * call. A frame is the function body or the block body of a lambda (T-P2-140: the lambda's emission rebinds its own
 * locals, `rebindStatements` over its body), never a `genBlock`, and a parameter is no such local. That the local is
 * owned, never aliased and used only in its own frame is the front end's judgement (`admittedLocalBuilders`), which this
 * reads off the program it extracted: such a call reaches the translator only when it was admitted. */
export function localBuilderRebindings(fn: Pick<TsirFunction, "body">): ReadonlyMap<TsirExpr, Rebinding> {
  const declared = new Set<string>()
  const found = new Map<TsirExpr, Rebinding>()
  const visit = (stmts: readonly TsirStmt[]): void => {
    for (const s of stmts) {
      if (s.k === "let") declared.add(String(s.id))
      if (s.k === "let" && s.init !== null) {
        const write = localWriteOf(s.init)
        if (write !== undefined && rebindingRow(write.owner, write.member) !== undefined && takenElementFn(write.owner, write.member) !== undefined) found.set(s.init, write)
      }
      if (s.k === "expr") {
        const write = localWriteOf(s.expr)
        if (write !== undefined && rebindingRow(write.owner, write.member) !== undefined) found.set(s.expr, write)
      }
      for (const block of frameBlocks(s)) visit(block)
      for (const block of lambdaBlocks(s)) visit(block)
    }
  }
  visit(fn.body)
  for (const [call, rebinding] of found) if (!declared.has(rebinding.local)) found.delete(call)
  return found
}

/** `body` with every rebinding statement an assignment of its local (`out := <update>`): the call node is kept as the
 * assigned value, and `emitExpr` emits it as the update ({@link REBINDINGS}). A taking `let` (`const frame =
 * stack.pop()`, T-P0-79) becomes the `let` of the element read (a copy of the call, {@link takenReadOf}) followed by the
 * assignment: JavaScript reads the element, then removes it. Pure; the blocks of a lambda or a `genBlock` are left as
 * they are: a lambda's emission applies this to its own body (T-P2-140), and no rebinding lies in a `genBlock`. */
export function rebindStatements(body: readonly TsirStmt[], rebindings: ReadonlyMap<TsirExpr, Rebinding>): readonly TsirStmt[] {
  if (rebindings.size === 0) return body
  const block = (stmts: readonly TsirStmt[]): TsirStmt[] => stmts.flatMap(statement)
  const statement = (s: TsirStmt): TsirStmt | TsirStmt[] => {
    switch (s.k) {
      case "expr": {
        const rebinding = rebindings.get(s.expr)
        return rebinding === undefined ? s : ({ k: "assign", target: { k: "local", local: rebinding.local }, value: s.expr } as unknown as TsirStmt)
      }
      case "let": {
        const rebinding = s.init === null ? undefined : rebindings.get(s.init)
        if (rebinding === undefined || s.init === null) return s
        const read = { ...s.init } as TsirExpr
        TAKEN_READS.set(read, { rebinding, call: s.init })
        return [{ ...s, init: read }, { k: "assign", target: { k: "local", local: rebinding.local }, value: s.init } as unknown as TsirStmt]
      }
      case "if":
        return { ...s, then: block(s.then), else: block(s.else) }
      case "switch":
        return { ...s, cases: s.cases.map((c) => ({ ...c, body: block(c.body) })), default: s.default === null ? null : block(s.default) }
      case "forOf":
        return { ...s, body: block(s.body) }
      case "loop":
        return { ...s, init: block(s.init), update: block(s.update), body: block(s.body) }
      case "try":
        return { ...s, body: block(s.body), handler: s.handler === null ? null : block(s.handler), finalizer: s.finalizer === null ? null : block(s.finalizer) }
      default:
        return s
    }
  }
  return block(body)
}
