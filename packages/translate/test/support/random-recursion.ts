/** Random recursive functions that hold themselves in a variable (T-P6-358): given, replaced, chosen and only asked for, in branches, loops, a
 * `try` and lambdas. Each one ends for every argument, and is written so that TypeScript accepts it. */

export const RANDOM_PRELUDE = `type F = (n: number) => number
interface Box { step: F; k: number }
const inc: F = (x) => x + 1
const boom = (n: number): number => {
  if (n > 2) throw new Error("large")
  return n
}
const app = (f: F, n: number): number => f(n)
const twice = (f: F, n: number): number => f(f(n) > 3 ? 1 : 0)
`

/** Numbers below \`n\`, the same for the same seed (mulberry32). */
function random(seed: number): (n: number) => number {
  let a = seed
  return (n) => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % n
  }
}

interface Scope {
  /** The variables that hold a function, those that hold a record of one, and what encloses the place. */
  readonly holders: readonly string[]
  readonly boxes: readonly string[]
  readonly inLoop: boolean
  readonly inLambda: boolean
  readonly depth: number
}

export function randomFunctions(seed: number, count: number): readonly { readonly name: string; readonly text: string }[] {
  const next = random(seed)
  const pick = <T>(of: readonly T[]): T => of[next(of.length)]!
  let fresh = 0
  const one = (name: string): string => {
    const value = (s: Scope): string =>
      pick<() => string>([
        () => name, () => name, () => "inc", () => "inc", () => `(x) => x + ${next(3)}`, () => `(x) => ${name}(n - 1) + x`,
        () => (s.holders.length > 0 ? pick(s.holders) : "inc"), () => (s.boxes.length > 0 ? `${pick(s.boxes)}.step` : name),
        () => `n > ${next(3)} ? ${name} : inc`, () => `n > 1 ? (boom(1) > 0 ? ${name} : inc) : inc`,
      ])()
    const test = (): string => pick([`n > ${next(3)}`, `sum > ${next(4)}`, `n < ${1 + next(3)}`])
    const call = (s: Scope): string => {
      if (s.boxes.length > 0 && next(4) === 0) return `${pick(["app", "twice"])}(${pick(s.boxes)}.step, n - 1)`
      const f = s.holders.length > 0 && next(3) > 0 ? pick(s.holders) : name
      return pick([`${f}(n - 1)`, `${f}(n - 1)`, `app(${f}, n - 1)`, `twice(${f}, n - 1)`])
    }
    const block = (s: Scope, size: number): string[] => {
      const out: string[] = []
      let at = s
      for (let i = 0; i < size; i++) {
        const [lines, scope] = statement(at)
        out.push(...lines)
        at = scope
      }
      return out
    }
    const nested = (s: Scope, over: Partial<Scope> = {}): string[] => block({ ...s, depth: s.depth + 1, ...over }, 1 + next(2)).map((line) => `  ${line}`)
    const statement = (s: Scope): readonly [readonly string[], Scope] => {
      const id = ++fresh
      const kind = next(s.depth > 2 ? 9 : 16)
      switch (kind) {
        case 0: case 1:
          return [[`let g${id}: F = ${value(s)}`], { ...s, holders: [...s.holders, `g${id}`] }]
        case 2:
          return [[`const b${id}: Box = { step: ${value(s)}, k: ${id % 5} }`], { ...s, boxes: [...s.boxes, `b${id}`] }]
        case 3: case 4: case 5: {
          const own = s.holders.filter((h) => !s.inLambda || !h.startsWith("o"))
          return own.length === 0 || s.inLambda ? [["sum += 1"].filter(() => !s.inLambda), s] : [[`${pick(own)} = ${value(s)}`], s]
        }
        case 6: case 7:
          return s.inLambda ? [[`const c${id} = ${call(s)}`], s] : [[`sum += ${call(s)}`], s]
        case 8: {
          // What nothing uses, or only asks for.
          const asked = s.holders.length > 0 && next(2) === 0 ? pick(s.holders) : null
          if (asked !== null && !s.inLambda) return [[pick([`if (typeof ${asked} === "function") sum += 1`, `sum += ${asked} === undefined ? 1 : 2`, `if (!${asked}) sum += 1`])], s]
          return [[`const u${id} = ${pick([`[${name}, inc]`, `[[${name}]]`, `{ step: ${name}, k: 1 }`, "boom(1)", name, `typeof (n > 1 ? ${name} : inc) === "function"`])}`], s]
        }
        case 9: case 10: case 11:
          return [[`if (${test()}) {`, ...nested(s), ...(next(2) === 0 ? ["}"] : ["} else {", ...nested(s), "}"])], s]
        case 12:
          return [[`switch (n % 3) {`, `  case 1: {`, ...nested(s, { inLoop: false }).map((l) => `  ${l}`), `    break`, `  }`, `  default: {`, ...nested(s, { inLoop: false }).map((l) => `  ${l}`), `  }`, `}`], s]
        case 13:
          if (next(3) === 0) return [[`let i${id} = 0`, `while (i${id} < 2) {`, `  i${id}++`, ...nested(s, { inLoop: true }), ...(next(3) === 0 ? [`  if (i${id} > n) ${pick(["break", "continue"])}`, ...nested(s, { inLoop: true })] : []), "}"], s]
          if (next(3) === 0) return [[`for (let i${id} = 0; i${id} < 2; i${id}++) {`, ...nested(s, { inLoop: true }), ...(next(3) === 0 ? [`  if (i${id} > n) ${pick(["break", "continue"])}`, ...nested(s, { inLoop: true })] : []), "}"], s]
          return [[`for (const k${id} of [1, 2]) {`, ...nested(s, { inLoop: true }), ...(next(3) === 0 ? [`  if (k${id} > n) ${pick(["break", "continue"])}`, ...nested(s, { inLoop: true })] : []), "}"], s]
        case 14:
          return [["try {", ...nested(s), ...(next(2) === 0 ? [s.inLambda ? "  boom(n)" : "  sum += boom(n)", ...nested(s)] : []), "} catch {", ...(next(3) === 0 && !s.inLambda ? ["  return sum"] : nested(s)), ...(next(3) === 0 ? ["} finally {", ...nested(s), "}"] : ["}"])], s]
        default:
          return [[`const o${id} = (y: number): number => {`, ...nested({ holders: [], boxes: [], inLoop: false, inLambda: false, depth: s.depth }).map((l) => l.replace(/\\bsum\\b/g, "sum")), "  return y", "}", ...(s.inLambda ? [] : [`sum += o${id}(1)`])].flatMap((l, i) => (i === 0 ? [l, "  let sum = 0"] : [l])), s]
      }
    }
    const body = block({ holders: [], boxes: [], inLoop: false, inLambda: false, depth: 0 }, 2 + next(4))
    return [`export const ${name} = (n: number): number => {`, "  if (n <= 0) return 1", "  let sum = 0", ...body.map((line) => `  ${line}`), "  return sum % 7", "}"].join("\n")
  }
  return Array.from({ length: count }, (_, i) => ({ name: `r${i}`, text: one(`r${i}`) }))
}
