// `.has(x)` on a const tracked as `new Set(...)` — qadi's own `covers`
// idiom (SecurityLabel.ts): membership testing via a local Set.
export const containsAll = (
  wider: ReadonlyArray<string>,
  narrower: ReadonlyArray<string>,
): boolean => {
  const have = new Set(wider)
  return narrower.every((c) => have.has(c))
}
