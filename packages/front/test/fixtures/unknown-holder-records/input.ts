// T-P0-79: a holder record (an anonymous record with a required field typed exactly `unknown`) kept in locals between
// two inspections of its `unknown` field. Every declaration here is extracted.

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** The explicit-stack depth guard (qadi `DecodeDepthGuard.ts`): frames built, pushed, popped and read field by field. */
export const exceedsDepth = (root: unknown, maxDepth: number): boolean => {
  const stack: Array<{ readonly value: unknown; readonly depth: number }> = [{ value: root, depth: 0 }]
  while (stack.length > 0) {
    const frame = stack.pop()
    if (frame === undefined) break
    if (frame.depth > maxDepth) return true
    if (Array.isArray(frame.value)) {
      for (const item of frame.value) stack.push({ value: item, depth: frame.depth + 1 })
    } else if (isPlainObject(frame.value)) {
      for (const key of Object.keys(frame.value)) {
        stack.push({ value: frame.value[key], depth: frame.depth + 1 })
      }
    }
  }
  return false
}

/** A breadth-first walk with `shift`, counting the strings; the frame's field is inspected by `typeof` and narrowed. */
export const countStrings = (root: unknown): number => {
  const queue: Array<{ readonly value: unknown }> = [{ value: root }]
  let count = 0
  while (queue.length > 0) {
    const next = queue.shift()
    if (next === undefined) break
    if (typeof next.value === "string") count = count + 1
    else if (Array.isArray(next.value)) {
      for (const item of next.value) queue.push({ value: item })
    }
  }
  return count
}

/** A frame read back into a returned `unknown` value, and its field read at a narrowed kind. */
export const lastLength = (a: unknown, b: unknown): number => {
  const frames: Array<{ readonly value: unknown; readonly tag: string }> = []
  frames.push({ value: a, tag: "a" })
  frames.unshift({ value: b, tag: "b" })
  const last = frames.pop()
  if (last === undefined) return -1
  if (typeof last.value === "string") return last.value.length
  return last.tag.length
}

/** A number list taken from by `pop` and `shift` with the result kept: no `unknown` at all. */
export const takeEnds = (xs: readonly number[]): number => {
  const work = [...xs]
  const last = work.pop()
  const first = work.shift()
  return (last ?? 0) * 100 + (first ?? 0) * 10 + work.length
}

/** An element read of a list of frames, tested against `undefined`, its field inspected. */
export const firstIsNull = (v: unknown): boolean => {
  const frames: Array<{ readonly value: unknown }> = [{ value: v }]
  const first = frames[0]
  return first !== undefined && first.value === null
}

/** A discarded `shift()` statement on a list of frames, and a `for…of` over `Object.values` of a frame's field. */
export const valuesAfterDrop = (a: unknown, b: unknown): number => {
  const frames: Array<{ readonly value: unknown }> = [{ value: a }, { value: b }]
  frames.shift()
  const kept = frames.pop()
  if (kept === undefined || !isPlainObject(kept.value)) return -1
  let strings = 0
  for (const x of Object.values(kept.value)) if (typeof x === "string") strings = strings + 1
  return strings
}
