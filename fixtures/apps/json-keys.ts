// T-P5-06 (the JSON adapter, `TsLean.Json`): `JSON.stringify` of values built from numbers, strings, booleans, `null`,
// arrays and tuples, the shapes business code uses for cache keys, grouping keys and payload fragments. The DRT gate runs
// every export in Node against the Lean corpus: string escaping (control characters, quotes, lone surrogates), number
// formatting (NaN and the infinities as `null`, either zero as `0`) and element order.

/** A grouping key over a subject and an optional resource (the `signature-history` shape). */
export const groupingKey = (subjectId: string, resourceId: string | undefined): string => JSON.stringify([subjectId, resourceId ?? null])

/** A quoted, escaped label for a log line. */
export const quotedLabel = (label: string): string => JSON.stringify(label)

/** A JSON fragment for an amount: NaN and the infinities serialize as `null`. */
export const amountField = (amount: number): string => `"amount":${JSON.stringify(amount)}`

/** A settings line: a flag and a retry count. */
export const settingsLine = (enabled: boolean, retries: number): string => {
  const settings: [boolean, number] = [enabled, retries]
  return JSON.stringify(settings)
}

/** Scores and their total, as a JSON array. */
export const scoresLine = (a: number, b: number): string => JSON.stringify([a, b, a + b])

/** An optional note: an absent one is a `null` element. */
export const noteLine = (note: string | undefined): string => JSON.stringify([note])

/** A nested pair of name lists. */
export const namePairs = (first: string, second: string): string => JSON.stringify([[first, second], [second]])

/** A count or `null`: `null` itself serializes as `null`. */
export const countOrNull = (count: number | undefined): string => JSON.stringify(count ?? null)

/** A label with a tab and a line break: control characters are escaped. */
export const tabbedLabel = (label: string): string => JSON.stringify(`${label}\t${label}\n`)
