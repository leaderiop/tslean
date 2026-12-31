/** T-P6-325: a type declared in a body. Several have the name of another type. */
export interface Shape { readonly kind: "outer"; readonly a: number }
export type Name = string

export function alias(): number {
  type T = { readonly a: number }
  const t: T = { a: 1 }
  return t.a
}
export function declared(): number {
  interface Local { readonly a: number; readonly b: string }
  const t: Local = { a: 2, b: "xyz" }
  return t.a + t.b.length
}
/** The local type hides the one of the module. */
export function hides(): boolean {
  interface Shape { readonly a: boolean }
  const t: Shape = { a: true }
  return t.a
}
export function outer(): number {
  const t: Shape = { kind: "outer", a: 8 }
  return t.a
}
export function hidesAlias(): number {
  type Name = number
  const n: Name = 5
  return n + 1
}
/** Two types of one name in one function. */
export function twice(): string {
  let out = ""
  {
    type T = { readonly a: number }
    const t: T = { a: 1 }
    out += String(t.a)
  }
  {
    type T = { readonly a: string }
    const t: T = { a: "s" }
    out += t.a
  }
  return out
}
/** The use stands before the declaration. */
export function before(): number {
  const n: Late = 3
  type Late = number
  return n
}
export function unionOf(): number {
  type Move = { readonly k: "go"; readonly by: number } | { readonly k: "stop" }
  const of = (m: Move): number => (m.k === "go" ? m.by : 0)
  return of({ k: "go", by: 4 }) * 10 + of({ k: "stop" })
}
export function inBranches(): number {
  let sum = 0
  for (const n of [1, 2, 3]) {
    type Step = { readonly n: number }
    const s: Step = { n }
    switch (n) {
      case 2: {
        interface Two { readonly twice: number }
        const t: Two = { twice: s.n * 2 }
        sum += t.twice
        break
      }
      default:
        sum += s.n
    }
  }
  return sum
}
function generic<A>(x: A): readonly A[] {
  type Held = { readonly it: A }
  const h: Held = { it: x }
  return [h.it, h.it]
}
export function genericNumber(): number { return generic(3).length }
export function genericText(): string { return generic("q")[1] ?? "" }
export function inLambda(): readonly number[] {
  return [1, 2].map((n) => {
    type P = { readonly p: number }
    const p: P = { p: n + 1 }
    return p.p
  })
}
export function merged(): number {
  interface M { readonly a: number }
  interface M { readonly b: number }
  const m: M = { a: 1, b: 2 }
  return m.a * 10 + m.b
}
export function afterReturn(): number {
  const t: After = 3
  return t
  type After = number
}
export function inCase(): number {
  const n: number = 2
  switch (n) {
    case 1:
      type One = number
      const o: One = 5
      return o
    case 2:
      interface Two { readonly z: number }
      const t: Two = { z: 7 }
      return t.z
    default:
      return 0
  }
}
export function onlyTypeInCase(): number {
  const n: number = 1
  let r = 0
  switch (n) {
    case 1:
      type Q = number
    case 2:
      r = 4
      break
    default:
      r = 9
  }
  return r
}
export function localExtends(): number {
  interface A { readonly a: number }
  interface B extends A { readonly b: number }
  const b: B = { a: 1, b: 2 }
  const a: A = b
  return a.a + b.b
}
export function typeofLocal(): number {
  const base = { a: 1, b: "s" }
  type Base = typeof base
  const c: Base = { a: 2, b: "tt" }
  return c.a + c.b.length
}
export function localGeneric(): number {
  type Box<T> = { readonly it: T }
  const a: Box<number> = { it: 1 }
  const b: Box<string> = { it: "two" }
  return a.it + b.it.length
}
export function localUnionList(): string {
  type U = { readonly t: "a"; readonly x: number } | { readonly t: "b"; readonly y: string }
  const us: readonly U[] = [{ t: "a", x: 1 }, { t: "b", y: "z" }]
  let s = ""
  for (const u of us) s += u.t === "a" ? String(u.x) : u.y
  return s
}
