/** A module after every row (T-CHK-38): none of its declarations is touched by a port above. */
export interface Last {
  readonly z: number
}

export const last = (x: number): number => x + 5
