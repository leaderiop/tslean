/** T-P6-129: the same binding in the run of a module constant, over an element that is there and one that is not. */

function claims(x: string | undefined): x is string {
  return x === undefined || x.length >= 0
}
function first(xs: readonly string[]): string {
  if (!claims(xs[0])) return "absent"
  const y: string | undefined = xs[0]
  return y === undefined ? "none" : y
}
// The local is never read: only the binding itself can fail.
function unread(xs: readonly string[]): number {
  if (!claims(xs[0])) return 100
  const y: string | undefined = xs[0]
  return 1
}
function unreadNull(xs: readonly string[]): number {
  if (!claims(xs[0])) return 100
  const y: string | null = xs[0]
  return 1
}
function unreadBoth(xs: readonly string[]): number {
  if (!claims(xs[0])) return 100
  const y: string | null | undefined = xs[0]
  return 1
}
// Without a nil in the annotation the local keeps the read's option, and nothing fails.
function unreadKept(xs: readonly string[]): number {
  if (!claims(xs[0])) return 100
  const y: string = xs[0]
  return 1
}

export const PRESENT: string = first(["ab"])
export const ABSENT: string = first([])
export const UNREAD: number = unread([])
export const UNREAD_NULL: number = unreadNull([])
export const UNREAD_BOTH: number = unreadBoth([])
export const UNREAD_KEPT: number = unreadKept([])
