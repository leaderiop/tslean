// `shorter.length < longer.length && shorter.every((x, i) => x === longer[i])`
// is a strict-prefix test — qadi's own FieldPath.ts `isStrictPrefix` idiom.
export const isStrictPrefix = (shorter: ReadonlyArray<string>, longer: ReadonlyArray<string>): boolean =>
  shorter.length < longer.length && shorter.every((segment, i) => segment === longer[i])
