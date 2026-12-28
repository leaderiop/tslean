export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export const W = (g: () => { x: number }): void => { g().x = 2 }
