/** The borrowed-mutation rule, safe variant: the read-only parameter is copied, not written. */

const appended = (xs: readonly number[]): readonly number[] => [...xs, 4]

export const afterAppend = (): number => {
  const a = [1, 2, 3]
  return appended(a).length + a.length
}
