export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export const W = class { go(o: { x: number; l: number[]; q?: number }): void { o.x = 2 } }
