import type { DeclId, LocalId, TsirExpr, TsirFunction, TsirProgram, TsirStmt, TsirType } from "@ts-lean/tsir"
import { paramMutationFacts } from "../effects.ts"
import { parseBuiltinMember } from "../mutating-members.ts"
import type { LibraryRegistry } from "../registry/index.ts"
import { argumentOwnershipOracle, externalRetainsArgs, holdsSharedValue, type ArgumentOwnership } from "./local.ts"
import { exprParts, stmtParts, walkExpr as walkTsirExpr, walkStmts } from "../tsir-walk.ts"

/** Owned-parameter mutation: call-site uniqueness and the throw-path rule
 * (T-P3-05, spec 007 §4 R-UniqueParam and §8 R-ThrowPath).
 *
 * A function that mutates a parameter is accepted only when EVERY call
 * site passes a uniquely owned argument — a fresh allocation (an object or
 * array literal in the caller), or a local whose LAST use in the caller is
 * this call (ownership transfers at the last reference) and that no other
 * reference reaches: not aliased, stored, captured or kept before the call, not
 * passed again by the same call, and allocated by the caller or a parameter of
 * it (T-P0-43). Exported
 * functions with unknown callers are refused (TSL-E301) unless the
 * parameter is carried through a DECLARED owns-boundary (`//@ owns
 * <param>`, passed as an analysis option until the annotation scanner
 * lands at T-P3-08): the boundary is an ASSUMED contract, recorded for the
 * report.
 *
 * Throw-path rule: the callee must not throw after the first parameter
 * mutation — JavaScript keeps partial mutations on the throw path while
 * the backward `JsResult` would drop the updated state (review T5c). A
 * `throw` statement, or a call to a same-module function that throws,
 * positioned after the first mutation (span order), refuses the function
 * with TSL-E307. A mutation is any site `mutatesParams` is built from
 * (T-P0-40): an assignment rooted at the parameter or at a local alias of
 * it, a call of the mutating-member table, a call to a function that mutates
 * the parameter it is handed. A loop adds a back-edge: every statement of the loop's
 * repeated region (condition, update, body) runs again after the mutations of
 * the previous iteration, so a throwing statement/call ANYWHERE in that region
 * is "after" a mutation in it whatever the source order (T-P0-39). The rule is
 * path-insensitive: a throw guarded by a never-reached condition, or a body
 * that always exits before a second iteration, is still refused.
 *
 * Known v0 frontier: callbacks mutating their parameters are refused
 * upstream by the pipeline's callback rules (T-P3-06); the aliasing case
 * is P8. */

export interface ParamOwnershipViolation {
  readonly decl: DeclId
  readonly code: "TSL-E301" | "TSL-E307"
  readonly message: string
}

export interface ParamOwnershipAssumption {
  readonly decl: DeclId
  readonly param: LocalId
  readonly note: string
}

export interface ParamOwnershipAnalysis {
  /** Functions accepted for the backward translation, with the mutated
   * parameters (in declaration order). */
  readonly backwardFns: ReadonlyMap<DeclId, readonly LocalId[]>
  /** Refusals: unknown callers (TSL-E301) and throw-after-mutation
   * (TSL-E307). */
  readonly violations: readonly ParamOwnershipViolation[]
  /** Reflected `//@ owns <param>` boundaries (ASSUMED contracts). */
  readonly assumedContracts: readonly ParamOwnershipAssumption[]
}

export interface ParamOwnershipOptions {
  /** Declared owns-boundaries per function: parameter names (the
   * source-level `//@ owns <param>` annotations). Wired by the annotation
   * scanner at T-P3-08; tests pass them directly. */
  readonly ownsParamNames?: ReadonlyMap<DeclId, readonly string[]>
  /** The library registry, for the `throws` of a `libCall` model (T-P0-18).
   * Without it every library call is a throw site (conservative). */
  readonly registry?: LibraryRegistry
}

