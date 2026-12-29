import { createHash } from "node:crypto"
import { deeper, listed, textOf, walked, type Walk } from "./graph.ts"
import { fromJson, isCanonical, jsonText, resolveShared, toJson, type TslValue } from "./value.ts"

/** How a value stands in a report and on the terminal (T-P6-448): the one writer of `analyze` and `drt`. A small value is written as it is.
 * A large one has each part that occurs twice written once (`{shared}`, EL-COMP-009 §5), so it stays a value that both sides decode and
 * that can be run again. What is still too long is cut, and says so. Nothing is ever run on a cut value. */

/** The characters that one value may have, when nobody asks for more. */
export const REPORTED_CHARS = 20_000

/** A value up to these parts and levels is written as it is: names for its parts would not make it easier to read. */
const PLAIN_PARTS = 200
const PLAIN_LEVELS = 16

/** A value that is too long also when each part is written once: how it begins, how long it is, and the hash of the whole, by which two
 * values that begin alike differ. No decoder takes this for a value ({@link fromJson} says so). */
export interface CutValue {
  readonly cut: { readonly begins: string; readonly written: number; readonly of: number; readonly sha256: string }
}
export type Reported = { readonly whole: TslValue } | CutValue

/** `given` as it is reported, with a text of at most `chars` characters. Its JSON is some six times as long at the most. */
export function reportedValue(given: TslValue, chars: number = REPORTED_CHARS): Reported {
  // Unfolded first (its equal parts stay one object), so the form and the hash are the same however a value came.
  const value = resolveShared(given)
  const whole = isSmall(value) ? value : withEqualPartsOnce(value)
  const text = valueText(whole)
  return text.length <= chars ? { whole } : cutTo(text, chars, JSON.stringify(toJson(whole)))
}

/** {@link reportedValue} as JSON: a canonical tsl-value, or a {@link CutValue}. */
export function reportedJson(value: TslValue, chars: number = REPORTED_CHARS): unknown {
  const reported = reportedValue(value, chars)
  return "whole" in reported ? toJson(reported.whole) : reported
}

/** Data that is no tsl-value (the script of a service) as it is reported: whole, or its text cut. */
export function reportedData(data: unknown, chars: number = REPORTED_CHARS): unknown {
  const text = jsonText(data)
  return text.length <= chars ? data : cutTo(text, chars)
}

/** A request line of the oracle with its arguments as they are reported. The oracle answers it as it answers `line`, unless one is cut. */
export function reportedRequest(line: string, chars: number = REPORTED_CHARS): string {
  if (line.length <= chars) return line
  const { args, ...rest } = JSON.parse(line) as { readonly args: readonly unknown[] }
  return jsonText({ ...rest, args: args.map((arg) => (isCanonical(arg) ? reportedJson(fromJson(arg), chars) : reportedData(arg, chars))) })
}

/** A text of the program or of a tool in a report. */
export function reportedText(text: string, chars: number = REPORTED_CHARS): string {
  return text.length <= chars ? text : cutText(cutTo(text, chars))
}

/** How a cut value or text reads. */
export const cutText = ({ cut }: CutValue): string => `${cut.begins}… (cut: ${cut.written} of ${cut.of} characters, sha256 ${cut.sha256.slice(0, 16)})`

/** The first `chars` characters of `text`, one less where that would divide a pair of surrogates; `whole` is what the hash is of. */
export function cutTo(text: string, chars: number, whole: string = text): CutValue {
  const last = text.charCodeAt(chars - 1)
  const begins = text.slice(0, last >= 0xd800 && last <= 0xdbff ? chars - 1 : chars)
  return { cut: { begins, written: begins.length, of: text.length, sha256: createHash("sha256").update(whole, "utf8").digest("hex") } }
}

/** A tsl-value as a reader types it in JavaScript. The shared parts of a large one come behind it, those that hold others first. */
export function valueText(v: TslValue): string {
  return textOf(v, spelled)
}

