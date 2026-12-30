import { STACK_LIMIT, fractionText, reportedJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TslValue, TsirType, TsirTypeDecl, ValueCodec } from "@ts-lean/tsir"

/* T-P6-610: what a function that a run hands in was called with. It answers by one number that stands for all its arguments, so a wrong
 * argument gets another answer. Both sides take the number of the same values, each argument encoded at its declared type: `TsLean.Oracle.digest`
 * is the same arithmetic, and the tests hold both to the same numbers. The worker loads this file, when a module has such a function. */

/** One step of the digest (FNV-1a over 32 bits). */
const mix = (h: number, n: number): number => Math.imul(h ^ n, 16777619) >>> 0

const textDigest = (h: number, text: string): number => {
  let out = mix(h, text.length)
  for (let i = 0; i < text.length; i += 1) out = mix(out, text.charCodeAt(i))
  return out
}

/** The number of `v` after what gave `h`. It keeps apart what the model does: not the zeros, or a field that is absent and one that
 * holds `undefined`. */
export function digest(h: number, v: TslValue): number {
  switch (v.k) {
    case "int": return textDigest(mix(h, 1), v.digits)
    case "negZero": return textDigest(mix(h, 1), "0")
    case "frac": return textDigest(mix(h, 2), fractionText(Number(v.decimal)))
    case "nan": return mix(h, 3)
    case "posInf": return mix(h, 4)
    case "negInf": return mix(h, 5)
    case "bool": return mix(h, v.value ? 6 : 7)
    case "undef": return mix(h, 8)
    case "null": return mix(h, 9)
    case "date": return v.time === null ? mix(h, 17) : textDigest(mix(h, 18), v.time)
    case "str": return textDigest(mix(h, 10), v.value)
    case "arr": return v.items.reduce(digest, mix(mix(h, 11), v.items.length))
    case "rec": {
      const fields = v.fields.filter(([, value]) => value.k !== "undef")
      return fields.reduce((out, [name, value]) => digest(textDigest(out, name), value), mix(mix(h, 12), fields.length))
    }
    case "map": return v.entries.reduce((out, [key, value]) => digest(digest(out, key), value), mix(mix(h, 13), v.entries.length))
    case "set": return v.values.reduce(digest, mix(mix(h, 14), v.values.length))
    case "variant": return digest(textDigest(mix(h, 15), v.tag), v.value)
    case "ref":
    case "shared":
    case "unwritten": return mix(h, 16) // No codec makes one.
  }
}

/** How many answers a request holds for a function that is handed in; `TsLean.Oracle.callback` has as many. After them it holds a text, the salt: the
 * number starts from it. Without it two arguments whose numbers have the same rest would share their answer in every case. */
export const ANSWERS = 3

/** What one call of a function got: the number of its answer, the arguments as a report shows them, and those that are not of their type. */
export interface HandedCall {
  readonly answer: number
  readonly shown: string
  readonly misfits: readonly string[]
}

/** The declarations that the types of the arguments mention, for a worker, which has no program. */
export function declsOf(types: readonly TsirType[], codec: ValueCodec): TsirTypeDecl[] {
  const found = new Map<string, TsirTypeDecl>()
  const read = (part: unknown): void => {
    for (const [, id] of JSON.stringify(part).matchAll(/"(t:(?:[^"\\]|\\.)*)"/g)) {
      const name = JSON.parse(`"${id}"`) as string
      const decl = found.has(name) ? undefined : codec.types.decl(name)
      if (decl === undefined) continue
      found.set(name, decl)
      read(decl)
    }
  }
  read(types)
  return [...found.values()]
}

/** Reads the calls of functions whose arguments have types of `decls`. `takes`: the types of the arguments, `null` for one that has no codec; the
 * last is that of a rest list when `rest`. */
export function handedOver(decls: readonly TsirTypeDecl[]): (takes: readonly (TsirType | null)[], rest: boolean, salt: string, given: readonly unknown[]) => HandedCall {
  const codec = valueCodec(typeTable(decls))
  return (takes, rest, salt, given) => {
    const misfits: string[] = []
    const values = takes.flatMap((type, i): TslValue[] => {
      if (type === null) return []
      const encoded = codec.encodeAt(rest && i === takes.length - 1 ? given.slice(i) : given[i], type, [])
      if (encoded.ok) return [encoded.value]
      if (encoded.reason.endsWith(STACK_LIMIT)) throw new RangeError(STACK_LIMIT)
      misfits.push(`argument ${i + 1}${encoded.path.replace(/^\$/, "")}: ${encoded.reason}`)
      return []
    })
    return { answer: values.reduce(digest, digest(2166136261, { k: "str", value: salt })) % ANSWERS, shown: values.map((v) => JSON.stringify(reportedJson(v))).join(", "), misfits }
  }
}
