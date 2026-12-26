import { Effect } from "effect"

type Held = { readonly one: UA; readonly many: readonly UA[] }
type UA = { readonly k: "a"; readonly n: number }
type UU = UA | { readonly k: "b"; readonly s: string }

function make(n: number): UA { return { k: "a", n } }
export function asUnion(n: number): UU { return make(n) }
export function read(x: UA): number { return x.n }
export function readMade(n: number): number { return read(make(n)) }
export const constant = make(1)
export function ofConstant(n: number): UU { return n > 0 ? constant : { k: "b", s: "z" } }
export function lambda(n: number): UU { const f = (m: number): UA => ({ k: "a", n: m }); return f(n) }
class Maker {
  readonly by: number
  constructor(by: number) { this.by = by }
  make(n: number): UA { return { k: "a", n: n + this.by } }
  asUnion(n: number): UU { return n > 0 ? make(n) : { k: "a", n: this.by } }
}
export const makerOf = (by: number): Maker => new Maker(by)
function list(n: number): readonly UA[] { return [make(n), { k: "a", n: 9 }] }
export function listed(n: number): readonly UU[] { return list(n) }
export function first(n: number): UU | undefined { return list(n)[0] }
function option(n: number): UA | undefined { return n > 0 ? make(n) : undefined }
export function optional(n: number): UU | undefined { return option(n) }
export function present(n: number): UU { return option(n) ?? { k: "b", s: "none" } }
export function held(x: Held): UU { return x.one }
export function hold(n: number): number { const h: Held = { one: make(n), many: list(n) }; return h.one.n + h.many.length }
export function cast(x: UA): UU { return x as UA }
export function arrayOf(x: UA): string { return Array.of(x as UA)[0]?.k ?? "" }
export function succeed(x: UA): Effect.Effect<UA> { return Effect.succeed(x as UA) }
export function succeedMade(n: number): Effect.Effect<UU> { return Effect.succeed(make(n)) }
async function promise(n: number): Promise<UA> { return make(n) }
export async function promised(n: number): Promise<UU> { return await promise(n) }
