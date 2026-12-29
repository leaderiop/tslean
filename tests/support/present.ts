/** `value`, which has to be there: a test that reads a part of what is missing ends here and says so (T-P6-629). */
export function present<T>(value: T, what = "the value"): NonNullable<T> {
  if (value === undefined || value === null) throw new Error(`${what} is ${String(value)}`)
  return value
}
