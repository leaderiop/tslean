// T-P6-186: maps keyed by a union of string literals or by a string enum. The key is a `JsKey.str`, as an element of a
// set of them is; `get`, `set`, `delete`, iteration and the constructors read it so.
export type AB = "a" | "b"
export enum Color { Red = "red", Blue = "blue" }
export type Counts = Map<AB, number>
export type ByColor = ReadonlyMap<Color, number>
export interface Held { readonly counts: ReadonlyMap<"x" | "y", number> }

export function getUnion(m: ReadonlyMap<AB, number>, k: AB): number { return m.get(k) ?? 0 }
export function getInline(m: Map<"a" | "b", number>): number { return m.get("b") ?? 0 }
export function getEnum(m: ReadonlyMap<Color, number>, k: Color): number { return m.get(k) ?? 0 }
export function getAlias(m: Counts, k: AB): number { return m.get(k) ?? 0 }
export function getEnumAlias(m: ByColor, k: Color): number { return m.get(k) ?? 0 }
export function getField(h: Held, k: "x" | "y"): number { return h.counts.get(k) ?? 0 }
export function getAbsent(m: ReadonlyMap<AB, number | undefined>, k: AB): boolean { return m.get(k) === undefined }

export function sizeEmpty(): number { return new Map<AB, number>().size }
export function setLocal(k: AB): number { const m = new Map<AB, number>(); m.set(k, 5); return m.get("a") ?? 0 }
export function setEnum(k: Color): number { const m = new Map<Color, number>(); m.set(k, 5); return m.get(k) ?? 0 }
export function setTwice(k: AB): number { const m = new Map<AB, number>(); m.set("a", 1); m.set(k, 5); return m.size * 10 + (m.get("a") ?? 0) }
export function deleteLocal(k: AB): number { const m = new Map<AB, number>(); m.set("a", 1); m.set("b", 2); m.delete(k); return m.get("a") ?? 0 }

export function entriesSize(xs: readonly (readonly [AB, number])[]): number { return new Map<AB, number>(xs).size }
export function entriesGet(xs: readonly (readonly [AB, number])[], k: AB): number { return new Map(xs).get(k) ?? 0 }
export function entriesEnum(xs: readonly (readonly [Color, number])[], k: Color): number { return new Map<Color, number>(xs).get(k) ?? 0 }
export function copied(m: ReadonlyMap<AB, number>, k: AB): number { return new Map(m).get(k) ?? 0 }

export function sumEntries(m: ReadonlyMap<AB, number>): number { let n = 0; for (const e of m) n = n * 10 + (e[0] === "a" ? e[1] : e[1] + 1); return n }
export function listKeys(m: ReadonlyMap<AB, number>): AB[] { const out: AB[] = []; for (const e of m) out.push(e[0]); return out }
export function listColors(m: ReadonlyMap<Color, number>): Color[] { const out: Color[] = []; for (const e of m) out.push(e[0]); return out }

function wide(m: ReadonlyMap<string, number>, k: string): number { return m.get(k) ?? 0 }
export function widened(m: ReadonlyMap<AB, number>, k: string): number { return wide(m, k) }
export function fromOne(m: ReadonlyMap<"a", number>, k: AB): number { return getUnion(m, k) }
export function same(m: ReadonlyMap<AB, number>): ReadonlyMap<AB, number> { return m }
export function cast(m: Map<AB, number>, k: string): number { return (m as ReadonlyMap<string, number>).get(k) ?? 0 }
export function later(m: Later): number { return m.get("q") ?? 0 }
export type Later = ReadonlyMap<LaterKey, number>
export type LaterKey = "q" | "p"

// T-P6-195: the get-then-push update of a local map, whose key is an enum declaration.
export function grouped(xs: readonly AB[]): Map<AB, AB[]> {
  const m = new Map<AB, AB[]>()
  for (const x of xs) {
    const held = m.get(x)
    if (held === undefined) m.set(x, [x])
    else held.push(x)
  }
  return m
}
export function entriesGrouped(xs: readonly (readonly [AB, number])[]): Map<AB, number[]> {
  const m = new Map<AB, number[]>()
  for (const x of xs) {
    const k = x[0]
    const held = m.get(k)
    if (held === undefined) m.set(k, [x[1]])
    else held.push(x[1])
  }
  return m
}
export function groupedColors(xs: readonly Color[]): Map<Color, number[]> {
  const m = new Map<Color, number[]>()
  for (const x of xs) {
    const held = m.get(x)
    if (held === undefined) m.set(x, [0])
    else held.unshift(2)
  }
  return m
}
export function groupedWide(xs: readonly AB[]): Map<string, number[]> {
  const m = new Map<string, number[]>()
  for (const x of xs) {
    const held = m.get(x)
    if (held === undefined) m.set(x, [1])
    else held.push(2)
  }
  return m
}
