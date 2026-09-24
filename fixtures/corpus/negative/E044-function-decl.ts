// expect-reject: E044
// CCR-EL-049: plain `export function` declarations are now SUPPORTED; the
// E044 negative row moves to what still refuses — generator functions
// (suspension is v1).
export function* stream(): Generator<number> {
  yield 1
}
