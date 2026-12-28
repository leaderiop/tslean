export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function W(o: { x: number; l: number[]; q?: number }): void { const p = Reflect.get(Object, "assign") as typeof Object.assign; p(o, { x: 2 }) }
