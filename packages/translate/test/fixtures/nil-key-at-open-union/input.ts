// T-P6-297: a union of records with no tag, and the keys of the values that reach it. The first functions run in Node and are
// `#guard`ed on the emitted Lean; the last ones hold a key without a value, which the record of the union cannot, and are refused.
export type U = { readonly a: number } | { readonly b: string }

export function hasB(u: U): boolean {
  return "b" in u
}
export function len(u: U): number {
  if ("b" in u) return u.b.length
  return u.a
}

// --- Admitted.
export function valued(b: string): number {
  return len({ a: 7, b })
}
export function every(w: { readonly a: number; readonly b: string }): number {
  return hasB(w) ? len(w) : -1
}
export function leftOut(a: number, b: string | undefined): U {
  return { a, ...(b !== undefined ? { b } : {}) }
}
export function leftOutTest(a: number, b: string | undefined): boolean {
  return hasB({ a, ...(b !== undefined ? { b } : {}) })
}
export function leftOutLen(c: boolean, b: string | undefined): number {
  const u: U = c ? { b: "arm" } : { a: 7, ...(b !== undefined ? { b } : {}) }
  return len(u)
}
function beside(u: string | U): string {
  return typeof u === "string" ? u : hasB(u) ? "b" : "a"
}
export function leftOutBesideText(b: string | undefined): string {
  return beside({ a: 7, ...(b !== undefined ? { b } : {}) })
}
export function overridden(b: string): boolean {
  const w = { a: 7, b: undefined }
  return hasB({ ...w, b })
}
export function present(b: string | undefined): boolean {
  const u: U = b === undefined ? { a: 7 } : { a: 7, b }
  return hasB(u)
}
interface Holder {
  readonly u: U
}
export function fieldBelow(b: string | undefined): boolean {
  const h: Holder = { u: { a: 7, ...(b !== undefined ? { b } : {}) } }
  return "b" in h.u
}
export function fieldValue(b: string | undefined): Holder {
  return { u: { a: 7, ...(b !== undefined ? { b } : {}) } }
}
export function elementBelow(b: string | undefined): boolean {
  const us: readonly U[] = [{ a: 7, ...(b !== undefined ? { b } : {}) }]
  return us.some((u) => "b" in u)
}
export function elementAmong(b: string | undefined): number {
  const us: readonly U[] = [{ a: 1 }, { a: 7, ...(b !== undefined ? { b } : {}) }, { b: "s" }]
  return us.filter((u) => "b" in u).length
}
export function updatedBelow(b: string | undefined, h: Holder): boolean {
  const next: Holder = { ...h, u: { a: 7, ...(b !== undefined ? { b } : {}) } }
  return "b" in next.u
}
export function returnedBelow(b: string | undefined): boolean {
  const make: (b: string | undefined) => U = (b) => ({ a: 7, ...(b !== undefined ? { b } : {}) })
  return "b" in make(b)
}
function pushed(b: string | undefined): readonly U[] {
  const us: U[] = []
  us.push({ a: 7, ...(b !== undefined ? { b } : {}) })
  return us
}
export function pushedBelow(b: string | undefined): boolean {
  return pushed(b).some((u) => "b" in u)
}

// --- Refused: Node answers `true`, or throws.
export function lostLocal(): boolean {
  const w = { a: 0, b: undefined }
  const u: U = w
  return "b" in u
}
export function lostLiteral(): boolean {
  const u: U = { a: 0, b: undefined }
  return "b" in u
}
export function lostMaybe(): boolean {
  const w: { readonly a: number; readonly b: string | undefined } = { a: 0, b: undefined }
  return hasB(w)
}
export function lostNull(): boolean {
  const w = { a: 0, b: null }
  return hasB(w)
}
export function lostCast(): boolean {
  const w = { a: 0, b: undefined }
  return hasB(w as U)
}
export function lostElement(): boolean {
  const w = { a: 0, b: undefined }
  const us: readonly U[] = [w]
  return us.some((u) => "b" in u)
}
export function lostField(): boolean {
  const w = { u: { a: 0, b: undefined } }
  const h: { readonly u: U } = w
  return "b" in h.u
}
export function lostMerge(): boolean {
  return hasB({ a: 0, ...(hasB({ b: "s" }) ? { b: undefined } : {}) })
}
export function lostRead(): number {
  const w = { a: 0, b: undefined }
  return len(w)
}
export function lostSecondWriter(): boolean {
  const w: { a: number; b?: string | undefined } = { a: 0, b: undefined }
  const write = (c: boolean, b: string | undefined): Holder => ({ u: { a: 7, ...(b !== undefined ? { b } : {}) }, ...(c ? { u: w } : {}) })
  return "b" in write(true, "s").u
}
export function lostSecondElement(): boolean {
  const w: { a: number; b?: string | undefined } = { a: 0, b: undefined }
  const list = (b: string | undefined): readonly U[] => [{ a: 7, ...(b !== undefined ? { b } : {}) }, w]
  return list(undefined).some((u) => "b" in u)
}
