/** T-P6-296: a field write on a `let` of a union. The Lean value of a union is no structure, so the write is the rebuild of the
 * one record the checker knows the local holds there. Every function is evaluated in Lean against a fresh Node run. */

type Sh = { kind: "c"; r: number; n: number } | { kind: "sq"; side: number; n: number; note?: string } | { kind: "dot"; n: number }

// The variant is known from the initialiser.
export function own(): number { let s: Sh = { kind: "c", r: 1, n: 0 }; s.r = 4; return s.r }
export function otherMember(): number { let s: Sh = { kind: "sq", side: 1, n: 0 }; s.side = 4; return s.side }
export function smallMember(): Sh { let s: Sh = { kind: "dot", n: 0 }; s.n = 4; return s }
export function shared(): number { let s: Sh = { kind: "c", r: 1, n: 0 }; s.n = 4; return s.n * 10 + s.r }
export function keepsTheRest(): Sh { let s: Sh = { kind: "sq", side: 7, n: 8 }; s.n = 9; return s }
export function twice(): Sh { let s: Sh = { kind: "c", r: 1, n: 0 }; s.r = 4; s.n = s.r + 1; return s }
export function compound(): number { let s: Sh = { kind: "c", r: 3, n: 0 }; s.r += 4; s.r *= 2; return s.r }
export function update(): number { let s: Sh = { kind: "c", r: 3, n: 0 }; s.r++; --s.n; return s.r * 10 + s.n }
export function updateRead(): number { let s: Sh = { kind: "c", r: 3, n: 0 }; const old = s.r++; return old * 10 + s.r }
export function chained(): Sh { let s: Sh = { kind: "c", r: 3, n: 0 }; s.r = s.n = 6; return s }
export function byKey(): number { let s: Sh = { kind: "c", r: 1, n: 0 }; s["r"] = 5; return s.r }
export function readsItself(): number { let s: Sh = { kind: "c", r: 2, n: 5 }; s.r = s.r * 10 + s.n; return s.r }
export function tag(): string { let s: Sh = { kind: "c", r: 1, n: 0 }; s.kind = "c"; return s.kind }
export function tagOfVariant(): string { let s: Extract<Sh, { kind: "c" }> = { kind: "c", r: 1, n: 0 }; s.kind = "c"; s.r = 2; return s.kind }
export function optionalField(): Sh { let s: Sh = { kind: "sq", side: 1, n: 0 }; s.note = "x"; return s }
export function optionalAssigned(): string { let s: Sh = { kind: "sq", side: 1, n: 0 }; s.note ??= "y"; return s.note }
export function fromSpread(q: { n: number }): Sh { let s: Sh = { ...q, kind: "c", r: 1 }; s.r = 2; return s }

// The variant is known from a test.
type Two = { kind: "c"; r: number; n: number } | { kind: "sq"; side: number; n: number }
const either = (b: boolean): number => (b ? 1 : 2)
export function narrowedIf(b: boolean): Two {
  let s: Two = b ? { kind: "c", r: either(b), n: 0 } : { kind: "sq", side: 2, n: 1 }
  if (s.kind === "c") s.r = 4
  else s.n = 5
  return s
}
export function narrowedReturn(b: boolean): number {
  let s: Two = b ? { kind: "c", r: 1, n: 0 } : { kind: "sq", side: 2, n: 1 }
  if (s.kind === "c") { s.n = 3; return s.n + s.r }
  s.side = 9
  return s.side
}
export function narrowedSwitch(b: boolean): Two {
  let s: Two = b ? { kind: "c", r: 1, n: 0 } : { kind: "sq", side: 2, n: 1 }
  switch (s.kind) {
    case "c": s.r += 1; break
    case "sq": s.n += 10; break
  }
  return s
}
export function sameVariant(b: boolean): number { let s: Two = b ? { kind: "c", r: 1, n: 0 } : { kind: "c", r: 2, n: 0 }; s.r *= 7; return s.r }
export function castThenTest(): number { let s = { kind: "c", r: 1, n: 0 } as Sh; if (s.kind === "c") { s.r = 3; return s.r } return 0 }

