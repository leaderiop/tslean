import { isUnknownType, walkExpr, walkStmts } from "@ts-lean/tsir"
import type { TsirConst, TsirExpr, TsirFunction, TsirStmt, TsirType } from "@ts-lean/tsir"
import { builtinConstant } from "@ts-lean/tsir/builtins"
import { placeRootId } from "./backward-mode.ts"
import type { DeclarationScope } from "./scope.ts"

/**
 * T-P0-76: a narrowed read of the `unknown` carrier as a match on its constructor.
 *
 * A guard that tests one constructor of a local's carrier (`typeof v === "string"`, `Array.isArray(v)`, `v === null`,
 * …), whose branch reads that local at the kind the guard narrows it to, is emitted as
 *
 *     match v with
 *     | .str v_kind_N => <the branch, where each such read is `v_kind_N`>
 *     | _ => <the other branch>
 *
 * so the guard's control flow is in the term: a proof reads the arm, where the extraction `(asStr v).getDM failModel`
 * of the guard-free emission needs an `asStr_isSome` lemma to discharge its failure branch. Inside the arm the carrier
 * IS `.str v_kind_N`, so `(TsLean.Unknown.asStr v).getDM f` is `pure v_kind_N` there: the two emissions compute the same
 * value on every input. Every narrowing no match expresses (a user predicate `isA(v)`, a narrowing that flows through
 * `&&` or `||`, a negated test, a local the declaration writes) keeps the extraction (`narrow` in `expr.ts`).
 */

/** The `TsLean.Unknown` extractor of the kind a narrowed `unknown` read is typed at (T-P0-45), or `undefined`. */
export function unknownExtractor(useType: TsirType): string | undefined {
  switch (useType.k) {
    case "str": return "TsLean.Unknown.asStr"
    case "num": return "TsLean.Unknown.asNum"
    case "bool": return "TsLean.Unknown.asBool"
    case "array": return isUnknownType(useType.elem) ? "TsLean.Unknown.asArr" : undefined
    // A plain object of `unknown` values (`Record<string, unknown>`, the `map` marked `plain`) where a user predicate narrowed
    // the value and the read lands at such a slot (T-P6-74): the `obj` constructor's fields as the string-keyed carrier.
    case "map": return useType.plain === true && useType.key.k === "str" && isUnknownType(useType.value) ? "TsLean.Unknown.asObj" : undefined
    // `v === null` / `v === undefined` held: the unit of that kind, extracted only when the carrier is that constructor.
    case "null": return "TsLean.Unknown.asNull"
    case "undef": return "TsLean.Unknown.asUndef"
    // A literal kind (a user predicate `v is "a"`): the value of its base kind, the carrier's own (a wrong narrowing of
    // the kind is a model failure; the value read is the one the program holds, never the literal substituted for it).
    case "lit": return typeof useType.value === "string" ? "TsLean.Unknown.asStr" : typeof useType.value === "number" ? "TsLean.Unknown.asNum" : "TsLean.Unknown.asBool"
    default: return undefined
  }
}

/** One constructor of the carrier a guard tests: its Lean pattern head, whether it holds a payload, and the extractor a
 * read narrowed to it uses (the match replaces exactly the reads of that extractor). */
interface Ctor {
  readonly ctor: string
  readonly payload: boolean
  readonly extractor: string
}

const ARR: Ctor = { ctor: ".arr", payload: true, extractor: "TsLean.Unknown.asArr" }
const NULL: Ctor = { ctor: ".null", payload: false, extractor: "TsLean.Unknown.asNull" }
const UNDEF: Ctor = { ctor: ".undef", payload: false, extractor: "TsLean.Unknown.asUndef" }

const CTOR_OF_TYPEOF: Readonly<Record<string, Ctor>> = {
  string: { ctor: ".str", payload: true, extractor: "TsLean.Unknown.asStr" },
  number: { ctor: ".num", payload: true, extractor: "TsLean.Unknown.asNum" },
  boolean: { ctor: ".bool", payload: true, extractor: "TsLean.Unknown.asBool" },
  undefined: UNDEF,
}

/** A guard the match expresses: the tested local and the constructor the guard holds on. */
export interface CarrierGuard extends Ctor {
  readonly id: string
}

/** The local a match may be written on: a local of the declaration declared `unknown` (whatever the checker narrowed
 * the tested read to, the Lean value is the carrier), that the declaration never writes (a write in the branch, or in a closure the branch calls, would make the arm's payload
 * stale where the extraction reads the current value). */
function matchable(e: TsirExpr, ctx: DeclarationScope): string | undefined {
  if (e.k !== "var") return undefined
  const id = String(e.ref)
  const declared = ctx.locals.get(id)
  if (declared === undefined || !isUnknownType(declared)) return undefined
  if (ctx.writtenBack.has(id) || assignsLocal(ctx.names.source, id)) return undefined
  return id
}

