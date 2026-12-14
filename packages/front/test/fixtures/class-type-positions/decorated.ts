// T-P6-05: a decorator is refused (TSL-E242, T-P2-56) before the Effect adapter classes are set aside, so a decorated
// tagged data class is refused like any decorated class, though its type is the adapter's record.
import * as Data from "effect/Data"

function keep<T>(value: T, _context: ClassDecoratorContext): T {
  return value
}

@keep
export class Stamped extends Data.TaggedError("Stamped")<{ readonly at: number }> {}

/** Control: the same data class undecorated is the adapter's record. */
export class Plain extends Data.TaggedError("Plain")<{ readonly at: number }> {}
