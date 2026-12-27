import { fromInput } from "effect/unstable/http/Headers"
import { asked, count, defaults, parse, parseAny } from "tsl-parser"

/* What a package answers, and `"toString" in v` (T-P6-421). The test puts `pkg-src` where `tsl-parser` resolves. */
const strIn = (v: unknown): boolean => typeof v === "object" && v !== null && "toString" in v

// What the package answers gets to the `in`.
export const ofText = (text: string): boolean => strIn(parse(text))
export const ofAny = (text: string): boolean => strIn(parseAny(text))
export const inConst = (text: string): boolean => {
  const v: unknown = parse(text)
  return typeof v === "object" && v !== null && "toString" in v
}

// It gets to a read by key.
export const byKey = (text: string): string => parse(text)["a"] ?? ""

// It gets to neither.
export const owned = (text: string): boolean => {
  const v: unknown = parse(text)
  return typeof v === "object" && v !== null && Object.hasOwn(v, "a")
}
export const kind = (text: string): string => typeof parseAny(text)
export const ofCount = (text: string): boolean => strIn(count(text))
export const ofParsed = (text: string): boolean => strIn(JSON.parse(text))

// Refused for a reason of its own.
export const ofDefaults = (): boolean => strIn(defaults)
export const ofCallback = (text: string): boolean => text === "" || asked((v) => strIn(v))
export const ofHeaders = (name: string): boolean => {
  const v: unknown = fromInput([[name, "1"]])
  return typeof v === "object" && v !== null && "valueOf" in v
}
