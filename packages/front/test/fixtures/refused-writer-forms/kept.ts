export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
let kept: { x: number } | undefined
export function W(o: { x: number; l: number[]; q?: number }): void { kept = o }
export function W2(): void { if (kept) kept.x = 2 }
