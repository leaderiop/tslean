/** The TypeScript source of the post-state fixture program (T-RUN-06, ADR-EL-012, ADR-EL-014): functions that write
 * into a parameter they own, so the Lean translation is a backward-mode function (`JsResult (E × P) (R × P)`) and the
 * oracle answers `okPost` / `throwPost`.
 *
 * `packages/cli/test/drt-post-state.test.ts` runs these under Node and compares them, over generated cases, with the
 * generated oracle. The front end does not admit a function that writes its parameter yet (T-P3-10, T-P0-48), so the
 * TSIR of this module is built by hand in `module.ts`, with the effect and ownership facts the front end will produce;
 * the two files describe the same functions, in the same order. */

export interface Counter {
  n: number
}
export interface Inner {
  v: number
}
export interface Outer {
  inner: Inner
}

/** The post-state on the return path: the new value is the result and the mutated parameter. */
export function bump(c: Counter): number {
  c.n = c.n + 1
  return c.n
}

/** Both paths: the mutation happens before the check, so the throw carries the mutated parameter too. */
export function bumpGuarded(c: Counter, limit: number): number {
  c.n = c.n + 1
  if (c.n > limit) throw "limit"
  return c.n
}

/** Two mutated parameters: the post-state is a pair, in parameter order. */
export function drain(src: Counter, dst: Counter): number {
  dst.n = dst.n + src.n
  src.n = 0
  return dst.n
}

/** A write below a field chain: the post-state is the whole mutated record. */
export function setLevel(o: Outer, v: number): void {
  o.inner.v = v
}

/** Reads only: a forward declaration, which answers `ok` with no post-state. */
export function peek(c: Counter): number {
  return c.n
}

/** A forward caller: the callee's update reaches the caller's own variable. */
export function useBump(): number {
  const c: Counter = { n: 41 }
  const r = bump(c)
  return c.n + r
}
