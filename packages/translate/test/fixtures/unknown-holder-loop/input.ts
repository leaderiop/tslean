// T-P0-79: explicit stacks and queues of holder records (`{ readonly value: unknown; … }`) and taking calls
// (`const x = xs.pop()`), emitted and `#guard`ed against Node (`unknown-holder-loop.test.ts`).

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** qadi's iterative depth guard (`fixtures/apps/iterative-json-depth-guard.ts#exceedsJsonDepth`), verbatim. */
export const exceedsJsonDepth = (root: unknown, maxDepth: number): boolean => {
  const stack: Array<{ readonly value: unknown; readonly depth: number }> = [
    { value: root, depth: 0 },
  ];
  while (stack.length > 0) {
    const frame = stack.pop();
    if (frame === undefined) break;
    if (frame.depth > maxDepth) return true;
    if (Array.isArray(frame.value)) {
      for (const item of frame.value) stack.push({ value: item, depth: frame.depth + 1 });
    } else if (isPlainObject(frame.value)) {
      for (const key of Object.keys(frame.value)) {
        stack.push({ value: frame.value[key], depth: frame.depth + 1 });
      }
    }
  }
  return false;
};

/** Breadth first with `shift`: the strings of the arrays, in visiting order, joined. */
export const stringsInOrder = (root: unknown): string => {
  const queue: Array<{ readonly value: unknown }> = [{ value: root }]
  let out = ""
  while (queue.length > 0) {
    const next = queue.shift()
    if (next === undefined) break
    if (typeof next.value === "string") out = out + next.value + ";"
    else if (Array.isArray(next.value)) {
      for (const item of next.value) queue.push({ value: item })
    }
  }
  return out
}

/** `unshift` and `push` of frames, the last one popped and read at a narrowed kind. */
export const lastLength = (a: unknown, b: unknown): number => {
  const frames: Array<{ readonly value: unknown; readonly tag: string }> = []
  frames.push({ value: a, tag: "a" })
  frames.unshift({ value: b, tag: "bb" })
  const last = frames.pop()
  if (last === undefined) return -1
  if (typeof last.value === "string") return last.value.length
  return last.tag.length
}

/** Taking calls on a number list, the results kept. */
export const takeEnds = (xs: readonly number[]): number => {
  const work = [...xs]
  const last = work.pop()
  const first = work.shift()
  return (last ?? 0) * 100 + (first ?? 0) * 10 + work.length
}
