export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export const W = (): ((o: { x: number; l: number[]; q?: number }) => void) => (o) => { o.x = 2 }
