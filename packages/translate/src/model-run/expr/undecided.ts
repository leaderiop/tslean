import type { Walk } from "@ts-lean/tsir"
import { Undecided } from "../stops.ts"
import type { Value } from "../values.ts"

/** The kinds of expression with no evaluation: they stop the run undecided. */

export function* evalExtCall(): Walk<Value> {
  throw new Undecided("an external library operation")
}

export function* evalYieldStar(): Walk<Value> {
  throw new Undecided("`yield*`")
}
