export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function W<T extends { x: number }>(o: T): void { o.x = 2 }
