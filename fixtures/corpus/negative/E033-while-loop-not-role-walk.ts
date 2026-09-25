// expect-reject: E033
// CCR-EL-083's `iterativeRoleSetWalk` recognizer must refuse ANY `while`
// loop that isn't the EXACT `roleNames` idiom (SUB-R-198) — a
// superficially similar identity-Set DFS whose accumulate step isn't a
// single-field `<result>.add(<current>.<field>)` (here it's a `for-of`
// fan-out, `flattenPermissions`'s own sibling shape this round does NOT
// recognize) still falls through to the plain E033 "statement kind
// WhileStatement" refusal, never silently miscompiled.
export interface Node {
  readonly name: string
  readonly tags: ReadonlyArray<string>
  readonly children: ReadonlyArray<Node>
}

export const allTags = (self: Node): ReadonlySet<string> => {
  const tags: Set<string> = new Set<string>()
  const seen: Set<Node> = new Set<Node>()
  const stack: Array<Node> = [self]
  while (stack.length > 0) {
    const current = stack.pop()
    if (current === undefined) continue
    if (seen.has(current)) continue
    seen.add(current)
    for (const t of current.tags) tags.add(t)
    for (const child of current.children) stack.push(child)
  }
  return tags
}
