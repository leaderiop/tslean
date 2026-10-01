// A top-level call and a top-level loop write module state through a function.
const R: { count: number } = { count: 1 }
function init(): void {
  R.count = 3
}
init()
export const initVal = (n: number): number => R.count + n
const L: { n: number } = { n: 1 }
for (const x of [1, 2]) L.n += x
export const loopVal = (n: number): number => L.n + n
