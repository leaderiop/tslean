// T-P6-288: constants that hold a schema of Effect, each beside one whose making runs code of the program. A lost answer of the checker never turns the second into the first.
import * as Fn from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

const fail = (): never => {
  throw new Error("made while the module loads")
}

const fields = { a: S.String, b: S.Number }
const members = [S.String, S.Number] as const
export const byName = S.Struct(fields)
export const byKey = S.Struct({ a: fields["a"] })
export const byMember = S.Struct({ a: fields.a })
export const spread = S.Struct({ ...fields, c: S.String })
export const list = S.Union([...members])

const gets = {
  get a(): typeof S.String {
    return fail()
  },
}
class Bag extends Array<typeof S.String> {
  override *[Symbol.iterator](): ArrayIterator<typeof S.String> {
    fail()
  }
}
export const getterByKey = S.Struct({ a: gets["a"] })
export const getterByMember = S.Struct({ a: gets.a })
export const getterSpread = S.Struct({ ...gets })
export const iterated = S.Union([...new Bag()])

const optional = (schema: typeof S.String) => S.NullOr(schema)
function tagged() {
  return S.Struct({ tag: S.String })
}
export const called = optional(S.String)
export const calledFunction = tagged()
const noisy = (schema: typeof S.String) => S.NullOr((fail(), schema))
export const calledNoisy = noisy(S.String)
const readsBelow = () => S.Struct({ a: below })
export const early = readsBelow()
const below = S.String

const odd = S.String.check(S.makeFilter((s: string) => s !== fail()))
export const checked = S.String.check(S.makeFilter((s: string) => s.length > 0)).pipe(S.brand("Checked"))
export const decoded = S.Literal(S.decodeUnknownSync(odd)("a"))
export const mapped = S.Struct(fields).mapFields(Struct.omit(["a"]))
export const mappedNoisy = S.Struct(fields).mapFields((f) => ({ ...f, a: optional(fail()) }))
export const piped = Fn.pipe(S.String, S.NullOr)
export const pipedNoisy = Fn.pipe(S.String, noisy)
export const tuple = S.Tuple([S.String, S.Number]).mapElements((e) => [...e, S.String])