interface CallSite {
  readonly caller: DeclId
  readonly callee: DeclId
  readonly args: readonly TsirExpr[]
  /** The call expression itself (the escape query excludes its own argument). */
  readonly expr: TsirExpr
  /** Span start of the call expression, for last-use ordering. */
  readonly spanStart: number
  /** `local@spanStart` keys of the argument references themselves — the
   * call site's own reads do not count against last-use. */
  readonly argRefs: Set<string>
}

/** Allocations in the caller: fresh values no other reference can reach. A
 * literal that HOLDS another name's value (`{ inner: a }`, `[a]`, `{ ...p }`) is
 * fresh storage around a shared value: a write below the argument's own slots
 * reaches `a`, while the backward function's updated literal is dropped
 * (reviewer of T-P0-44; the local-argument case is T-P0-43's `holdsShared`). */
function isFreshAllocation(expr: TsirExpr): boolean {
  const literal = expr.k === "object" || expr.k === "array" || expr.k === "spreadUpdate" || expr.k === "spreadMerge"
  return literal && !holdsSharedValue(expr)
}

function collectCallSites(fn: TsirFunction, sites: CallSite[], localSpans: Map<LocalId, number[]>): void {
  const recordRef = (ref: string, start: number): void => {
    if (!ref.startsWith("l:")) return
    const list = localSpans.get(ref as LocalId) ?? []
    list.push(start)
    localSpans.set(ref as LocalId, list)
  }
  const visitExpr = (expr: TsirExpr): void => {
    const start = spanStartOf(expr)
    if (expr.k === "call" && String(expr.callee).startsWith("v:")) {
      const argRefs = new Set<string>()
      for (const arg of expr.args) {
        // Every reference inside the argument (object fields, conditions
        // and lambda bodies included) is this call's own read.
        walkTsirExpr(arg, {
          expr: (inner) => {
            if (inner.k !== "var") return
            const ref = String(inner.ref)
            if (!ref.startsWith("l:")) return
            const argStart = spanStartOf(inner)
            argRefs.add(`${ref as LocalId}@${argStart}`)
            recordRef(ref, argStart)
          },
        })
      }
      sites.push({
        caller: fn.id,
        callee: expr.callee as DeclId,
        args: expr.args,
        expr,
        spanStart: start,
        argRefs,
      })
    }
    if (expr.k === "var") recordRef(String(expr.ref), start)
    if (expr.k === "lambda") {
      for (const captured of expr.captures) recordRef(captured, start)
    }
  }

  // One total walk: every expression of the body, in every position.
  walkStmts(fn.body, { expr: visitExpr })
}

function spanStartOf(node: unknown): number {
  const span = (node as { readonly span?: { readonly start?: number } }).span
  return span?.start ?? Number.MAX_SAFE_INTEGER
}

/** Where a statement sits in the source. Lowered statements carry no span of
 * their own (only expressions do), so a statement without one is positioned at
 * its earliest expression; a statement with no expression at all is unplaced
 * (`MAX_SAFE_INTEGER`, after everything). */
function statementStart(statement: TsirStmt): number {
  const own = (statement as { readonly span?: { readonly start?: number } }).span?.start
  if (own !== undefined) return own
  let earliest = Number.MAX_SAFE_INTEGER
  walkStmts([statement], {
    expr: (expr) => {
      const start = (expr as { readonly span?: { readonly start?: number } }).span?.start
      if (start !== undefined && start < earliest) earliest = start
    },
  })
  return earliest
}

/** The place root of an assignment target, when it is one of `mutatedParams`. */
function mutatedRoot(target: unknown, mutatedParams: ReadonlySet<LocalId>): boolean {
  let cursor: unknown = target
  while (cursor !== null && typeof cursor === "object") {
    const view = cursor as { k?: string; local?: string; base?: unknown }
    if (view.k === "local") return mutatedParams.has(view.local as LocalId)
    if (view.k !== "field" && view.k !== "index") return false
    cursor = view.base
  }
  return false
}

