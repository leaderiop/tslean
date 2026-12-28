export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function* W(o: { x: number; l: number[]; q?: number }): Generator<number> { yield 1; o.x = 2 }
