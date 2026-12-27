// T-P6-407: a value whose literal type a cast or a type predicate claims, read by a member whose result depends on the value.
const third = (): number => 200 / 7
const one = (): number => 1
function isHalf(x: number): x is 0.5 { return x !== 0 }
function isOne(x: number): x is 1 { return x !== 0 }
const HALF = third() as 0.5
const sine = (x: number): boolean => isHalf(x) && Math.sin(x) < Math.sin(0.5)
const sameSine = (x: number, y: number): boolean => isOne(x) && isOne(y) && Math.sin(x) < Math.sin(y)
const sameText = (x: number, y: number): boolean => (isOne(x) && isOne(y) ? [x].join() === [y].join() : true)
const deep: readonly (readonly (readonly number[])[])[] = [[[1, 2]], [[3]]]
export function l01cast(): boolean { return Math.sin((200 / 7) as 0.5) < Math.sin(0.5) }
export function l01predicate(): boolean { return sine(200 / 7) }
export function l01constant(): boolean { return Math.sin(HALF) < Math.sin(0.5) }
export function l01local(): boolean { const x = third() as 0.5; return Math.sin(x) < Math.sin(0.5) }
export function l01whole(): boolean { return sameSine(0.25, 0.75) }
export function l01list(): boolean { return sameText(0.25, 0.75) }
export function l01zero(): boolean { const z = -0; return Math.atan2(z, -4) < Math.atan2(0, -4) }
export function l01flat(): string { const r = deep.flat((one() + 1) as 1); return typeof r[0] }
export function l01flatLess(): string { const r = [[1, 2], [3]].flat((one() - 1) as 1); return typeof r[0] }
export function l01flatOther(): string { const r = deep.flat(2 as 1); return typeof r[0] }
