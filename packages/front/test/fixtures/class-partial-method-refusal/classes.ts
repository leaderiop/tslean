// T-P0-70: a class whose method is refused keeps one outcome per method and
// its type's outcome; every refusal is located.

/** The finding's fixture: the LAST of two methods is refused. */
export class Acc {
  m1(n: number): number { return n + 1 }
  m2(n: number): number { return (n as unknown as { y: number }).y }
}

/** The FIRST method is refused; the later ones are lowered. */
export class First {
  a(n: number): number { return (n as unknown as { y: number }).y }
  b(n: number): number { return n + 2 }
  c(n: number): number { return n + 3 }
}

/** The MIDDLE method is refused; the one after it is lowered. */
export class Middle {
  a(n: number): number { return n + 1 }
  b(n: number): number { return (n as unknown as { y: number }).y }
  c(n: number): number { return n + 3 }
}

/** The LAST of three methods is refused. */
export class Last {
  a(n: number): number { return n + 1 }
  b(n: number): number { return n + 2 }
  c(n: number): number { return (n as unknown as { y: number }).y }
}

/** An overloaded method in the middle: refused once, at its first signature;
 * the method after its implementation is lowered. */
export class Overloaded {
  a(n: number): number { return n + 1 }
  b(n: number): number
  b(n: string): number
  b(n: number | string): number { return typeof n === "number" ? n : 0 }
  c(n: number): number { return n + 3 }
}

/** A method that calls its refused sibling is refused too (a call through `this` is TSL-E213 in v0). */
export class Caller {
  a(n: number): number { return (n as unknown as { y: number }).y }
  b(n: number): number { return this.a(n) + 1 }
  c(n: number): number { return n + 3 }
}

/** A class with no refused method is unchanged. */
export class Clean {
  a(n: number): number { return n + 1 }
  b(n: number): number { return n + 2 }
}
