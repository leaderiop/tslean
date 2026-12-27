/* `k in v` of an `unknown` value that comes from outside (T-P6-421): what the prototype of the value is decides the answer. */
export const hasText = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v) && "toString" in v
export const hasX = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v) && "x" in v
export const ofDictionary = (d: Readonly<Record<string, unknown>>): boolean => hasText(d)
export const ofNumbers = (d: Readonly<Record<string, number>>): boolean => hasText(d)
export const ofField = (r: { readonly v: unknown }): boolean => hasText(r.v)
export const ofElements = (xs: readonly unknown[]): boolean => xs.some((x) => hasText(x))
export const ofFunction = (f: () => unknown): boolean => hasText(f())
export const closure = (n: number): ((v: unknown) => boolean) => (v) => n > 0 && hasText(v)
const helper = (v: unknown): boolean => hasText(v)
export const ofHelper = (v: unknown): boolean => helper(v)
/* A dictionary read by key (T-P6-432), and one value that gets to both questions. */
export const lacksKey = (d: Readonly<Record<string, number>>): boolean => d["x"] === undefined
export const lacksName = (d: Readonly<Record<string, number>>): boolean => d.x === undefined
export const lacksGiven = (d: Readonly<Record<string, number>>, k: string): boolean => d[k] === undefined
export const both = (d: Readonly<Record<string, number>>): boolean => d["x"] === undefined && hasText(d)

// No entry: nothing from outside gets to an `in`, or no `in` is asked.
export const ofParsed = (text: string): boolean => hasText(JSON.parse(text))
export const ofLiteral = (): boolean => hasText({ a: 1 })
export const ofHelperLiteral = (): boolean => helper({ a: 1 })
export const owns = (v: unknown): boolean => typeof v === "object" && v !== null && Object.hasOwn(v, "toString")
export const keysOf = (v: unknown): number => (typeof v === "object" && v !== null ? Object.keys(v).length : -1)
export const valuesOf = (v: unknown): number => (typeof v === "object" && v !== null ? Object.values(v).length : -1)
export const isList = (v: unknown): boolean => Array.isArray(v)
export const kindOf = (v: unknown): string => typeof v
export const ofNumber = (n: number): boolean => hasText(n)

// Objects with another prototype than `Object.prototype`, made in the program: refused by the translator.
class Point {
  readonly x: number
  constructor(x: number) {
    this.x = x
  }
  twice(): number {
    return this.x * 2
  }
}
interface Named {
  readonly name: string
}
export const ofInstance = (): boolean => hasText(new Point(1))
export const ofInstanceParameter = (p: Point): boolean => hasText(p)
export const ofFunctionValue = (): boolean => hasText(owns)
export const ofDate = (d: Date): boolean => hasText(d)
export const ofMap = (m: ReadonlyMap<string, number>): boolean => hasText(m)
export const ofError = (): boolean => hasText(new Error("x"))
export const ofRecord = (r: Named): boolean => hasText(r)
