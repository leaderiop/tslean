export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function W(o: { x: number; l: number[]; q?: number }): void { let p!: typeof Object.assign; ({ assign: p } = Object); p(o, { x: 2 }) }
