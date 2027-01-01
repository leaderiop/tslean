/** How a run ends without a value: it leaves the model, it takes too long, it meets a form with no row, or it reads a constant with no value. */

type ModelError = "unsafeNumber" | "nonIntegral" | "unsupported"

const REASON: Readonly<Record<ModelError, string>> = {
  unsafeNumber: "an integer beyond the safe range ±(2^53 - 1), where JavaScript would round",
  nonIntegral: "a non-integral number, with which the model does not compute",
  unsupported: "an operation the model does not support",
}

/** The reference evaluation leaves the model, or the run cannot finish (a verdict `fails`). */
export class Fail extends Error {
  readonly why: string
  constructor(why: string) {
    super(why)
    this.why = why
  }
}

/** The run takes more steps than `costs.ts#WORK_BUDGET` (a verdict `dear`): nothing is said against its value. */
export class TooDear extends Error {
  readonly why = "Lean's kernel would take longer to evaluate it than the translator allows for one constant. This says nothing against its value"
}

/** The reference evaluation has no row for a form (a verdict `undecided`). */
export class Undecided extends Error {
  readonly why: string
  constructor(why: string) {
    super(why)
    this.why = why
  }
}

/** The run reads a constant that itself fails or is undecided (a verdict `blocked`): the constants on the path to it, and its reason. */
export class Blocked extends Error {
  readonly reads: readonly string[]
  readonly why: string
  constructor(reads: readonly string[], why: string) {
    super(why)
    this.reads = reads
    this.why = why
  }
}

export const fail = (error: ModelError, what: string): never => {
  throw new Fail(`${what} leaves the verified model: ${REASON[error]}`)
}