// Where the write stands.
export function inLoop(k: number): number { let s: Sh = { kind: "c", r: 0, n: 0 }; for (let i = 0; i < k; i++) { s.r += i; s.n += 1 } return s.r * 100 + s.n }
export function inLambda(xs: readonly number[]): number[] { return xs.map((x) => { let s: Sh = { kind: "c", r: 0, n: 1 }; s.r = x * 2; return s.r + s.n }) }
export const DOUBLED: readonly number[] = [1, 2].map((x) => { let s: Sh = { kind: "c", r: 0, n: 1 }; s.r = x * 2; return s.r + s.n })
export function ofConstant(): number { return (DOUBLED[0] ?? 0) * 10 + (DOUBLED[1] ?? 0) }

export function inForUpdate(): number { let s: Sh = { kind: "dot", n: 0 }; for (; s.n < 3; s.n++) {} return s.n }
export function inWhile(): number { let s: Sh = { kind: "dot", n: 0 }; while (s.n < 3) s.n += 2; return s.n }
export function inTry(b: boolean): number { let s: Sh = { kind: "dot", n: 0 }; try { s.n = 1; if (b) throw new Error("x"); s.n = 2 } catch { s.n += 10 } return s.n }
export function inFinally(): number { let s: Sh = { kind: "dot", n: 1 }; try { s.n = 3 } finally { s.n += 2 } return s.n }
export function readBeforeFinally(): number { let s: Sh = { kind: "dot", n: 1 }; try { return s.n } finally { s.n = 9 } }

// The value is converted to the type of the field.
type Deep = { kind: "c"; r: number | null; v: string | number; in: Two; xs: number[]; f?: number | undefined } | { kind: "none" }
export function nilField(): number { let s: Deep = { kind: "c", r: null, v: 1, in: { kind: "c", r: 0, n: 0 }, xs: [] }; s.r = 4; return s.r }
export function toNil(): boolean { let s: Deep = { kind: "c", r: 3, v: 1, in: { kind: "c", r: 0, n: 0 }, xs: [] }; s.r = null; return s.r === null }
export function orAssigned(): number { let s: Deep = { kind: "c", r: null, v: 1, in: { kind: "c", r: 0, n: 0 }, xs: [] }; s.r ??= 7; return s.r }
export function unionField(): boolean { let s: Deep = { kind: "c", r: 3, v: 1, in: { kind: "c", r: 0, n: 0 }, xs: [] }; s.v = "x"; return s.v === "x" }
export function variantField(): Two { let s: Deep = { kind: "c", r: 3, v: 1, in: { kind: "c", r: 0, n: 0 }, xs: [] }; s.in = { kind: "sq", side: 2, n: 3 }; return s.in }
export function listField(ys: number[]): number { let s: Deep = { kind: "c", r: 3, v: 1, in: { kind: "c", r: 0, n: 0 }, xs: [] }; s.xs = ys; return s.xs.length }
export function toUndefined(): boolean { let s: Deep = { kind: "c", r: 3, v: 1, in: { kind: "c", r: 0, n: 0 }, xs: [], f: 1 }; s.f = undefined; return s.f === undefined }

// Other unions: a tag that is a boolean, a generic one, a record beside a text, one with no tag (its Lean value is a record).
type Res = { ok: true; value: number } | { ok: false; error: string }
export function boolTag(): number { let r: Res = { ok: true, value: 1 }; r.value = 6; return r.value }
type Box<T> = { tag: "g"; a: T } | { tag: "h"; h: number }
export function generic(): string { let s: Box<string> = { tag: "g", a: "x" }; s.a = "y"; return s.a }
type TextOr = string | { a: number; b: number }
export function besideText(): number { let s: TextOr = { a: 1, b: 2 }; s.a = 5; return s.a * 10 + s.b }
// Its other field has the name of an own, non-enumerable property of an `Error`, which a spread would not copy: a write copies nothing.
type Failed = { ok: true; value: number } | { ok: false; message: string; code: number }
export function errorNamed(): string { let r: Failed = { ok: false, message: "m", code: 1 }; r.code = 2; return r.message }
type Open = { x: number } | { y: string }
export function untagged(): number { let u: Open = { x: 1 }; u.x = 2; return u.x }
export function castWithMore(): number { let s = { kind: "c", r: 1, n: 0, more: 1 } as Sh; if (s.kind === "c") { s.r = 3; return s.r } return 0 }
