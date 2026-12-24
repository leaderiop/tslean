/** Classes whose members the checker is asked for (T-P6-142): an interface that declares a field again adds nothing to `Again`,
 * nor to `Below`, which extends a class merged with one, so both are admitted, and a lost read of what their types hold must
 * refuse them. */
export class Again {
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
}

export const readAgain = (again: Again): number => again.n

export const readBelow = (below: Below): number => below.n
