// T-P6-846: the program makes the object and somebody else gets it, who can write `m.get = …` without a cast. The entry about that write excludes it.
export const toCallback = (f: (m: Map<string, number>) => number): number | undefined => { const m = new Map([["a", 1]]); f(m); return m.get("a") }
export const inRecord = (f: (r: { readonly d: Date }) => number): number => { const d = new Date(1); f({ d }); return d.getTime() }
export const inList = (f: (ds: readonly Date[]) => number): number => { const d = new Date(1); f([d]); return d.getTime() }
export interface Pair { readonly m: Map<string, number>; readonly read: () => number | undefined }
export const withReader = (): Pair => { const m = new Map([["a", 1]]); return { m, read: () => m.get("a") } }
export const LIST: ReadonlyMap<string, number> = new Map([["a", 1]])
export const ofConstant = (): number | undefined => LIST.get("a")
