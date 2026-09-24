// An arrow-callback parameter named after a Lean keyword must be escaped at
// its BINDING site, not just at reads — the same bug class as a `let`
// binding named `have` (fixed alongside SecurityLabel.ts, INV-PILOT-004):
// the emitter's "var" read case already escaped via leanId(); the find/map/
// filter/every binding sites did not, producing an unparseable `fun by => …`.
export const anyIsX = (xs: ReadonlyArray<string>): boolean => xs.every((by) => by === "x")