/** Every node of `fn`'s body that mutates one of `mutatedParams` (T-P0-40): an
 * assignment rooted at the parameter, and every site `paramMutationFacts`
 * finds — an assignment through a local alias, a call of the mutating-member
 * table (`b.items.push(x)`), and a call to a same-program function that mutates
 * the parameter it is handed (`inner(b)`, from the callee's refined
 * `mutatesParams`). `mutatesParams` is built from exactly these sites, so a
 * parameter the summary marks is never mutated at a position this rule
 * cannot see. */
function mutationSites(
  fn: TsirFunction,
  mutatedParams: ReadonlySet<LocalId>,
  byId: ReadonlyMap<DeclId, TsirFunction>,
): ReadonlySet<object> {
  const sites = new Set<object>()
  const reaches = (params: ReadonlySet<LocalId>): boolean => [...params].some((p) => mutatedParams.has(p))
  const facts = paramMutationFacts(fn.body, fn.params.map((p) => p.id))
  for (const [site, params] of facts.sites) if (reaches(params)) sites.add(site)
  for (const edge of facts.edges) {
    const callee = byId.get(edge.callee)
    if (callee === undefined) continue
    callee.params.forEach((param, index) => {
      if (callee.effects.mutatesParams.includes(param.id) && reaches(edge.argParams[index] ?? new Set())) sites.add(edge.site)
    })
  }
  walkStmts(fn.body, {
    stmt: (statement) => {
      if (statement.k === "assign" && mutatedRoot(statement.target, mutatedParams)) sites.add(statement)
    },
  })
  return sites
}

/** Members of the non-retaining ES owners (`externalRetainsArgs` in
 * `ownership/local.ts`) whose algorithm can throw on well-typed operands under
 * the realm assumptions of spec 007 §10 (T-P0-41). ECMA-262, 2025 edition:
 *  - `String.prototype` (§22.1.3): `localeCompare` / `toLocaleLowerCase` /
 *    `toLocaleUpperCase` (RangeError: an invalid locale), `match` / `matchAll` /
 *    `search` (a string pattern is compiled: SyntaxError), `matchAll` /
 *    `replaceAll` (TypeError: a non-global RegExp), `normalize` (RangeError: an
 *    unknown form), `repeat` (RangeError: a negative or infinite count);
 *    `String.fromCodePoint` (RangeError: not a code point).
 *  - `Number.prototype` (§21.1.3): `toExponential` / `toFixed` / `toPrecision` /
 *    `toString` (RangeError: digits or radix out of range), `toLocaleString`.
 *  - `BigInt.prototype` (§21.2.3): `toString` (radix), `toLocaleString`;
 *    `BigInt.asIntN` / `asUintN` (RangeError: ToIndex of the bit count).
 *  - `JSON` (§25.5): `parse` (SyntaxError), `stringify` (TypeError: a cycle or
 *    a BigInt).
 *  - `Array.prototype` (§23.1.3): `reduce` / `reduceRight` (TypeError on an
 *    empty array without an initial value: see {@link NEEDS_INITIAL}), `with`
 *    (RangeError: index out of range), `toLocaleString` (the elements'
 *    `toLocaleString` takes locales); `Array.fromAsync` (asynchronous: outside
 *    the synchronous model); `Array.from` (§23.1.2.1: an array-like source
 *    constructs `new Array(len)`, a RangeError for `{ length: 2 ** 32 }`,
 *    ArrayCreate §10.4.2.2; reviewer amendment).
 *  - `Array.prototype` `join` / `toString` / `toSorted` without a comparator:
 *    see {@link ELEMENT_TO_STRING} (a throw site unless every element is
 *    primitive).
 *  - `Set.prototype` set methods (§24.2.4): `difference` `intersection`
 *    `isDisjointFrom` `isSubsetOf` `isSupersetOf` `symmetricDifference` `union`
 *    read `size` / `has` / `keys` of a set-like argument (GetSetRecord:
 *    TypeError / RangeError for a user record that satisfies `ReadonlySetLike`).
 *  - `new` and `prototype` of every constructor interface.
 * A RangeError that only an allocation beyond the engine's size limits can
 * raise (`padStart(1e10)`, `concat`, `join`) is outside the model exactly as it
 * is for string concatenation and array literals, which are not throw sites
 * anywhere. `ownership-params.test.ts` checks every member of every
 * non-retaining owner of the TypeScript lib is classified. */
