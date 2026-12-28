export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function W(o: { x: number; l: number[]; q?: number }): void { Object.defineProperty(o, "x", { value: 2 }) }
