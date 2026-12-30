/** How a run ends without a value: it leaves the model, it meets a form with no row, or it reads a constant with no value. */

type ModelError = "unsafeNumber" | "nonIntegral" | "signOfZero" | "unsupported"

const REASON: Readonly<Record<ModelError, string>> = {
  unsafeNumber: "an integer beyond the safe range ±(2^53 - 1), where JavaScript would round",
  nonIntegral: "a non-integral number, with which the model does not compute",
  signOfZero: "a division by zero, whose result depends on the sign of a zero the model folds",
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