export const THROWING_READS: ReadonlyMap<string, ReadonlySet<string>> = new Map(
  Object.entries({
    String: "localeCompare match matchAll normalize repeat replaceAll search toLocaleLowerCase toLocaleUpperCase",
    StringConstructor: "fromCodePoint new prototype",
    Number: "toExponential toFixed toLocaleString toPrecision toString",
    NumberConstructor: "new prototype",
    BooleanConstructor: "new prototype",
    BigInt: "toLocaleString toString",
    BigIntConstructor: "asIntN asUintN prototype",
    JSON: "parse stringify",
    Array: "reduce reduceRight toLocaleString with",
    ReadonlyArray: "reduce reduceRight toLocaleString with",
    ArrayConstructor: "from fromAsync new prototype",
    MapConstructor: "new prototype",
    Set: "difference intersection isDisjointFrom isSubsetOf isSupersetOf symmetricDifference union",
    ReadonlySet: "difference intersection isDisjointFrom isSubsetOf isSupersetOf symmetricDifference union",
    SetConstructor: "new prototype",
  }).map(([owner, members]) => [owner, new Set(members.split(" "))]),
)

/** `reduce` / `reduceRight` throw only without an initial value. */
const NEEDS_INITIAL: ReadonlySet<string> = new Set(["reduce", "reduceRight"])

/** `Array.prototype` members that convert EVERY element with ToString
 * (reviewer amendment to T-P0-41): `join` (§23.1.3.18, step 7.c.i ToString of
 * each element), `toString` (§23.1.3.36: `join`), `toSorted` with the default
 * comparator (§23.1.3.34 → SortCompare §23.1.3.30.2 steps 5–6: ToString of
 * both values). ToString of an object runs ToPrimitive, i.e. the object's own
 * `toString` / `valueOf`, and the front-end admits a record whose `toString`
 * field is a function that throws (`{ n: 1, toString: () => { throw "x" } }`,
 * extracted; any object assignable to the element type may carry one), so
 * such a call is a throw site unless every element is (recursively) primitive.
 * Owners: `Array`, `ReadonlyArray`. */
export const ELEMENT_TO_STRING: ReadonlySet<string> = new Set(["join", "toString", "toSorted"])

const PRIMITIVE_TYPE_KINDS: ReadonlySet<string> = new Set(["num", "bigint", "str", "bool", "undef", "null", "void", "lit"])

/** Whether ToString of a value of this type runs no user code: a primitive, an
 * option of one, an array or tuple of such (an array's `toString` is `join`). */
function stringifiesWithoutUserCode(type: TsirType | undefined): boolean {
  if (type === undefined) return false
  if (PRIMITIVE_TYPE_KINDS.has(type.k)) return true
  if (type.k === "option") return stringifiesWithoutUserCode(type.some)
  if (type.k === "array") return stringifiesWithoutUserCode(type.elem)
  if (type.k === "tuple") return type.elems.every(stringifiesWithoutUserCode)
  return false
}

