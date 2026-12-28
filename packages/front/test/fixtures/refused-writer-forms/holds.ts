export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export const W = (b: { p: { x: number } }): void => { b.p.x = 2 }
