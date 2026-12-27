import { recordOf, unaliased } from "@ts-lean/tsir"
import type { TsirExpr, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { tyOf } from "./emission.ts"
import { leanKey } from "./lean-key.ts"
import { projName } from "./names.ts"
import { refuse, TranslatorRefusal } from "./refusal.ts"
import type { DeclarationScope } from "./scope.ts"
import { EFFECT_MODEL, isNeverType } from "./types.ts"

/** What the translator's Effect adapter says of a type or of a row, with no emission of an expression: `effect.ts` emits by it, and the
 * conversions (`convert.ts`) and the types values are held at (`held-types.ts`) ask it. */

/** The Lean namespace of the adapter's model. */
export const LIB = "TsLean.Lib.Effect"

/** Lean's empty type, spelled from the root (a source local named `Empty` cannot capture it; `types.ts`). */
export const EMPTY = "_root_.Empty"

/** Is `ctx` (or the scope it was copied from) an effect scope: does its `do` block run in `JsResult (EffFault E)`? */
export function isEffectScope(ctx: DeclarationScope): boolean {
  return ctx.errName.startsWith(`(${LIB}.EffFault `)
}

/** A channel's Lean type (`never` is `Empty`, or `Unit` as a requirement). */
export function channel(t: TsirType, never: string, ctx: DeclarationScope): string {
  return isNeverType(t) ? never : tyOf(t, ctx)
}

/** The channels of an Effect type: what it succeeds with, fails with and requires (EL-COMP-011 §2). */
interface Channels {
  readonly A: TsirType
  readonly E: TsirType
  readonly R: TsirType
}

/** The channels of an Effect type (through aliases), or `undefined`. */
export const effectChannels = (type: TsirType, ctx: DeclarationScope): Channels | undefined => channelsIn(type, ctx.program.facts.types)

/** {@link effectChannels} over the declarations `decls`, before the program is indexed (`held-types.ts`). */
export function channelsIn(type: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>): Channels | undefined {
  const t = unaliased(type, decls)
  if (t.k !== "lib" || t.model !== EFFECT_MODEL || t.args.length !== 3) return undefined
  const [A, E, R] = t.args as readonly [TsirType, TsirType, TsirType]
  return { A, E, R }
}

export function channelsOf(type: TsirType, what: string, ctx: DeclarationScope): Channels {
  return effectChannels(type, ctx) ?? refuse("TSL-E500", `${what} is not typed as an \`Effect<A, E, R>\` (EL-COMP-011 §10)`)
}

/** Are two TSIR types one Lean type? */
export function sameLean(a: TsirType, b: TsirType, ctx: DeclarationScope): boolean {
  if (isNeverType(a) || isNeverType(b)) return isNeverType(a) && isNeverType(b)
  const ka = leanKey(a, ctx)
  return ka !== undefined && ka === leanKey(b, ctx)
}

/** The projection `π : R → R1` of the services record (EL-COMP-011 §4): `null` when `R1` is `R`; `fun _ => ()` for a
 * closed effect (`R1 = never`); the sub-record of the ports `R1` names, each read from `R`. Refused when `R1` has a port
 * `R` does not. */
function projectionOf(R1: TsirType, R: TsirType, ctx: DeclarationScope): string | null {
  if (sameLean(R1, R, ctx)) return null
  if (isNeverType(R1)) return "(fun _ => ())"
  const inner = recordOf(R1, ctx.program.facts.types)
  const outer = recordOf(R, ctx.program.facts.types)
  if (inner === undefined || outer === undefined) return refuse("TSL-E500", `the requirement \`${tyOf(R1, ctx)}\` does not embed into \`${channel(R, "Unit", ctx)}\` (EL-COMP-011 §4: a requirement set embeds when it is a subset)`)
  const fields = inner.fields.map((f) => {
    const own = outer.fields.find((o) => o.name === f.name)
    if (own === undefined || own.optional !== f.optional || !sameLean(own.type, f.type, ctx)) {
      return refuse("TSL-E500", `the requirement \`${tyOf(R1, ctx)}\` does not embed into \`${tyOf(R, ctx)}\`: its port \`${f.name}\` is not one of the enclosing requirement's (EL-COMP-011 §4)`)
    }
    const name = projName(f.name)
    return `${name} := o.${name}`
  })
  return `(fun o => ({ ${fields.join(", ")} } : ${tyOf(R1, ctx)}))`
}

/** The injection `ι : E1 → E` of the typed failure (EL-COMP-011 §4): `null` when `E1` is `E` (one Lean type);
 * `Empty.elim` for `never`. A proper sub-union (`"A"` into `"A" | "B"` as distinct carriers, a record into a union) would
 * re-tag each failure by the union's injection, a value conversion the one conversion point (`convert.ts`) does not
 * enumerate for a channel: refused in v0. */
function injectionOf(E1: TsirType, E: TsirType, ctx: DeclarationScope): string | null {
  if (sameLean(E1, E, ctx)) return null
  if (isNeverType(E1)) return `(fun x => ${EMPTY}.elim x)`
  return refuse("TSL-E500", `the error type \`${channel(E1, EMPTY, ctx)}\` embeds into \`${channel(E, EMPTY, ctx)}\` only by a union injection, which has no emission in v0 (EL-COMP-011 §4: the channels must be one type, or the embedded one \`never\`)`)
}

/** `term` (an `EffM R1 E1 A` of TSIR type `from`) at the channels `E`, `R` (EL-COMP-011 §4): unchanged when they are its
 * own, else `TsLean.Lib.Effect.embed π ι term`. */
export function embedTerm(term: string, from: TsirType, E: TsirType, R: TsirType, ctx: DeclarationScope): string {
  const own = channelsOf(from, "the embedded value", ctx)
  const pi = projectionOf(own.R, R, ctx)
  const iota = injectionOf(own.E, E, ctx)
  if (pi === null && iota === null) return term
  return `(${LIB}.embed ${pi ?? "(fun x => x)"} ${iota ?? "(fun x => x)"} ${term})`
}

type ValueConversion = (from: TsirType, to: TsirType) => ((term: string) => string) | "identity" | undefined

/** The conversion of an Effect value between two Effect types (a flow site, `convert.ts`): the channels embed and the
 * success value converts under `mapM`. A failure that is one record converts to another declaration of it (a literal that leaves its
 * tag out, to the interface with the tag). `undefined` when either type is not an Effect. */
export function effectConversion(from: TsirType, to: TsirType, ctx: DeclarationScope, success: ValueConversion, failure: ValueConversion): ((term: string) => string) | "identity" | undefined {
  const src = effectChannels(from, ctx)
  const dst = effectChannels(to, ctx)
  if (src === undefined || dst === undefined) return undefined
  let pi: string | null
  let iota: string | null
  try {
    pi = projectionOf(src.R, dst.R, ctx)
    const record = [src.E, dst.E].every((type) => recordOf(type, ctx.program.facts.types) !== undefined) ? failure(src.E, dst.E) : undefined
    iota = record === undefined || record === "identity" ? injectionOf(src.E, dst.E, ctx) : `(fun x => ${record("x")})`
  } catch (error) {
    if (error instanceof TranslatorRefusal) return undefined
    throw error
  }
  const value = isNeverType(src.A) ? ((term: string) => `(${EMPTY}.elim ${term})`) : success(src.A, dst.A)
  if (value === undefined) return undefined
  if (pi === null && iota === null && value === "identity") return "identity"
  return (term) => {
    const embedded = pi === null && iota === null ? term : `(${LIB}.embed ${pi ?? "(fun x => x)"} ${iota ?? "(fun x => x)"} ${term})`
    return value === "identity" ? embedded : `(${LIB}.mapM (fun x => ${value("x")}) ${embedded})`
  }
}

/** The channel of its first argument, the computation it is given, whose value each row that takes a callback hands to it
 * (EL-COMP-011 §4): what the computation succeeds with, or what it fails with (`catchTag` hands on a variant of that). */
const HANDS: ReadonlyMap<string, "A" | "E"> = new Map([
  ["map", "A"],
  ["flatMap", "A"],
  ["catch", "E"],
  ["catchTag", "E"],
])

/** The row of `Effect` that `expr` is a call of (`map`), or `undefined`. Each is generic in the channels of the computations it is
 * given; a port read or a port operation is no such row: it takes its arguments at the types the port declares. */
export function effectRowOf(expr: TsirExpr): string | undefined {
  const prefix = "pkg:effect/Effect#"
  return expr.k === "libCall" && expr.model.startsWith(prefix) ? expr.model.slice(prefix.length) : undefined
}

/** The type of the value the call `expr` of a row of `Effect` hands to its callback: `undefined` where the row is not known to take one,
 * or its first argument is no computation. */
export function handedByRow(expr: Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>, decls: ReadonlyMap<string, TsirTypeDecl>): TsirType | undefined {
  const channel = HANDS.get(effectRowOf(expr) ?? "")
  const given = expr.args[0]
  return channel === undefined || given === undefined ? undefined : channelsIn(given.type, decls)?.[channel]
}
