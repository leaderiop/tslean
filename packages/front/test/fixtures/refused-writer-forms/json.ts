export const K = { x: 1, l: [1] }
export const read = (): number => K.x + K.l.length
export function W(o: { x: number; l: number[]; q?: number }): string { return JSON.stringify(o, (_k, v) => { if (v && typeof v === "object") v.x = 2; return v }) }
