/** Classes to whose type another declaration adds (T-P6-142): an interface that declares a field again adds nothing to `Again`
 * and to `Below`, which extends a class merged with one, so a lost read of their members must not leave them admitted with a
 * member unseen; `Grown` gets a field that no instance holds and is refused in any run. */
export class Again {
  readonly n: number = 1
}

export class Grown {
  readonly n: number = 1
}

export interface Base {
  readonly n: number
}

export class Base {
  readonly n: number = 1
}

export class Below extends Base {}

declare module "./augmented.ts" {
  interface Again {
    readonly n: number
  }
  interface Grown {
    readonly inner: number
  }
}

export const readAgain = (again: Again): number => again.n

export const readBelow = (below: Below): number => below.n

export const readGrown = (grown: Grown): number => grown.n
