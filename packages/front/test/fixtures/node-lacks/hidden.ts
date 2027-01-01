// No declaration of TypeScript's library is behind the name here: the type is `any`, or one of the program. Each `in…` uses the built-in all the same.
export const inAny = (x: number): number => (Math as any).f16round(x)
export const inHeld = (x: number): number => { const m: any = Math; return m.f16round(x) }
export const inParameter = (m: any, x: number): number => m.f16round(x)
export const inGlobal = (x: number): number => (globalThis as any).Math.f16round(x)
export const inOwnType = (x: number): number => (Math as unknown as { f16round(x: number): number }).f16round(x)
export const inText = (s: string): string => (RegExp as any).escape(s)
export const inTypeof = (): boolean => typeof (Math as any).f16round === "function"
export const inMap = (m: Map<string, number>): number => (m as any).getOrInsert("a", 1)
interface Own { getOrInsert(key: string, value: number): number }
export const ask = (m: Own): number => m.getOrInsert("a", 1)
export const inInterface = (m: Map<string, number>): number => ask(m)
export const inAssigned = (m: Map<string, number>): number => { const o: Own = m; return o.getOrInsert("a", 1) }
export const inReturned = (m: Map<string, number>): Own => m
interface Rounds { readonly f16round?: (x: number) => number }
export const round = (m: Rounds): number => { const f = m.f16round; return f === undefined ? 0 : f(1) }
export const inArgument = (): number => round(Math)
