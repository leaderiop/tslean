export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function W(o: { x: number; l: number[]; q?: number }): void { const p = Object.getOwnPropertyDescriptor(Object, "assign")!.value as typeof Object.assign; p(o, { x: 2 }) }
