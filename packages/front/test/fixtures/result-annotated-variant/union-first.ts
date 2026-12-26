type UU = UA | { readonly k: "b"; readonly s: string }
type UA = { readonly k: "a"; readonly n: number }
type Held = { readonly one: UA; readonly many: readonly UA[] }

export function result(n: number): UA { return { k: "a", n } }
export function parameter(x: UA): number { return x.n }
export function cast(x: UU): UA { return x as UA }
export function list(n: number): readonly UA[] { return [{ k: "a", n }] }
export function option(n: number): UA | undefined { return n > 0 ? { k: "a", n } : undefined }
export async function promise(n: number): Promise<UA> { return { k: "a", n } }
export function map(n: number): ReadonlyMap<string, UA> { return new Map([["x", { k: "a", n }]]) }
export function lambda(f: (n: number) => UA): UA { return f(1) }
export function field(h: Held): UA { return h.one }
export const constant = result(1)
export class Maker {
  readonly by: number
  constructor(by: number) { this.by = by }
  make(n: number): UA { return { k: "a", n: n + this.by } }
}
