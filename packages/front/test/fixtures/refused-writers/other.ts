export let hook = (o: { x: number }): void => { o.x = 3 }
export const { taken } = { taken: (o: { x: number }): void => { o.x = 3 } }
export default (o: { x: number }): void => { o.x = 3 }
// Code that hands `C` to such a function, or names it in a callback: the constant is refused.
export const C = { x: 1 }
export const readC = (): number => C.x
export const run = (f: (o: { x: number }) => void): void => { f(C) }
export const handsWriter = (): void => { run((o) => { o.x = 3 }) }
export const D = { x: 1 }
export const readD = (): number => D.x
hook(D)
// It writes while the module loads, and never again.
let count = 0
count++
