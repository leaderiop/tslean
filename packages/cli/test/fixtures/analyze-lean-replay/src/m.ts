// T-RUN-03: the replay asks the Lean oracle too. `wrong` has an ensures that is false at x = 3 (the real
// TypeScript returns 0); `right` is correct. The scripted fake oracle (`../fake-oracle.mjs`) answers `wrong` with
// a value the TypeScript never returns, so the two sides disagree at the replayed input.

//@ ensures __result === x + 1
export function wrong(x: number): number { return x === 3 ? 0 : x + 1 }

//@ ensures __result === true
export function right(x: number): boolean { return true }
