import { pushAll } from "@ts-lean/tsir"
import type { SourceOperation } from "@ts-lean/translate"
import type { IntrospectedStops } from "./lean/judge.ts"

/* Where the model may stop, and why (T-P6-429, EL-COMP-013 §2.2). Lean says of the built definition which of its operations can give
 * which reason; the translator says which expression of the source has the operation. This file joins the two. */

/** What each reason says to a reader, in the order they are printed. */
export const STOP_REASONS = {
  nonIntegral: "a fraction",
  signOfZero: "the sign of a zero",
  unsafeNumber: "a number beyond 2^53",
  unsupported: "a case that the model does not cover",
  outside: "a built-in without a model",
  given: "where the function given stops",
} as const satisfies Readonly<Record<string, string>>
export type StopReason = keyof typeof STOP_REASONS

/** Which numbers the model holds (`lean/TsLean/Num.lean`): added to the register entry of a number parameter. The entry of the TSIR says
 * what the TypeScript function can be called with, and that alone reads as if a theorem spoke of each of them. An equality does not stop the model: `same(x) = x` is proven of
 * a function that answers 0.5 for each fraction. */
export const NUMBERS_HELD = "the model holds whole numbers up to 2^53 - 1, NaN and the infinities exactly, -0 as 0, and every fraction as one value. An equality that is proven of two numbers, given or answered, is an equality of what the model holds: it is assumed to be read so, for two different fractions are equal in it, and so are 0 and -0. Another operation whose answer depends on more may stop the model (`stops`)"

export interface ModelStop {
  readonly operation: string
  /** The function or constant of the program that is reached there: its own row has the places inside it. */
  readonly through: string | null
  /** The line in the TypeScript source; `null` when no expression has the operation. */
  readonly line: number | null
  readonly reasons: readonly StopReason[]
}

export type ModelFault = "possible" | "none" | "not-determined"

/** One declaration as both sides know it. */
export interface StopSource {
  readonly id: string
  readonly line: number | null
  /** The constants of the definition that can give a reason. */
  readonly lean: IntrospectedStops
  readonly operations: readonly SourceOperation[]
}

/** Where `ModelError.unsupported` is in a definition and in no expression of it: the arm after the last statement, which TypeScript says
 * is never taken. */
const END_OF_BODY = "the end of the body"
const UNSUPPORTED = "TsLean.ModelError.unsupported"

const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** A reason that this version does not know is an error of `ts-lean`: it would print as nothing. */
function known(reasons: Iterable<string>): readonly StopReason[] {
  return [...new Set(reasons)].sort(byString).map((r) => {
    if (!Object.hasOwn(STOP_REASONS, r)) throw new Error(`ts-lean: TsLean.ModelError.${r} has no words in STOP_REASONS (packages/cli/src/model-stops.ts)`)
    return r as StopReason
  })
}

/** The places of every declaration of a program, by id; `null` for one with a type that could not be followed: where it may stop is
 * not known. `idOf` is the declaration a Lean name is of. */
export function modelStops(sources: readonly StopSource[], idOf: (lean: string) => string | undefined): ReadonlyMap<string, readonly ModelStop[] | null> {
  const byId = new Map(sources.map((s) => [s.id, s]))
  const calls = new Map(sources.map((s) => [s.id, new Set(s.operations.flatMap((o) => o.names).map(idOf).filter((id): id is string => id !== undefined && id !== s.id && byId.has(id)))]))
  return new Map(sources.map((s) => [s.id, s.lean.later === null ? null : stopsOf(s, byId, calls, idOf)]))
}

/** Does `from` get to `to` over calls? */
function reaches(from: string, to: string, calls: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  const seen = new Set<string>()
  const work = [from]
  for (let id = work.pop(); id !== undefined; id = work.pop()) {
    for (const next of calls.get(id) ?? []) {
      if (next === to) return true
      if (!seen.has(next)) {
        seen.add(next)
        work.push(next)
      }
    }
  }
  return false
}

/** Is it a name that TypeScript can have? */
const inSource = (name: string | null): name is string => name !== null && /^[\p{ID_Start}$_][\p{ID_Continue}$\u200c\u200d]*$/u.test(name)

