// T-P6-66: three classes named `Point` in one module. Only the top-level one is
// the module's record (`t:<owner.ts>#Point`, { x, y }); the class local to
// `makeLocal` ({ label }) and the class of the namespace `NS` ({ q }) are other
// classes, which this module must never map to that record.

export class Point {
  readonly x!: number
  readonly y!: number
}

export function makeLocal() {
  class Point {
    readonly label!: string
  }
  return new Point()
}

export namespace NS {
  export class Point {
    readonly q!: boolean
  }
}

/** The top-level class: the module's record. */
export function passTop(p: Point): Point {
  return p
}

/** The namespace's class at a parameter and a return type. */
export function ownNs(p: NS.Point): NS.Point {
  return p
}

/** The namespace's class at a field. */
export interface HolderNs {
  readonly p: NS.Point
}

/** The function-local class at a parameter and a return type. */
export function ownLocal(p: ReturnType<typeof makeLocal>): ReturnType<typeof makeLocal> {
  return p
}

/** The function-local class at a field. */
export interface HolderLocal {
  readonly p: ReturnType<typeof makeLocal>
}

/** An alias whose target names the namespace's class. */
export type AliasNs = NS.Point

export function viaAlias(p: AliasNs): AliasNs {
  return p
}

/** The namespace's class VALUE (`typeof NS.Point`): a constructor, never an instance of a class. */
export function ctorNs(c: typeof NS.Point): typeof NS.Point {
  return c
}
