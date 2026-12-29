// T-P6-608: `run` loads files where it is the one of `node:test`, and only the type of the receiver says so (`typeAt`, `propertyNamed`).
const STATE: { n: number } = { n: 1 }
export const readState = (k: number): number => STATE.n + k
export function runAll(t: typeof import("node:test")): void { t.run({ files: ["a.ts"] }) }
