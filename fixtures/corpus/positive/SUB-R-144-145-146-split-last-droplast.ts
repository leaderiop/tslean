// qadi's own FieldPath.ts idiom: split a dotted path, read its last segment
// (SUB-R-145), and take everything but the last (SUB-R-146).
export const lastSegment = (spec: string): string => {
  const segments = spec.split(".")
  return segments[segments.length - 1]
}

export const allButLast = (spec: string): ReadonlyArray<string> => spec.split(".").slice(0, -1)
