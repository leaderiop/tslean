/** T-P6-498: what the look for calls in sight asks the checker. All calls but the last one are harmless; the last one gives a value of the
 * package a function with a `toString` of its own, so the state is refused. Swept with a checker panic at each question, it stays refused. */
import { Kind, last, map, tools, wide } from "tsl-shapes"
import { tools as passedOn } from "./input.ts"
export * from "tsl-shapes"

export const K: { readonly x: number } = { x: 1 }
export const readK = (): number => K.x

interface Gateway { readonly charge: (id: string) => number }
interface Other { readonly charge: (id: string) => number; readonly other: number }

// The read that goes on.
export function kept(d: { readonly [key: string]: object }, at: string): readonly unknown[] {
  return [d[at]]
}

// A member that the project declares, of a parameter of two types, by a name and by a pattern.
export function given(g: Gateway | Other, id: string): number {
  let charge: Gateway["charge"]
  ;({ charge } = g)
  return g.charge(id) + charge(id)
}

// A number and the name of a type are no text.
export function harmless(n: number | undefined): void {
  last()(1, typeof n)
  map(n, (value) => value)
}

// What the library's `bind` gives is the function it stands on.
export function bound(text: string): number {
  return ((s: string): number => s.length).bind(null)(text)
}

// A method that the package declares is its code, whatever it is given.
export function used(text: string): void {
  const made = tools()
  made.next.use(text)
}

// The type of the method is compared in all its parts.
export function usedWithAll(text: string): void {
  wide().all(text, [1, "x"], { ...tools(), in: text }, [text], {}, Kind)
}

// The package's method is known behind a source of the project that passes the package on, too (T-P6-779). The source is this file.
export function usedBehindASource(text: string): void {
  passedOn().use(text)
}

// A function of the package that is named and not called can get the object.
export function handsOver(): void {
  ;[K].forEach(last)
}

interface Texts { (): number; readonly toString: () => string }
export function run(text: number | Texts): unknown {
  return last()(text)
}
