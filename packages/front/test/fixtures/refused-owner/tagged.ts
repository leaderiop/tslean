// T-P2-54: a `switch` (or a ternary) on a data-class union's `_tag` reads the
// narrowed variant's fields.
import * as Data from "effect/Data"

export class Plain extends Data.TaggedError("Boom")<{ readonly n: number }> {}
export class Other extends Data.TaggedError("Bam")<{ readonly n: number }> {}
export type Booms = Plain | Other

export const boomN = (e: Booms): number => {
  switch (e._tag) {
    case "Boom":
      return e.n
    case "Bam":
      return -e.n
  }
}

export const boomT = (e: Booms): number => (e._tag === "Boom" ? e.n : -e.n)

export class Left extends Data.TaggedError("L")<{ readonly n: number }> {}
export class Right extends Data.TaggedError("R")<{ readonly m: number }> {}
export type LR = Left | Right

export const lrN = (e: LR): number => {
  switch (e._tag) {
    case "L":
      return e.n + 1
    case "R":
      return e.m * 2
  }
}

export const lrT = (e: LR): number => (e._tag === "L" ? e.n : e.m)

const twice = (e: Booms): number => (e._tag === "Boom" ? e.n * 2 : e.n * 3)
const plainN = (p: Plain): number => p.n

export const boomPass = (e: Booms): number => {
  switch (e._tag) {
    case "Boom":
      return twice(e)
    case "Bam":
      return 0
  }
}

export const boomPlain = (e: Booms): number => (e._tag === "Boom" ? plainN(e) : 0)

export const boomTagged = (e: Booms): string => (e._tag === "Boom" ? e._tag : "other")

// A union field narrowed by its tag (the path), and an optional union narrowed by its tag.
export interface Holder {
  readonly e: Booms
}
export const holderN = (h: Holder): number => (h.e._tag === "Boom" ? h.e.n : -h.e.n)
export const optN = (e: Booms | undefined): number => (e === undefined ? 7 : e._tag === "Boom" ? e.n : 2 * e.n)
