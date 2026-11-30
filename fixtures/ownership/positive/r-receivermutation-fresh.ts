/** R-ReceiverMutation, safe variants: the mutated operand is fresh storage nobody else holds. */

export const sortedCopy = (xs: ReadonlyArray<number>): ReadonlyArray<number> => [...xs].sort((a, b) => a - b)

export const freshMap = (k: string): number => new Map<string, number>().set(k, 1).size
