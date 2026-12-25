// T-P0-79, for the contained-panic sweep (`lower-panic.test.ts`): one explicit stack of holder records (one instantiation
// of each list update, so a declaration a panic refuses changes no other declaration's externals) and holders that stay
// refused.

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const exceedsDepth = (root: unknown, maxDepth: number): boolean => {
  const stack: Array<{ readonly value: unknown; readonly depth: number }> = [{ value: root, depth: 0 }]
  while (stack.length > 0) {
    const frame = stack.pop()
    if (frame === undefined) break
    if (frame.depth > maxDepth) return true
    if (Array.isArray(frame.value)) {
      for (const item of frame.value) stack.push({ value: item, depth: frame.depth + 1 })
    } else if (isPlainObject(frame.value)) {
      for (const key of Object.keys(frame.value)) stack.push({ value: frame.value[key], depth: frame.depth + 1 })
      for (const v of Object.values(frame.value)) if (v === null) return true
    }
  }
  return false
}

export const holderParam = (f: { readonly value: unknown }): boolean => f.value === null

export const holderIterated = (v: unknown): number => {
  const frames: Array<{ readonly value: unknown }> = [{ value: v }]
  let n = 0
  for (const f of frames) if (f.value === null) n = n + 1
  return n
}

export const holderTruthy = (v: unknown): number => {
  const f: { readonly value: unknown } = { value: v }
  return f.value ? 1 : 0
}

// T-P6-173: an element of `unknown[]` and a tuple member of type `unknown` narrowed by `Array.isArray` where they are read, and a
// member declared `object`, which stays refused.
export const elementLength = (xs: readonly unknown[]): number => (Array.isArray(xs[0]) ? xs[0].length : -1)

export const memberHasNull = (t: readonly [unknown, string]): boolean => Array.isArray(t[0]) && t[0].some((x) => x === null)

export const objectMember = (t: readonly [object, unknown]): number => (Array.isArray(t[0]) ? t[0].length : -1)

// T-P6-202: a `const` bound to an element of `unknown[]` after a nil test, narrowed by `Array.isArray` where it is read.
export const namedElementLength = (xs: readonly unknown[]): number => {
  if (xs[0] === null || xs[0] === undefined) return -2
  const x = xs[0]
  return Array.isArray(x) ? x.length : -1
}
