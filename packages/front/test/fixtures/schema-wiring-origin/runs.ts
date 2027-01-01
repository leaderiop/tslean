// T-P6-288: schemas whose making runs code of the program while the module loads. Only a function that gives one quiet expression is read.
import { Struct as Fields } from "effect"
import * as S from "effect/Schema"

const log: number[] = []
let count = 0
function pick(n: number) {
  if (n > 2) throw new Error("big")
  return S.String
}
function bad(): string {
  throw new Error("bad")
}
class Holder {
  get schema() { log.push(1); return S.String }
  static get shared() { log.push(1); return S.String }
}
const holder = { get schema() { log.push(1); return S.String } }
const again = (n: number): S.String => again(n)
const label = (tag: string) => S.String.check(S.isPattern(/^[a-z]+$/)).pipe(S.brand(tag))
const late = () => S.Struct({ a: after })

/** Refused: what the initializer does is not known. */
export const throwing = pick(3)
export const comma = (log.push(4), S.String)
export const called = ((): typeof S.String => { count += 10; return S.String })()
export const inAnnotation = S.String.annotate({ title: bad() })
export const inField = S.Struct({ a: pick(3) })
export const inPipe = S.String.pipe((s) => { log.push(5); return s })
export const inPipeByName = S.String.pipe(() => pick(3))
export const inMap = S.Struct({ a: S.String }).mapFields((fields) => { log.push(6); return fields })
export const ofGetter = Holder.shared
export const ofOwnGetter = holder.schema
export const ofSpread = S.Struct({ ...{ get a() { log.push(7); return S.String } } })
export const ofNew = S.Struct({ a: new Holder().schema })
export const assigned = S.Literal((count = 3))
export const counted = S.Literal(count++)
export const inText = S.Literal(`${bad()}`)
export const decodedNow = S.String.annotate({ title: S.decodeUnknownSync(S.String)(3) })
export const madeNow = S.String.annotate({ title: S.NonEmptyString.make("") })
export const endless = again(1)

/** Schema wiring: a function of the program that gives one expression, and functions that Effect keeps for the decoding. */
export const labelled = label("x")
export const labelledField = S.Struct({ a: label("x") })
export const filtered = S.String.check(S.makeFilter((s: string) => { log.push(8); return s.length > 2 }))
export const suspended = S.suspend(() => { log.push(9); return S.String })
export const mapped = S.Struct({ a: S.String }).mapFields((fields) => ({ ...fields, b: S.Number }))
export const mappedByEffect = S.Struct({ a: S.String }).mapFields(Fields.pick(["a"]))
export const decides = S.Union([S.String, S.Null])
export const negative = S.Literal(-1)
export const plain = (): number => 7

export const early = late()
export const after = S.String
export const base = S.String
const withBase = () => S.Struct({ a: base })
export const inOrder = withBase()