/** Whether an external / library call can throw by itself (T-P0-41).
 *
 * JavaScript keeps a partial mutation when an external throws after it, so a
 * call that CAN throw after the first mutation is a throw site of R-ThrowPath.
 * Decision (recorded in the T-P0-41 handoff): an `x:es/` member of a known
 * non-retaining owner (`externalRetainsArgs`, the retention table of
 * `ownership/local.ts`) does not throw unless {@link THROWING_READS} says it
 * does; a library model (`libCall`) throws exactly when its registry entry
 * records `throws` (T-P0-18), and every call is a throw site when no registry
 * is supplied or the model is unknown; every other external (a package export,
 * a global, a mutating built-in, `Function#call`) is a throw site, as
 * `refineThrowEffects` and the thrown-type analysis assume. The model's
 * conservative extern (its `JsResult` channel) is not what decides: a path the
 * model has and JavaScript never takes carries no JavaScript mutation to lose. */
function externalMayThrow(expr: Extract<TsirExpr, { k: "extCall" | "libCall" }>, registry: LibraryRegistry | undefined): boolean {
  if (expr.k === "libCall") {
    if (registry === undefined) return true
    const entry = registry.get(expr.model)
    return entry === undefined || entry.throws !== undefined
  }
  if (externalRetainsArgs(expr.ext)) return true
  const parsed = parseBuiltinMember(expr.ext)
  if (parsed === undefined) return true
  if ((parsed.owner === "Array" || parsed.owner === "ReadonlyArray") && ELEMENT_TO_STRING.has(parsed.member)) {
    // `toSorted(compare)` does not stringify: the comparator is a function operand (`isThrowingCall`).
    if (parsed.member === "toSorted" && expr.args.length > 0) return false
    const receiver = (expr.receiver as { readonly type?: TsirType } | undefined)?.type
    return !(receiver !== undefined && (receiver.k === "array" || receiver.k === "tuple") && stringifiesWithoutUserCode(receiver))
  }
  if (THROWING_READS.get(parsed.owner)?.has(parsed.member) !== true) return false
  return !NEEDS_INITIAL.has(parsed.member) || expr.args.length < 2
}

/** Which calls can throw, given the same-program throwing declarations. */
interface ThrowSites {
  readonly callees: ReadonlySet<string>
  readonly registry: LibraryRegistry | undefined
}

/** A call that can throw by itself: a same-program function that throws (by
 * declaration id: a name is not unique across modules, and a monomorphized
 * instance carries its own id), a call through a function VALUE (a parameter,
 * a local: its body is not known here, T-P0-41), an external or library call
 * per {@link externalMayThrow}, and a non-throwing built-in handed a function
 * value that can throw (`xs.map(boom)`: a lambda literal's own body is walked
 * in place instead). */
function isThrowingCall(expr: TsirExpr, sites: ThrowSites): boolean {
  if (expr.k === "call") {
    const callee = String(expr.callee)
    return !callee.startsWith("v:") || sites.callees.has(callee)
  }
  if (expr.k !== "extCall" && expr.k !== "libCall") return false
  if (externalMayThrow(expr, sites.registry)) return true
  return exprParts(expr).some((part) => !Array.isArray(part) && functionValueMayThrow(part as TsirExpr, sites))
}

/** A function-typed operand that is not a lambda literal: a reference to a
 * throwing same-program function, or any other function value. */
function functionValueMayThrow(expr: TsirExpr, sites: ThrowSites): boolean {
  const type = (expr as { readonly type?: { readonly k: string } }).type
  if (type?.k !== "fn" || expr.k === "lambda") return false
  if (expr.k === "var" && String(expr.ref).startsWith("v:")) return sites.callees.has(String(expr.ref))
  return true
}

/** Whether a loop's repeated region (condition, update and body; `init` and a
 * `for...of` iterable run once) contains both a mutation of a mutated
 * parameter and a throwing statement or call, in any order: the next
 * iteration runs the throw after the previous iteration's mutation. */
function loopThrowsAfterMutation(
  loop: TsirStmt,
  sites: ReadonlySet<object>,
  throwSites: ThrowSites,
): boolean {
  if (loop.k !== "loop" && loop.k !== "forOf") return false
  // `stmtParts` lists `init` / `iterable` first: they are outside the cycle.
  return regionThrowsAfterMutation(stmtParts(loop).slice(1), sites, throwSites)
}

