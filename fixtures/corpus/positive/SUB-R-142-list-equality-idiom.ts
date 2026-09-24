// `a.length === b.length && a.every((x, i) => x === b[i])` is list
// equality — qadi's own FieldPath.ts `samePath` idiom.
export const samePath = (a: ReadonlyArray<string>, b: ReadonlyArray<string>): boolean =>
  a.length === b.length && a.every((segment, i) => segment === b[i])
