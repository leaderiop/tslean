/* The form in which the declarations of a proof library come to us (`lean/TsLeanCarry.lean`), for the tests: written by hand, and cut into its
 * entries. T-P6-474. */

export const FORM = "tsl-carry 1\n"
const utf8 = (text: string): readonly number[] => [...new TextEncoder().encode(text)]

/** A number, seven bits in each byte. */
export function num(n: number | bigint): readonly number[] {
  const out: number[] = []
  let left = BigInt(n)
  for (; left >= 128n; left >>= 7n) out.push(Number(left & 127n) + 128)
  return [...out, Number(left)]
}
export const list = (items: readonly (readonly number[])[]): readonly number[] => [...num(items.length), ...items.flat()]
export const text = (value: string): readonly number[] => [...num(utf8(value).length), ...utf8(value)]

/** Writes the form. What `name`, `level` and `term` give back is the number of what they wrote. */
export class Plain {
  readonly #parts: Uint8Array[] = [new TextEncoder().encode(FORM)]
  names = 1
  levels = 1
  terms = 0
  modules = 0

  /** As it is. */
  raw(bytes: readonly number[] | Uint8Array): this {
    this.#parts.push(Uint8Array.from(bytes))
    return this
  }
  name(path: string, under = 0): number {
    let at = under
    for (const part of path.split(".")) {
      this.raw([1, ...num(at), ...text(part)])
      at = this.names++
    }
    return at
  }
  level(...bytes: readonly (readonly number[] | number)[]): number {
    this.raw(bytes.flat() as readonly number[])
    return this.levels++
  }
  term(...bytes: readonly (readonly number[] | number)[]): number {
    this.raw(bytes.flat() as readonly number[])
    return this.terms++
  }
  constant(path: string): number {
    return this.term(12, num(this.name(path)), list([]))
  }
  module(path: string, imports: readonly string[] = []): this {
    const [own, ...others] = [path, ...imports].map((each) => num(this.name(each)))
    this.modules += 1
    return this.raw([40, ...own!, ...list(others)])
  }
  /** A theorem without parameters of a universe. */
  theorem(path: string, type: number, value: number): this {
    const own = num(this.name(path))
    return this.raw([32, ...own, ...list([]), ...num(type), ...list([own]), ...num(value)])
  }
  /** All of it, with the end. */
  end(): Uint8Array {
    return this.raw([50, ...[this.modules, this.names, this.levels, this.terms].flatMap(num)]).bytes()
  }
  bytes(): Uint8Array {
    const all = new Uint8Array(this.#parts.reduce((sum, each) => sum + each.length, 0))
    let at = 0
    for (const each of this.#parts) {
      all.set(each, at)
      at += each.length
    }
    return all
  }
}

export interface Entry {
  readonly kind: number
  readonly bytes: Uint8Array
  /** The first number in it, which for most kinds is a name. */
  readonly of: number
}

/** The entries of `data`, in their order, and the text of each name. */
export function entriesOf(data: Uint8Array): { readonly entries: readonly Entry[]; readonly names: readonly string[] } {
  let at = FORM.length
  const entries: Entry[] = []
  const names = [""]
  const byte = (): number => data[at++]!
  const number = (): number => {
    let [n, factor] = [0, 1]
    for (;;) {
      const b = byte()
      n += (b % 128) * factor
      factor *= 128
      if (b < 128) return n
    }
  }
  const some = (count: number, read: () => unknown = number): void => {
    for (let i = 0; i < count; i++) read()
  }
  const many = (read: () => unknown = number): void => some(number(), read)
  const written = (): string => {
    const size = number()
    at += size
    return new TextDecoder().decode(data.subarray(at - size, at))
  }
  const rest = new Map<number, () => unknown>([
    [1, written], [2, number], [3, () => {}], [4, number], [5, number], [6, () => {}],
    [10, () => {}], [11, () => {}], [12, many], [13, number], [22, () => some(3)], [23, () => some(3)], [24, () => some(2)], [25, () => {}], [26, () => (at += 0)],
    [27, () => many(() => {
      number()
      ;[written, byte, number, number, () => (byte(), number()), () => {}][byte()]!()
    })],
    [30, () => (many(), number(), byte())],
    [31, () => (many(), number(), byte(), byte() === 2 && number(), many(), number())],
    [32, () => (many(), number(), many(), number())],
    [33, () => (many(), number(), byte(), many(), number())],
    [35, () => (many(), some(3), many(), many(), number(), some(3, byte))],
    [36, () => (many(), some(5), byte())],
    [37, () => (many(), number(), many(), some(4), many(() => some(3)), some(2, byte))],
    [40, many], [45, () => (some(2), many(() => (some(2), byte())), number(), many())], [46, () => {}], [47, () => some(12)], [48, number], [50, () => some(3)],
  ])
  while (at < data.length) {
    const from = at
    const kind = byte()
    const own = at
    const of = number()
    if (kind === 26) at += of
    else if (kind >= 14 && kind <= 21) some(2)
    else {
      const read = rest.get(kind)
      if (read === undefined) throw new Error(`an unknown kind ${kind} at ${from}`)
      const said = read()
      if (kind === 1) names.push(`${names[of]!}${of === 0 ? "" : "."}${said as string}`)
      if (kind === 2) names.push(`${names[of]!}.${data.subarray(own, at).length}`)
    }
    entries.push({ kind, of, bytes: data.subarray(from, at) })
  }
  return { entries, names }
}

/** The data of `entries`, which have to be numbered as before. */
export const dataOf = (entries: readonly (Entry | Uint8Array | readonly number[])[]): Uint8Array => {
  const plain = new Plain()
  for (const each of entries) plain.raw("kind" in each ? each.bytes : each)
  return plain.bytes()
}
