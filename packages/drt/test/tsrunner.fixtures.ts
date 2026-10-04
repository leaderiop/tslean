// Fixture modules are written into a per-test temp directory (never into the
// repository) and imported by the real runner under Node type stripping.
export interface FixtureFile {
  readonly name: string
  readonly source: string
}

export const FIXTURES: readonly FixtureFile[] = [
  {
    name: "behaviours.ts",
    source: `
export function add(a: number, b: number): number { return a + b }
export function negZero(): number { return -0 }
export function big(): bigint { return 2n ** 70n }
export function bigIn(x: bigint): bigint { return x + 1n }
export function symbolResult(): symbol { return Symbol("s") }
export function functionResult(): () => number { return () => 1 }
export function getterThrows(): unknown { return { get x(): number { throw new Error("no") } } }
export class Point { x: number; constructor(x: number) { this.x = x } }
export function instance(): Point { return new Point(1) }
export function accessor(): unknown { return { get x(): number { return 1 } } }
export function symbolKeys(): unknown { return { [Symbol("k")]: 1, a: 2 } }
export function hole(): unknown { return [1, , 3] }
export function boom(message: string): never { throw new Error(message) }
export function typeBoom(): never { throw new TypeError("bad type") }
export function throwValue(v: unknown): never { throw v }
export function throwFunction(): never { throw () => 1 }
export function bump(counter: { count: number }): number { counter.count += 1; return counter.count }
export function bumpThenThrow(counter: { count: number }): never { counter.count = 99; throw new Error("after") }
export async function twice(x: number): Promise<number> { return x * 2 }
export async function asyncBoom(message: string): Promise<never> { throw new Error(message) }
export function recurse(n: number): number { return recurse(n + 1) + 1 }
export function hang(): never { for (;;) {} }
export function exit(): never { process.exit(3) }
export const answer = 42
export const notCallable = 7
let calls = 0
export function countCall(): number { calls += 1; return calls }
`,
  },
  { name: "syntax-error.ts", source: "export function f(: number { return 1 }\n" },
  { name: "throws-on-load.ts", source: "throw new Error('top-level')\nexport function f(): number { return 1 }\n" },
  { name: "exits-on-load.ts", source: "process.exit(3)\nexport function f(): number { return 1 }\n" },
  { name: "hangs-on-load.ts", source: "await new Promise<void>(() => {})\nexport function f(): number { return 1 }\n" },
]
