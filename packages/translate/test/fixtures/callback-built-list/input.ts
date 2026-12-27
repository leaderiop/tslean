import { readAll, read, text, texts, type Holder, type U } from "./shared.ts"

// What a call of the library builds of what the program writes in it, the calls the model has. Each key `b` is there only with a value.
const mapped = (n: number): readonly U[] => texts(n).map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))
export const map = (n: number): number => readAll(mapped(n))
export function mapIndex(n: number): number { const us: readonly U[] = texts(n).map((b, i) => ({ a: i, ...(b !== undefined ? { b } : {}) })); return readAll(us) }
export function mapAnnotated(n: number): number { const us: readonly U[] = texts(n).map((b): Holder => ({ a: 0, ...(b !== undefined ? { b } : {}) })); return readAll(us) }
export function mapBlock(n: number): number {
  const us: readonly U[] = texts(n).map((b) => {
    if (n > 1) return { a: 0, ...(b !== undefined ? { b } : {}) }
    return { a: 1 }
  })
  return readAll(us)
}
export function mapOptional(n: number): number {
  const bs = n > 0 ? texts(n) : undefined
  const us: readonly U[] | undefined = bs?.map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) }))
  return us === undefined ? -1 : readAll(us)
}
export function mapBelow(n: number): number { const h: { readonly us: readonly U[] } = { us: texts(n).map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) })) }; return readAll(h.us) }
export function mapNested(n: number): number {
  const uss: readonly (readonly U[])[] = texts(n).map((b) => [b, "z"].map((c) => ({ a: 0, ...(c !== undefined ? { b: c } : {}) })))
  return uss.reduce((sum, us) => sum + readAll(us), 0)
}
export function mapSpread(n: number): number { const us: readonly U[] = [...texts(n).map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) })), { a: 1 }]; return readAll(us) }
export function mapArm(n: number): number { const us: readonly U[] = n > 1 ? texts(n).map((b) => ({ a: 0, ...(b !== undefined ? { b } : {}) })) : []; return readAll(us) }
export function filter(n: number): number { const b = text(n); const us: readonly U[] = [{ a: n, ...(b !== undefined ? { b } : {}) }, { a: 9, b: "k" }].filter((x) => x.a !== 2); return readAll(us) }
export function mapFilter(n: number): number { const us: readonly U[] = texts(n).map((b) => ({ a: n, ...(b !== undefined ? { b } : {}) })).filter((x) => x.a !== 1); return readAll(us) }
export function slice(n: number): number { const b = text(n); const us: readonly U[] = [{ a: 0, b: "k" }, { a: n, ...(b !== undefined ? { b } : {}) }].slice(1); return readAll(us) }
export function sorted(n: number): number { const b = text(n); const us: readonly U[] = [{ a: 1, ...(b !== undefined ? { b } : {}) }, { a: n, b: "kkk" }].toSorted((x, y) => x.a - y.a); return readAll(us) }
export function concat(n: number): number {
  const b = text(n)
  const us: readonly U[] = [{ a: 0, ...(b !== undefined ? { b } : {}) }].concat([{ a: 1, ...(b !== undefined ? { b } : {}) }])
  return readAll(us)
}
export function flat(n: number): number { const b = text(n); const us: readonly U[] = [[{ a: 0, ...(b !== undefined ? { b } : {}) }], [{ a: 1, b: "k" }]].flat(); return readAll(us) }

const valueOf = (m: ReadonlyMap<string, U>, key: string): number => { const u = m.get(key); return u === undefined ? -1 : read(u) }
export function entries(n: number): number { const b = text(n); const m: ReadonlyMap<string, U> = new Map([["x", { a: 0, ...(b !== undefined ? { b } : {}) }]]); return valueOf(m, "x") + valueOf(m, "y") }
export function entriesMapped(n: number): number {
  const m: ReadonlyMap<string, U> = new Map([text(n), "z"].map((b) => ["x", { a: 0, ...(b !== undefined ? { b } : {}) }]))
  return valueOf(m, "x")
}
export function entriesCopied(n: number): number { const b = text(n); const m: ReadonlyMap<string, U> = new Map(new Map([["x", { a: 0, ...(b !== undefined ? { b } : {}) }]])); return valueOf(m, "x") }
const build = (b: string | undefined): { readonly a: number; readonly b?: string } => ({ a: 0, ...(b !== undefined ? { b } : {}) })
export function named(n: number): number { const us: readonly U[] = texts(n).map(build); return readAll(us) }
export function entriesInKey(n: number): number {
  const b = text(n)
  const m: ReadonlyMap<string, readonly U[]> = new Map([["x", [b].map((c) => ({ a: 0, ...(c !== undefined ? { b: c } : {}) }))]])
  return readAll(m.get("x") ?? [])
}