/** A function value's body is a repeated region too (T-P0-41): a callback runs
 * once per element (`xs.forEach(x => { check(x); b.n = x })`), and any lambda
 * may be called again, so its throw can follow its own earlier mutation. */
function lambdaThrowsAfterMutation(expr: TsirExpr, sites: ReadonlySet<object>, throwSites: ThrowSites): boolean {
  return expr.k === "lambda" && regionThrowsAfterMutation(exprParts(expr), sites, throwSites)
}

function regionThrowsAfterMutation(region: ReturnType<typeof exprParts>, sites: ReadonlySet<object>, throwSites: ThrowSites): boolean {
  let mutates = false
  let throws = false
  const visitor = {
    stmt: (statement: TsirStmt): void => {
      if (sites.has(statement)) mutates = true
      if (statement.k === "throw") throws = true
    },
    expr: (expr: TsirExpr): void => {
      if (sites.has(expr)) mutates = true
      if (isThrowingCall(expr, throwSites)) throws = true
    },
  }
  for (const part of region) {
    if (Array.isArray(part)) walkStmts(part as readonly TsirStmt[], visitor)
    else walkTsirExpr(part as TsirExpr, visitor)
  }
  return mutates && throws
}

/** The first span position where the function mutates ANY of its
 * parameters, and whether a throw (or a call to a same-program throwing
 * function, in ANY position: a `let` initialiser, a condition, an object
 * field, a return value) appears after it, or shares a loop with a mutation
 * (the back-edge, T-P0-39). The walk is written over the one-level
 * `stmtParts` / `exprParts` so a statement's own effect is applied AFTER its
 * operands (`p.x = f()` evaluates `f()` before the store). */
function throwAfterMutation(
  fn: TsirFunction,
  sites: ReadonlySet<object>,
  throwSites: ThrowSites,
): { readonly firstMutation: number | null; readonly throwsLater: boolean } {
  let firstMutation: number | null = null
  let throwsLater = false

  const visitParts = (parts: ReturnType<typeof exprParts>): void => {
    for (const part of parts) {
      if (Array.isArray(part)) for (const statement of part as readonly TsirStmt[]) visitStmt(statement)
      else visitExpr(part as TsirExpr)
    }
  }

  const visitExpr = (expr: TsirExpr): void => {
    visitParts(exprParts(expr))
    const start = spanStartOf(expr)
    if (firstMutation !== null && start >= firstMutation && isThrowingCall(expr, throwSites)) throwsLater = true
    // A mutating call's own throw is ordered before its write (its operands and
    // any check it makes run first): it is recorded as a mutation afterwards.
    if (sites.has(expr) && (firstMutation === null || start < firstMutation)) firstMutation = start
  }

  const visitStmt = (statement: TsirStmt): void => {
    const start = statementStart(statement)
    visitParts(stmtParts(statement))
    if (sites.has(statement)) {
      if (firstMutation === null || start < firstMutation) firstMutation = start
    }
    if (statement.k === "throw" && firstMutation !== null && start >= firstMutation) {
      throwsLater = true
    }
  }

  for (const statement of fn.body) visitStmt(statement)

  // Loop back-edges: one total walk over every loop of the body (nested
  // loops, loops inside lambdas and branches included).
  if (!throwsLater) {
    walkStmts(fn.body, {
      stmt: (statement) => {
        if (!throwsLater && loopThrowsAfterMutation(statement, sites, throwSites)) throwsLater = true
      },
      expr: (expr) => {
        if (!throwsLater && lambdaThrowsAfterMutation(expr, sites, throwSites)) throwsLater = true
      },
    })
  }
  return { firstMutation, throwsLater }
}