type Piece = string | TslValue
function spelled(v: TslValue): readonly Piece[] {
  const list = (open: string, parts: Iterable<readonly Piece[]>, close: string): Piece[] => [...listed(open, parts, close, ", ")]
  switch (v.k) {
    case "int": return [v.digits]
    case "negZero": return ["-0"]
    case "frac": return [v.decimal]
    case "nan": return ["NaN"]
    case "posInf": return ["Infinity"]
    case "negInf": return ["-Infinity"]
    case "bool": return [String(v.value)]
    case "undef": return ["undefined"]
    case "null": return ["null"]
    case "date": return [`new Date(${v.time ?? "NaN"})`]
    case "unwritten": return ["…"]
    // JSON.stringify writes a lone surrogate as a well-formed `\udXXX` escape.
    case "str": return [JSON.stringify(v.value)]
    case "arr": return list("[", v.items.map((x) => [x]), "]")
    case "rec": return list("{", v.fields.map(([k, x]) => [`${k}: `, x]), "}")
    case "map": return list("Map {", v.entries.map(([k, x]) => [k, " => ", x]), "}")
    case "set": return list("Set {", v.values.map((x) => [x]), "}")
    case "variant": return [`${v.tag} `, v.value]
    case "ref": return [`part${v.slot}`]
    case "shared": return [v.root, ...list(" where ", v.slots.map((slot, i) => [`part${i} = `, slot]).reverse(), "")]
  }
}

/** The parts of a value, in order. */
function partsOf(v: TslValue): readonly TslValue[] {
  switch (v.k) {
    case "arr": return v.items
    case "rec": return v.fields.map(([, x]) => x)
    case "map": return v.entries.flat()
    case "set": return v.values
    case "variant": return [v.value]
    case "shared": return [...v.slots, v.root]
    default: return []
  }
}
/** `v` with other parts, in the order of {@link partsOf}. */
function withParts(v: TslValue, parts: readonly TslValue[]): TslValue {
  switch (v.k) {
    case "arr": return { k: "arr", items: parts }
    case "rec": return { k: "rec", fields: v.fields.map(([name], i) => [name, parts[i]!] as const) }
    case "map": return { k: "map", entries: v.entries.map((_, i) => [parts[2 * i]!, parts[2 * i + 1]!] as const) }
    case "set": return { k: "set", values: parts }
    case "variant": return { k: "variant", tag: v.tag, value: parts[0]! }
    default: return v
  }
}

/** Whether `value` is written as it is. It looks at {@link PLAIN_PARTS} parts at the most. */
function isSmall(value: TslValue): boolean {
  let left = PLAIN_PARTS
  const small = (v: TslValue, levels: number): boolean => --left >= 0 && levels >= 0 && partsOf(v).every((part) => small(part, levels - 1))
  return small(value, PLAIN_LEVELS)
}

/** A part under this many characters is written again: its name is hardly shorter, and says less. */
const NAMED_CHARS = 20

/** `value` in the form `{shared}`: a part that occurs again is a slot, and so is one with {@link PLAIN_LEVELS} levels below it, so that no
 * list of the text is deep. The time is linear in the parts: a part is known by its kind and by the numbers of its own parts. */
function withEqualPartsOnce(value: TslValue): TslValue {
  interface Known { readonly value: TslValue; readonly parts: readonly number[]; uses: number }
  const known: Known[] = []
  const numbers = new Map<string, number>()
  const seen = new Map<TslValue, number>()
  const number = function* (v: TslValue): Walk<number> {
    let at = seen.get(v)
    if (at !== undefined) return at
    const parts: number[] = []
    for (const part of partsOf(v)) parts.push(yield* deeper(number(part)))
    const shape = JSON.stringify(toJson(withParts(v, parts.map((slot) => ({ k: "ref", slot })))))
    at = numbers.get(shape)
    if (at === undefined) {
      at = known.push({ value: v, parts, uses: 0 }) - 1
      numbers.set(shape, at)
      for (const part of parts) known[part]!.uses += 1
    }
    seen.set(v, at)
    return at
  }
  const last = walked(number(value))

  const slots: TslValue[] = []
  const written: { readonly value: TslValue; readonly chars: number; readonly levels: number }[] = []
  for (const { value: v, parts, uses } of known) {
    const inner = parts.map((part) => written[part]!)
    const whole = withParts(v, inner.map((part) => part.value))
    const chars = inner.reduce((n, part) => n + part.chars, 0) + JSON.stringify(toJson(withParts(v, inner.map(() => ({ k: "ref", slot: 0 }))))).length
    const levels = inner.reduce((n, part) => Math.max(n, part.levels + 1), 0)
    const named = (uses > 1 && chars > NAMED_CHARS) || levels >= PLAIN_LEVELS
    written.push(named ? { value: { k: "ref", slot: slots.push(whole) - 1 }, chars: NAMED_CHARS, levels: 0 } : { value: whole, chars, levels })
  }
  const root = written[last]!.value
  return slots.length === 0 ? root : { k: "shared", slots, root }
}
