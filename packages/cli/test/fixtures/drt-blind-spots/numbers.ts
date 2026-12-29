/** What the model says of each: a wrong constant, which only a number between two small integers shows. */
export const between = (x: number): boolean => x !== x && false
export const roundsUp = (x: number): boolean => x !== x && false
export const samePart = (x: number, y: number): boolean => x !== x && y !== y && false
/** Agrees with every number. */
export const isNan = (x: number): boolean => x !== x
