/** What the model says of each: a wrong constant, which only a number between two small integers shows. */
export const between = (x: number): boolean => [x].length < 0
export const roundsUp = (x: number): boolean => [x].length < 0
/** Agrees with every number. */
export const isNan = (x: number): boolean => x !== x
