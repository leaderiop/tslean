export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export async function W(o: { x: number; l: number[]; q?: number }): Promise<void> { await 1; o.x = 2 }
