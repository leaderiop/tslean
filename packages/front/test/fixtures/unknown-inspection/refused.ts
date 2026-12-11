// T-P0-45: one use of an `unknown` value per refusal reason; each declaration is refused (TSL-E101 unless noted).

export const stored: unknown = 1

export interface Holder {
  readonly value: unknown
}

export const truthy = (v: unknown): boolean => (v ? true : false)

export const negated = (v: unknown): boolean => !v

export const same = (v: unknown, w: unknown): boolean => v === w

export const shown = (v: unknown): string => `${v}`

export const asString = (v: unknown): string => String(v)

export const wrapped = (v: unknown): readonly unknown[] => [v]

export const cast = (v: unknown): number => v as number

export const caught = (n: number): boolean => {
  try {
    if (n > 0) throw "x"
    return true
  } catch (e) {
    return typeof e === "string"
  }
}

// `in` stays outside the subset (TSL-E201): the carrier answers it (`TsLean.Unknown.hasProperty`), the front end does not
// lower it.
export const hasA = (v: unknown): boolean => typeof v === "object" && v !== null && "a" in v