/** Does the declaration (its body and its specs, or a constant's value; lambdas included) assign a place rooted at the local
 * `id`? */
export function assignsLocal(declaration: TsirFunction | TsirConst, id: string): boolean {
  let found = false
  const visitor = { stmt: (s: TsirStmt): void => { if (s.k === "assign" && placeRootId(s.target) === id) found = true } }
  if ("body" in declaration) {
    walkStmts(declaration.body, visitor)
    for (const spec of [...(declaration.specs?.requires ?? []), ...(declaration.specs?.ensures ?? [])]) walkExpr(spec, visitor)
  } else walkExpr(declaration.value, visitor)
  return found
}

/** A nil constant (`null`, `undefined`): an operand with no bindings of its own, so the test is the constructor alone (an
 * operand only TYPED `null` / `undefined`, a call, keeps its own emission and the extraction). */
function nilConst(e: TsirExpr): "null" | "undef" | undefined {
  if (e.k === "libConst" && builtinConstant(e.model)?.value === "undefined") return "undef"
  if (e.k === "lit" && e.value === null) return "null"
  return undefined
}

/** The constructor test `test` is, on a matchable local, or `undefined` (any other test keeps the extraction). */
export function carrierGuard(test: TsirExpr, ctx: DeclarationScope): CarrierGuard | undefined {
  const on = (subject: TsirExpr, ctor: Ctor | undefined): CarrierGuard | undefined => {
    if (ctor === undefined) return undefined
    const id = matchable(subject, ctx)
    return id === undefined ? undefined : { id, ...ctor }
  }
  if (test.k === "typeTest") {
    if (test.op === "typeof") return test.value === null ? undefined : on(test.arg, CTOR_OF_TYPEOF[test.value])
    // `v === null` / `v === undefined` reach the translator as `eq` (below), never as a `typeTest` of the front-end.
    return test.op === "isArray" ? on(test.arg, ARR) : undefined
  }
  if (test.k === "eq" && !test.negate) {
    const lNil = nilConst(test.l)
    const rNil = nilConst(test.r)
    if ((lNil === undefined) === (rNil === undefined)) return undefined
    return on(lNil === undefined ? test.l : test.r, (lNil ?? rNil) === "null" ? NULL : UNDEF)
  }
  return undefined
}

/** Does `node` (a branch: a list of statements, or an expression) read the local `id` at a kind whose extractor is
 * `extractor` (a read the match would replace)? */
export function readsNarrowed(node: TsirExpr | readonly TsirStmt[], id: string, extractor: string): boolean {
  let found = false
  const visitor = { expr: (e: TsirExpr): void => { if (e.k === "var" && e.ref === id && unknownExtractor(e.type) === extractor) found = true } }
  if (Array.isArray(node)) walkStmts(node as readonly TsirStmt[], visitor)
  else walkExpr(node as TsirExpr, visitor)
  return found
}

/** What a read of a matched local at the arm's kind is: the arm's payload name (`null` for a unit constructor, whose read
 * is `()`). */
export interface MatchedCarrier {
  readonly extractor: string
  readonly name: string | null
}

/** Emit `arm` (one branch's emission) with the local `guard.id` matched: inside it a read of the local at the guard's
 * kind is the payload. Returns the arm's pattern (`.str v_kind_N`, `.null`) and what `arm` returned. The binding is
 * undone when the arm ends (an enclosing match of the same local is restored), whatever it throws. The payload is named
 * after the local in plain identifier characters, as `bindMonadic` names the extraction's: the local's own name may need
 * guillemets (a shadowing `x#2`, a `none#0`, a `$v`), and it is written here without them (T-P6-188). */
export function withMatched<T>(guard: CarrierGuard, ctx: DeclarationScope, arm: () => T): { readonly pattern: string; readonly value: T } {
  const name = guard.payload ? ctx.names.fresh(`${ctx.lean.local(guard.id).replaceAll(/[^a-zA-Z0-9_]/g, "_")}_kind`) : null
  const entry: MatchedCarrier = { extractor: guard.extractor, name }
  const saved = ctx.matched.get(guard.id)
  ctx.matched.set(guard.id, entry)
  try {
    const value = arm()
    return { pattern: name === null ? guard.ctor : `${guard.ctor} ${name}`, value }
  } finally {
    if (saved === undefined) ctx.matched.delete(guard.id)
    else ctx.matched.set(guard.id, saved)
  }
}

/** The read of the local `id` at a kind whose extractor is `extractor`, when a match arm holds it: the payload (or `()`).
 * `undefined` outside such an arm, or for a read of another kind (that read keeps the extraction). */
export function matchedRead(id: string, extractor: string, ctx: DeclarationScope): string | undefined {
  const entry = ctx.matched.get(id)
  if (entry === undefined || entry.extractor !== extractor) return undefined
  return entry.name ?? "()"
}
