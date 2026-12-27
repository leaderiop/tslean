/** T-P6-382: what the translator refuses over the types of 30 levels in `deep.ts`, with a message that does not write them out. */
import type { K0, Q0, T4 } from "./deep.ts"

export function claimedMore(xs: readonly K0[], all: boolean): Q0 | undefined { return xs.find((x): x is Q0 => all) }
export function claimedAgain(xs: readonly K0[], all: boolean): readonly Q0[] { const some = xs.filter((x): x is Q0 => all); return some.map((x) => x) }
export function listOfTwo(x: readonly [T4, T4]): readonly T4[] { return x }