/** Why a last-use argument is still not uniquely owned at the call (T-P0-43),
 * or `undefined` when it is. Spec 007 §4: "no other reference is reachable
 * afterwards". A reference created BEFORE the call stays reachable: an alias
 * binding, a store into a container, a capture, a retaining callee, the call's
 * kept result (`ownership/local.ts` escape facts, the call's own argument
 * position excluded); another argument of the same call (`touch2(x, x)`: the
 * callee's two parameters are one object); a local that is not locally
 * allocated (bound to another value, a loop element, a callback parameter). A
 * parameter of the caller is the caller's to pass on: its own callers are
 * checked, since the caller now mutates it too (T-P0-40). */
function notUniqueAtCall(
  caller: TsirFunction,
  site: CallSite,
  index: number,
  local: LocalId,
  ownershipOf: (fn: TsirFunction, local: LocalId, site: TsirExpr) => ArgumentOwnership,
): string | undefined {
  const again = site.args.some((arg, i) => {
    if (i === index) return false
    let found = false
    walkTsirExpr(arg, {
      expr: (inner) => {
        if (inner.k === "var" && String(inner.ref) === local) found = true
        if (inner.k === "lambda" && inner.captures.includes(local)) found = true
      },
    })
    return found
  })
  if (again) return "the same call passes it again"
  const facts = ownershipOf(caller, local, site.expr)
  if (facts.escapedElsewhere) return "it was aliased, stored, captured or kept elsewhere"
  if (!facts.allocated && !facts.isParam) return "it is bound to a value allocated elsewhere"
  // The callee writes the argument's storage and may write BELOW its slots
  // (`touchW = (w) => { w.inner.n = 1 }`): a value the argument holds by
  // reference is reached, and its other holder (`const w = { inner: x }`: `x`)
  // observes the write, while the backward function rebinds only `w` (reviewer
  // amendment; the local analogue is T-P0-42's rule in `ownership/local.ts`).
  if (facts.holdsShared) return "it holds, by reference, a value another name also holds"
  return undefined
}

