// Fixture modules are written into a per-test temp directory (never into the
// repository) and imported by the real runner under Node type stripping.
export interface FixtureFile {
  readonly name: string
  readonly source: string
}

export const FIXTURES: readonly FixtureFile[] = [
  {
    name: "math.ts",
    source: `
export function add(a: number, b: number): number { return a + b }
export function negZero(): number { return -0 }
export function isNegativeZero(x: number): boolean { return Object.is(x, -0) }
export function nanSplit(x: number): { readonly head: number; readonly rest: number } {
  return { head: x, rest: x }
}
export async function twice(x: number): Promise<number> { return x * 2 }
`,
  },
  {
    name: "thrower.ts",
    source: `
export function boom(message: string): never { throw new Error(message) }
export function throwValue(v: unknown): never { throw v }
export async function asyncBoom(message: string): Promise<never> { throw new Error(message) }
`,
  },
  {
    name: "owned.ts",
    source: `
export interface Counter { readonly count: number }
export function bump(counter: Counter): number {
  const bumped = { count: counter.count + 1 }
  counter.count = bumped.count
  return bumped.count
}
export function rename(user: { readonly name: string }): string {
  const mutated = user as { name: string }
  mutated.name = "renamed"
  return mutated.name
}
`,
  },
  {
    name: "hang.ts",
    source: `export function hang(): never { for (;;) {} }`,
  },
  {
    name: "stateful.ts",
    source: `
let calls = 0
export function countCall(): number { calls += 1; return calls }
`,
  },
]
