/** T-P6-657: what `new` runs for a class that extends one of the program and writes no constructor. */
import { Counted, step } from "./other.ts"

export class Range {
  readonly low: number
  readonly high: number
  constructor(a: number, b: number) {
    if (a > 1000) throw new RangeError("large")
    this.low = a < b ? a : b
    this.high = a < b ? b : a
  }
  width(): number { return this.high - this.low }
}

/** The parameters are those of the base, and its own fields come after. */
export class Named extends Range {
  readonly label = "range"
  readonly size = this.high - this.low
  isEmpty(): boolean { return this.size === 0 }
  text(): string { return this.label + String(this.low) }
}

/** Two levels, and no field of its own. */
export class Again extends Named {
  twice(): number { return this.size * 2 }
}

const checked = (n: number): number => {
  if (n < 0) throw new RangeError("negative")
  return n
}
/** Its initialiser throws, after the constructor of the base has run. */
export class Checked extends Range {
  readonly from = checked(this.low)
  start(): number { return this.from }
}

/** The base is in another module, has a rest parameter, and uses what only its module sees. */
export class Steps extends Counted {
  readonly next = step(this.count)
  sum(): number { return this.next + this.count }
}

/** A base without a constructor whose fields all have an initialiser. */
export class Fixed { readonly a = 1 }
export class Wide extends Fixed {
  readonly b = this.a + 1
  both(): number { return this.a + this.b }
}

/** Its initialisers read constants of the module that have the names of the parameters of the base, and of its object. */
const a = 7
const self = 100
export class Shadowed extends Range {
  readonly mine = a + self + this.low
  readonly list = [1, 2].map((b) => a + b).length + a
  readonly high2 = this.high + a
  sum(): number { return this.mine + this.list + this.high2 }
}

/** A parameter of the base has the name of the object that the initialisers read. */
export class Taking {
  readonly k: number
  constructor(self: number, x: number) { this.k = self - x }
}
export class OfTaking extends Taking {
  readonly x = this.k + 1
  sum(): number { return this.k + this.x }
}

/** Refused: the constructor of the base calls a method that `Over` overrides. */
export class Under {
  readonly k: number
  constructor() { this.k = this.kind() }
  kind(): number { return 1 }
}
export class Over extends Under {
  override kind(): number { return 2 }
}
/** Refused: an initialiser that calls a method, one that reads an accessor, and one that reads a field of its own class. */
export class Calls extends Range { readonly w = this.width() }
export class Tall extends Range {
  get tall(): number { return this.high }
  readonly t = this.tall
}
export class Later extends Range {
  readonly one = 1
  readonly two = this.one + 1
}
/** No constructor function: nothing gives `x` a value. */
export class Open extends Range { readonly x!: number }
/** Nor does anything give `y` a value, and the class below cannot do it. */
export class Bare { readonly y!: number }
export class Below extends Bare { readonly z = 1 }
/** The derived class is refused: the constructor of its base takes a default, a pattern, a tuple as its rest. Of the bases only the last is refused. */
export class Default {
  readonly n: number
  constructor(from: number = 3) { this.n = from }
}
export class OfDefault extends Default { get(): number { return this.n } }
export class Pattern {
  readonly n: number
  constructor({ n }: { readonly n: number }) { this.n = n }
}
export class OfPattern extends Pattern { get(): number { return this.n } }
export class Pair {
  readonly n: number
  constructor(...both: readonly [number, number]) { this.n = both[0] }
}
export class OfPair extends Pair { get(): number { return this.n } }
/** `new` of such a class stays refused. */
export const made = (): number => new Named(1, 2).size
/** Refused as a class: its base is no class of the program. */
export class Lost extends Error {
  readonly at = 1
  where(): number { return this.at }
}
