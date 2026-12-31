/** A `let` that nothing writes is no freer than a `const`: what it holds can change. */
let list: number[] = [1]
const same: number[] = [1]
let made = Date.now()
const madeToo = Date.now()
export function grow(): number { list.push(2); return list.length }
export function growSame(): number { same.push(2); return same.length }
export const readMade = (): number => made
export const readMadeToo = (): number => madeToo
