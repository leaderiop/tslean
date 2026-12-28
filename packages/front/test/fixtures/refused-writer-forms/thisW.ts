export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function W(this: { x: number }): void { this.x = 2 }