/** Analyze the whole program. Pure and order-stable. */
export function analyzeParamOwnership(
  program: TsirProgram,
  options: ParamOwnershipOptions = {},
): ParamOwnershipAnalysis {
  const functions = program.modules.flatMap((m) => m.functions)
  const byId = new Map<DeclId, TsirFunction>()
  for (const fn of functions) byId.set(fn.id, fn)

  // Throwing functions of the program, by declaration id (for the throw-path
  // rule): the summaries, closed over the throw sites this rule adds (a call
  // through a function value, a function value handed to a built-in, T-P0-41),
  // which the extraction-time summaries do not count. Monotone: terminates.
  const throwingCallees = new Set<string>()
  for (const fn of functions) {
    if (fn.throws !== null || fn.effects.throws) throwingCallees.add(fn.id)
  }
  const throwSites: ThrowSites = { callees: throwingCallees, registry: options.registry }
  for (let changed = true; changed; ) {
    changed = false
    for (const fn of functions) {
      if (throwingCallees.has(fn.id)) continue
      let throws = false
      walkStmts(fn.body, {
        stmt: (statement) => {
          if (statement.k === "throw") throws = true
        },
        expr: (expr) => {
          if (!throws && isThrowingCall(expr, throwSites)) throws = true
        },
      })
      if (throws) {
        throwingCallees.add(fn.id)
        changed = true
      }
    }
  }

  // Call sites of every function, across all modules (uniqueness is a
  // whole-program question).
  const callSites = new Map<DeclId, CallSite[]>()
  const localSpansByCaller = new Map<DeclId, Map<LocalId, number[]>>()
  for (const fn of functions) {
    const sites: CallSite[] = []
    const spans = new Map<LocalId, number[]>()
    collectCallSites(fn, sites, spans)
    localSpansByCaller.set(fn.id, spans)
    for (const site of sites) {
      const list = callSites.get(site.callee) ?? []
      list.push(site)
      callSites.set(site.callee, list)
    }
  }

  const ownershipOf = argumentOwnershipOracle(program)
  const backwardFns = new Map<DeclId, LocalId[]>()
  const violations: ParamOwnershipViolation[] = []
  const assumedContracts: ParamOwnershipAssumption[] = []

  for (const fn of functions) {
    const mutated = fn.effects.mutatesParams.filter((p) =>
      fn.params.some((param) => param.id === p),
    )
    if (mutated.length === 0) continue

    // Throw-path rule first: independent of callers.
    if (throwAfterMutation(fn, mutationSites(fn, new Set(mutated), byId), throwSites).throwsLater) {
      violations.push({
        decl: fn.id,
        code: "TSL-E307",
        message: `${fn.name} throws after mutating a parameter — JS keeps partial mutations on the throw path, the backward function cannot carry them (spec 007 R-ThrowPath)`,
      })
      continue
    }

    const ownsNames = options.ownsParamNames?.get(fn.id) ?? []
    const owns = new Set<LocalId>()
    for (const name of ownsNames) {
      const param = fn.params.find((p) => p.name === name)
      if (param !== undefined) owns.add(param.id)
    }

    const sites = callSites.get(fn.id) ?? []
    if (fn.exported && sites.length === 0) {
      // Unknown callers: every mutated parameter needs a declared
      // boundary, or the function is refused.
      const unowned = mutated.filter((p) => !owns.has(p))
      if (unowned.length > 0) {
        violations.push({
          decl: fn.id,
          code: "TSL-E301",
          message: `${fn.name} is exported with unknown callers and mutates ${unowned.join(", ")} — every call site must pass a uniquely owned argument, or declare the boundary (spec 007 R-UniqueParam)`,
        })
        continue
      }
    }

    let accepted = true
    for (const site of sites) {
      const spans = localSpansByCaller.get(site.caller)
      const paramDecls = byId.get(fn.id)?.params ?? []
      for (const param of fn.params) {
        if (!mutated.includes(param.id)) continue
        if (owns.has(param.id)) {
          assumedContracts.push({
            decl: fn.id,
            param: param.id,
            note: `${fn.name}'s mutation of ${param.id} accepted through the declared owns boundary (ASSUMED contract; spec 007 R-UniqueParam)`,
          })
          continue
        }
        const arg = site.args[paramDecls.indexOf(param)]
        if (arg === undefined) {
          accepted = false
          violations.push({
            decl: fn.id,
            code: "TSL-E301",
            message: `call site in ${site.caller} passes no argument for mutated parameter ${param.id}`,
          })
          continue
        }
        if (isFreshAllocation(arg)) continue
        // Last use: the argument local's final reference in the caller is
        // this call's argument position.
        if (arg.k === "var") {
          const ref = String(arg.ref)
          if (ref.startsWith("l:")) {
            const local = ref as LocalId
            const occurrences = spans?.get(local) ?? []
            const lastOther = occurrences.filter(
              (pos) => pos !== site.spanStart && !site.argRefs.has(`${local}@${pos}`),
            )
            if (occurrences.length > 0 && site.spanStart >= Math.max(...lastOther, -1)) {
              const caller = byId.get(site.caller)
              const why = caller === undefined ? "its caller is unknown" : notUniqueAtCall(caller, site, paramDecls.indexOf(param), local, ownershipOf)
              if (why === undefined) continue
              accepted = false
              violations.push({
                decl: fn.id,
                code: "TSL-E301",
                message: `call site in ${site.caller} passes ${local} as its last use for mutated parameter ${param.id}, but ${why}: another reference observes the callee's mutation (spec 007 R-UniqueParam)`,
              })
              continue
            }
          }
        }
        accepted = false
        violations.push({
          decl: fn.id,
          code: "TSL-E301",
          message: `call site in ${site.caller} passes a non-owned argument for mutated parameter ${param.id} — only fresh allocations and last uses carry ownership (spec 007 R-UniqueParam)`,
        })
      }
    }

    if (accepted) backwardFns.set(fn.id, mutated)
  }

  return { backwardFns, violations, assumedContracts }
}
