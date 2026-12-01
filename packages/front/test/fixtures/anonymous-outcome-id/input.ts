// T-P6-36: module-level declarations that bind no single name (destructuring, refused TSL-E230 until T-P6-19).
// Before T-P6-36 each got the outcome id `v:<rel>#anonymous`, so two of them shared one row id, and the id was the
// id of the constant `anonymous` below.
export const [a, b] = [1, 2]
export const { x, y: [z], ...rest } = { x: 3, y: [4] as [number], w: 5 }
export const anonymous = 6
var [r] = [7]
var [r] = [8]
const [] = [9]
const {} = {}
export const readA = (): number => a
export const readAnonymous = (): number => anonymous
