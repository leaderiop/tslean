// module values that are computed when the module starts
const base = 2
const twice = (x: number): number => x * base
export const four = twice(2)
export const list = [1, 2, 3].map(twice)
export const text = `${four}-${list.length}`
export const firstBig = list.find((x) => x > 3) ?? 0
export const rec = { a: four, b: [four, text] } as const
const lazy = (): number => later
export const fromLazy = (): number => lazy()
const later = 7
export function all(): string { return `${four} ${list.join()} ${text} ${firstBig} ${rec.a} ${rec.b[1]} ${fromLazy()}` }
function hoisted(): number { return 3 }
export const h = hoisted2() + hoisted()
function hoisted2(): number { return 4 }
