/** T-P6-461: what the search for Function asks the checker. `steps` reads it out of a class under two keys that nobody knows and calls it, so
 * the state is refused, since `source` gives the program a text that can have the name "constructor" (T-P6-585), and the other read refuses nothing; swept with a checker panic at each question, the state stays refused. */
export const K: { readonly x: number } = { x: 1 }
export const readK = (): number => K.x

class C {
  readonly v: number
  constructor(v: number) {
    this.v = v
  }
}
interface Objects {
  [key: string]: object
}

export const source = (): string => String(C)
// A name of the host, the text of an unknown value, and a constant between two texts.
export function harmless(value: unknown, a: string, b: string): string {
  const between = ", "
  console.log(String(value))
  return `${a}${between}${b}`
}

// A value that a test shows to be a text.
export function tested(d: { readonly [key: string]: string }, at: string): readonly string[] {
  const value = d[at]
  return typeof value === "string" ? [value] : []
}

export function steps(c: string, code: string): void {
  const held = { f: (new C(1) as unknown as { [key: string]: Objects })[c]![c]! }
  ;(held as unknown as { f: (text: string) => () => void }).f(code)()
}