function stopsOf(s: StopSource, byId: ReadonlyMap<string, StopSource>, calls: ReadonlyMap<string, ReadonlySet<string>>, idOf: (lean: string) => string | undefined): readonly ModelStop[] {
  const own = new Map(s.lean.operations.map((o) => [o.lean, o.reasons]))
  const stops: ModelStop[] = []
  const placed = new Set<string>()
  const takes = (d: StopSource): boolean => d.lean.given.length > 0 || d.lean.later !== false
  // The function values it calls and did not write, by the name in the source.
  const givenAt = new Set<string>()
  let handedLater = false
  for (const o of s.operations) {
    const library: string[] = []
    for (const name of o.names) {
      const id = idOf(name)
      const callee = id === undefined ? undefined : byId.get(id)
      if (callee === undefined) {
        pushAll(library, own.get(name) ?? [])
        placed.add(name)
        continue
      }
      placed.add(name)
      // A function that calls itself stops where its own places are. That the callee is given a function is a reason here only when
      // this one can hand on what it is given later (`(g) => named(g)`): anything else that it gives is in this definition.
      const handsOn = callee !== s && s.lean.later === true && takes(callee)
      if (handsOn) handedLater = true
      const reasons = known([...callee.lean.reasons, ...(handsOn ? ["given"] : [])])
      if (callee !== s && reasons.length > 0) stops.push({ operation: o.operation, through: callee.id, line: o.span.line, reasons })
    }
    if (library.length > 0) stops.push({ operation: o.operation, through: null, line: o.span.line, reasons: known(library) })
    if (o.calls === "given" && takes(s)) {
      givenAt.add(o.operation)
      stops.push({ operation: o.operation, through: null, line: o.span.line, reasons: ["given"] })
    }
  }
  // A parameter that it does not call itself: it hands it on, or calls what is inside. A name that the source does not have (Lean's own,
  // or the front end's `pat'` for a pattern) is not printed, and is no place of its own when a call of something else is one.
  const parameters = new Set(s.lean.given.flatMap(({ name }) => (inSource(name) ? [name] : [])))
  const others = [...givenAt].some((name) => !parameters.has(name))
  for (const { name, at } of s.lean.given) {
    if (inSource(name) ? !givenAt.has(name) : !others) stops.push({ operation: inSource(name) ? name : `parameter ${at}`, through: null, line: s.line, reasons: ["given"] })
  }
  if (s.lean.later === true && !others && !handedLater) stops.push({ operation: "its result", through: null, line: s.line, reasons: ["given"] })
  // Functions that call each other are one definition in Lean, so what another of them does is found here too: it is in that row.
  const mutual = [...(calls.get(s.id) ?? [])].filter((id) => reaches(id, s.id, calls)).flatMap((id) => byId.get(id)!.operations.flatMap((o) => o.names))
  // By declaration, where it is one: Lean prints `«end»` as `end`, and the translator does not.
  const elsewhere = new Set(mutual.map((name) => idOf(name) ?? name))
  for (const { lean, reasons } of s.lean.operations) {
    const id = idOf(lean)
    if (placed.has(lean) || elsewhere.has(id ?? lean)) continue
    if (id !== undefined && (id === s.id || calls.get(s.id)?.has(id) === true)) continue
    stops.push({ operation: lean === UNSUPPORTED ? END_OF_BODY : lean.replace(/^TsLean\./, ""), through: id !== undefined && byId.has(id) ? id : null, line: null, reasons: known(reasons) })
  }
  // The reasons of the places are those of the function: one that no place has is never dropped.
  const said = new Set<string>(stops.flatMap((p) => p.reasons))
  const unsaid = s.lean.reasons.filter((r) => !said.has(r))
  if (unsaid.length > 0) stops.push({ operation: "its definition", through: null, line: null, reasons: known(unsaid) })
  return inOrder(stops)
}

/** By line, those without one last; the same operation twice on a line is one place. */
function inOrder(stops: readonly ModelStop[]): readonly ModelStop[] {
  const once = [...new Map(stops.map((s) => [JSON.stringify([s.line, s.operation, s.through, s.reasons]), s])).values()]
  const at = (s: ModelStop): number => s.line ?? Number.POSITIVE_INFINITY
  return once.sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)))
}

/** `line 4 / (a fraction, the sign of a zero, a number beyond 2^53)`; the places of a row separated by `; `. */
export function stopsText(stops: readonly ModelStop[]): string {
  const words = Object.keys(STOP_REASONS) as StopReason[]
  return stops.map((s) => `${s.line === null ? "" : `line ${s.line} `}${s.operation} (${words.filter((r) => s.reasons.includes(r)).map((r) => STOP_REASONS[r]).join(", ")})`).join("; ")
}

const obj = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null && !Array.isArray(v)

/** Is `stops` a list of places (`null` when it was not judged), and does `modelFault` say what it says? A problem for each part that is not (`verify` and the claims
 * document ask the same). */
export function stopsProblems(at: string, modelFault: unknown, stops: unknown): readonly string[] {
  // Read alone, an empty list says that the function cannot stop: what was not judged has none.
  if (stops === null || modelFault === "not-determined") return stops === null && modelFault === "not-determined" ? [] : [`${at}: modelFault is ${JSON.stringify(modelFault) ?? "missing"} with stops ${stops === null ? "null" : "judged"}`]
  if (!Array.isArray(stops)) return [`${at}.stops: not an array`]
  const problems: string[] = []
  stops.forEach((s: unknown, i) => {
    const here = `${at}.stops[${i}]`
    if (!obj(s) || Object.keys(s).sort().join() !== "line,operation,reasons,through") return void problems.push(`${here}: not an {operation, through, line, reasons} record`)
    if (typeof s.operation !== "string" || s.operation === "") problems.push(`${here}.operation: not a name`)
    if (s.through !== null && typeof s.through !== "string") problems.push(`${here}.through: not a declaration id or null`)
    if (s.line !== null && !(Number.isInteger(s.line) && (s.line as number) > 0)) problems.push(`${here}.line: not a line or null`)
    const reasons = s.reasons
    if (!Array.isArray(reasons) || reasons.length === 0 || !reasons.every((r) => typeof r === "string" && Object.hasOwn(STOP_REASONS, r)) || [...new Set(reasons as string[])].sort(byString).join() !== reasons.join()) problems.push(`${here}.reasons: not a sorted list of reasons`)
  })
  if ((modelFault === "possible") !== (stops.length > 0)) problems.push(`${at}: modelFault is ${JSON.stringify(modelFault) ?? "missing"} with ${stops.length} place(s) in stops`)
  return problems
}
