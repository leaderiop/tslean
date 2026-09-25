// expect-reject: E033
// CCR-EL-084's `matchForOfCrossModuleAccumulate` recognizer must refuse
// when the for-of body calls a function that ISN'T inlinable
// (`permissionKeyInlineOf`'s own narrow shape — a DIRECT, unwrapped
// template-literal body joining exactly its own param's two fields) —
// here the "helper" is a plain local (same-module, not even cross-module)
// function whose body isn't that shape at all, so the whole iterative walk
// still falls through to the plain E033 "statement kind WhileStatement"
// refusal, never silently miscompiled by inlining the wrong thing.
export interface Tag {
  readonly kind: string
  readonly value: string
}

const tagKey = (t: Tag): string => t.kind + t.value

export interface Node {
  readonly name: string
  readonly tags: ReadonlyArray<Tag>
  readonly children: ReadonlyArray<Node>
}

export const allTagKeys = (self: Node): ReadonlySet<string> => {
  const keys: Set<string> = new Set<string>()
  const seen: Set<Node> = new Set<Node>()
  const stack: Array<Node> = [self]
  while (stack.length > 0) {
    const current = stack.pop()
    if (current === undefined) continue
    if (seen.has(current)) continue
    seen.add(current)
    for (const t of current.tags) keys.add(tagKey(t))
    for (const child of current.children) stack.push(child)
  }
  return keys
}
