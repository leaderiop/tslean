export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function W(o: { l: number[] }[]): void { o.slice()[0]!.l.push(1) }
