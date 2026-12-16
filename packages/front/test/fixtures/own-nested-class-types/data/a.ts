// T-P6-66: a tagged data class of a namespace (EL-COMP-011 §6) sharing the name
// of the module's top-level record class.
import { Data } from "effect"

export class Fault {
  readonly at!: number
}

export namespace NS {
  export class Fault extends Data.TaggedError("Fault")<{ readonly reason: string }> {}
}

export function topFault(f: Fault): Fault {
  return f
}

export function nsFault(f: NS.Fault): NS.Fault {
  return f
}
