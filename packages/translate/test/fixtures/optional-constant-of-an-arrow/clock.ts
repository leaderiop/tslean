/** T-P6-353: the clock is a parameter of a function, and a constant has none. */
const clock: (() => number) | undefined = () => Date.now()
export const timed = (n: number): number => clock() + n
