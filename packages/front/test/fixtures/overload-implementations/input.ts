// T-P6-93: overload sets whose implementation has parameters with default values or binding patterns, or an inferred result.
// They are read from the signature the implementation writes itself. The functions run in Node beside the emitted Lean
// (`packages/translate/test/overload-implementations.test.ts`).

/** Stands for the options object of tempo's `format` and `parse`: a union of a string and a record is not modelled. */
export type Options = readonly string[]
export type Filter = (part: string) => boolean

/** The shape of tempo's `format`: one overload takes the options, the other the positional arguments. */
export function format(options: Options): string
export function format(inputDate: string, format?: string, locale?: string, genitive?: boolean, partFilter?: Filter): string
export function format(
  inputDateOrOptions: string | Options,
  format: string = "long",
  locale: string | undefined = "device",
  genitive: boolean | undefined = false,
  partFilter?: Filter,
): string {
  let date = ""
  if (typeof inputDateOrOptions === "object") {
    date = inputDateOrOptions[0] ?? ""
    format = inputDateOrOptions[1] ?? format
    genitive = inputDateOrOptions.length > 2
  } else {
    date = inputDateOrOptions
  }
  const kept = partFilter === undefined || partFilter(date) ? date : "-"
  return `${kept}|${format}|${locale}|${genitive ? "genitive" : "plain"}`
}
export function formats(d: string): string {
  return `${format(d)} ${format(d, "short")} ${format(d, undefined, "fr", true)} ${format(d, "x", undefined, undefined, (part) => part === "a")}`
}
export function formatOptions(d: string, name: string): string {
  return `${format([d])} ${format([d, name])} ${format([d, name, "genitive"])}`
}

/** The shape of tempo's `parse`: the type of `locale` is its default's. */
export function parse(options: Options): string
export function parse(dateStr: string, format?: string, locale?: string): string
export function parse(dateStrOrOptions: string | Options, format: string = "ISO8601", locale = "device"): string {
  if (typeof dateStrOrOptions === "string") return `${dateStrOrOptions}|${format}|${locale}`
  locale = dateStrOrOptions[1] ?? locale
  return `${dateStrOrOptions[0] ?? ""}|${format}|${locale}`
}
export function parses(d: string): string {
  return `${parse(d)} ${parse(d, "YYYY")} ${parse(d, undefined, "fr")} ${parse([d])} ${parse([d, "de"])}`
}

/** A default that reads the parameter before it, and a parameter that no overload has. */
export function pad(x: string): number
export function pad(x: string, by: number): number
export function pad(x: string, by: number = x.length, suffix = "ab"): number {
  return by * 10 + suffix.length
}
export function pads(x: string): number {
  return pad(x) * 100 + pad(x, 1)
}

/** `null` does not select a default. */
export function orNull(x?: string | null): string
export function orNull(x: string | null | undefined, y: number): string
export function orNull(x: string | null = "default", y = 0): string {
  return `${x === null ? "null" : x}${y}`
}

export type Pair = readonly [number, number]
export interface Size {
  readonly width: number
  readonly height: number
}

/** A binding pattern, and one with a default that an overload omits. */
export function sum(p: Pair): number
export function sum(p: Pair, scale: number): number
export function sum([a, b]: Pair, scale = 1): number {
  return (a - b) * scale
}
export function sums(a: number, b: number): number {
  return sum([a, b]) * 100 + sum([a, b], 2)
}
export function area(): number
export function area(size: Size, scale?: number): number
export function area({ width, height }: Size = { width: 2, height: 3 }, scale = 1): number {
  return width * height * scale
}
export function areas(width: number): number {
  return area() * 10000 + area({ width, height: 2 }) * 100 + area({ width, height: 2 }, 3)
}

/** One overload, the implementation's own signature as the checker reads it: the function is also a value. */
export function single(x?: string): number
export function single(x: string = "abc"): number {
  return x.length
}
export function singleValue(x: string): number {
  const f: (x?: string) => number = single
  return f() * 10 + f(x)
}

/** The result is the one the checker infers from the body. */
export function inferred(x: string): string | number
export function inferred(x: number): string | number
export function inferred(x: string | number) {
  return typeof x === "string" ? x : x + 1
}
export function tally(n: number): number
export function tally(n: number, steps: number): number
export function tally(n: number, steps = 0) {
  if (n > 0 && n < 100) return tally(n - 1, steps + 1)
  return steps
}
