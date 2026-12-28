// T-P6-441: functions of the program that write what they are given. Each is refused, and a client can hand `K` to it.
export const K = { x: 1 }
export const readK = (): number => K.x
export function byParameter(o: { x: number }): void { o.x = 2 }
export const byAlias = (o: { x: number }): void => { const p = o; p.x = 2 }
export const byClosure = (o: { x: number }): (() => void) => () => { o.x = 2 }
export const byAny = (o: any): void => { o["x"] = 2 }
export const byPattern = (o: { x: number }): void => { ({ x: o.x } = { x: 2 }) }
export const byBuiltIn = (o: { x: number }): void => { Object.assign(o, { x: 2 }) }
export class ByGetter { readonly o: { x: number }; constructor(o: { x: number }) { this.o = o } get now(): number { this.o.x = 2; return 1 } }
export const calls = (n: number): number => { const o = { x: n }; byParameter(o); return o.x }
export const passesIt = (o: { x: number }): void => { byParameter(o) }
export const runs = (f: (o: { x: number }) => void, n: number): number => { const o = { x: n }; f(o); return 1 }
export const K2 = { y: 1 }
export const readK2 = (): number => K2.y
