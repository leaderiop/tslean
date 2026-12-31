import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-778, R-Capture (EL-COMP-007 §9): a function reads a local when it runs, and the emitted `fun` holds the value of when it was made. Where an
 * assignment runs between the two, the function is refused, wherever the assignment stands in the text. */

// The types of Node in this repository have it not yet.
const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

/** What `f(3)` answers in Node, and the outcome of `f`. */
async function judged(body: string): Promise<{ readonly node: unknown; readonly outcome: string; readonly messages: readonly string[] }> {
  const isAsync = body.includes("await ")
  const text = `const id = (h: () => number): (() => number) => h\nconst ap = (h: () => number): number => h()\nasync function tick(): Promise<void> {}\nexport ${isAsync ? "async " : ""}function f(n: number): ${isAsync ? "Promise<number>" : "number"} { ${body} }\n`
  const dir = mkdtempSync(join(tmpdir(), "tsl-own-assignment-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", lib: ["ESNext"], strict: true, noUncheckedIndexedAccess: true, types: [], module: "esnext", moduleResolution: "bundler" }, include: ["*.ts"] }))
  writeFileSync(join(dir, "a.ts"), text)
  const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const { f } = (await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(text))}`)) as { readonly f: (n: number) => unknown }
  const { status, codes } = outcomes.find(({ decl }) => decl === "v:a.ts#f")!
  return { node: await f(3), outcome: status === "refused" ? codes.join() : status, messages: program.diagnostics.map(({ message }) => message) }
}

/** `fs` gets functions in `run`, and the digits of the answer are what each gives after it. */
const kept = (run: string, fs = "[]"): string => `let s = 0; const fs: (() => number)[] = ${fs}; ${run} for (const h of fs) s = s * 10 + h(); return s`

type Row = readonly [body: string, node: number]

/** The value that is assigned holds the function. */
const AROUND: Readonly<Record<string, Row>> = {
  itself: ["let go = (m: number): number => 100; go = (m) => (m <= 0 ? 0 : 1 + go(m - 1)); return go(n)", 3],
  "in parentheses": ["let go = (m: number): number => 100; go = ((m) => (m <= 0 ? 0 : 1 + go(m - 1))); return go(n)", 3],
  "in a conditional": ["let go = (m: number): number => 100; go = n > 2 ? (m) => (m <= 0 ? 0 : 1 + go(m - 1)) : go; return go(n)", 3],
  "in a call of the program": ["let g = (): number => 100; g = id(() => (n > 3 ? g() : 1)); return g()", 1],
  "in an assignment in an assignment": ["let a = (): number => 1; let b = (): number => 2; a = b = () => (n > 3 ? a() : 7); return a() + b()", 14],
  "in an object": ["let k = { v: 1, g: (): number => 0 }; k = { v: 5, g: () => k.v }; const { g } = k; return g()", 5],
  "in a list": ["let ks: (() => number)[] = []; ks = [() => ks.length]; let s = 0; for (const h of ks) s += h(); return s", 1],
  "in a destructuring": ["let k = 1; let g = (): number => 0; [k, g] = [5, () => k]; return g()", 5],
  // Right as it was, but nobody has shown that `ap` does not keep it.
  "with an operator": ["let k = 1; k += ap(() => k); return k", 2],
  "made by a function that has run": ["let gs: (() => number)[] = [() => 1]; gs = gs.map((_) => () => gs.length + 1); let s = 0; for (const h of gs) s += h(); return s", 2],
}

/** The assignment stands before the function, and runs again. */
const AGAIN: Readonly<Record<string, Row>> = {
  for: [kept("let x = 0; for (let i = 0; i < 2; i++) { x = i + n; fs.push(() => x) }"), 44],
  "the head of a for, over a local from outside": [kept("let i = 0; for (; i < 2; i++) { fs.push(() => i) }"), 22],
  "for of": [kept("let x = 0; for (const i of [1, 2]) { x = i; fs.push(() => x) }"), 22],
  while: [kept("let x = 0; let i = 0; while (i < 2) { x = i; fs.push(() => x); i++ }"), 11],
  do: [kept("let x = 0; let i = 0; do { x = i; fs.push(() => x); i++ } while (i < 2);"), 11],
  "continue with a label": [kept("let x = 0; a: for (let i = 0; i < 2; i++) { x = i; for (const j of [1, 2]) { fs.push(() => x + j); continue a } }"), 22],
  "an inner loop": [kept("for (let i = 0; i < 1; i++) { let x = 0; for (let j = 0; j < 2; j++) { x = j; fs.push(() => x) } }"), 11],
}

/** The assignment stands after the function. A member that is not listed as one that only calls keeps what it is handed. */
const KEPT: Readonly<Record<string, Row>> = {
  push: [kept("let k = 1; fs.push(() => k); k = n;"), 3],
  unshift: [kept("let k = 1; fs.unshift(() => k); k = n;"), 3],
  fill: [kept("let k = 1; fs.fill(() => k); k = n;", "[() => 0]"), 3],
  concat: ["let s = 0; const fs: (() => number)[] = [() => 0]; let k = 1; const gs = fs.concat(() => k); k = n; for (const h of gs) s = s * 10 + h(); return s", 3],
  with: ["let s = 0; const fs: (() => number)[] = [() => 0]; let k = 1; const gs = fs.with(0, () => k); k = n; for (const h of gs) s = s * 10 + h(); return s", 3],
  "the seed of a fold": ["let k = 1; const g = ([] as number[]).reduce((a: () => number, _x: number) => a, () => k); k = n; return g()", 3],
  "a function made in a callback": ["let s = 0; let x = 1; const gs = [1, 2].map((v) => (): number => v + x); x = n; for (const h of gs) s = s * 10 + h(); return s", 45],
  "a function made in the body of a callback": ["let s = 0; let x = 1; const gs = [1, 2].map((v) => { const h = (): number => v + x; return h }); x = n; for (const h of gs) s = s * 10 + h(); return s", 45],
  "a function made in a fold": ["let x = 1; const g = [1, 2].reduce((a: () => number, v) => () => a() + v * x, () => 0); x = n; return g()", 9],
  "a function made in Array.from": ["let s = 0; let x = 1; const gs = Array.from([1, 2], (v) => (): number => v + x); x = n; for (const h of gs) s = s * 10 + h(); return s", 45],
  "a function made in a callback, pushed": [kept("let x = 1; [1, 2].forEach((v) => { fs.push(() => v + x) }); x = n;"), 45],
  "map of an iterator": ["let s = 0; let x = 1; const it = [1, 2].values().map((v) => v + x); x = n; for (const v of it) s = s * 10 + v; return s", 45],
  "filter of an iterator": ["let s = 0; let x = 1; const it = [1, 2, 5].values().filter((v) => v > x); x = n; for (const v of it) s = s * 10 + v; return s", 5],
  "the copy of a round, written in its body": [kept("for (let i = 0; i < 4; i++) { fs.push(() => i); i += 1 }"), 13],
  "a finally": ["let k = 1; let f = (): number => 0; try { f = () => k } finally { k = n } return f()", 3],
  "another function that is called later": ["let k = 1; const f = (): number => k; const set = (): void => { k = n }; set(); return f()", 3],
  "another function that is made before": ["let k = 1; const set = (): void => { k = n }; const f = (): number => k; set(); return f()", 3],
}

const EXTRACTED: Readonly<Record<string, Row>> = {
  "a new local in each round": [kept("for (let i = 0; i < 2; i++) { const x = i + n; fs.push(() => x) }"), 34],
  "a new local in each round, assigned before": [kept("for (let i = 0; i < 2; i++) { let x = 0; x = i + n; fs.push(() => x) }"), 34],
  "the copy of each round": [kept("for (let i = 1; i < 3; i++) { fs.push(() => i) }"), 12],
  "map has run": ["let xs = [1, 2]; xs = xs.map((x) => x + xs.length); return xs[0]!", 3],
  "filter has run": ["let xs = [1, 2, 3]; xs = xs.filter((x) => x < xs.length); return xs.length", 2],
  "sort has run": ["let k = 1; const xs = [2, 1].toSorted((a, b) => (a - b) * k); k = 2; return xs[0]! + k", 3],
  "Array.from has run": ["let k = 1; const ys = Array.from([1, 2], (x) => x + k); k = n; return ys[0]! + k", 5],
  "replace has run": ['let s = "aa"; s = s.replace("a", () => s); return s.length', 3],
  "in an object, after it has run": ["let o = { xs: [1, 2] }; o = { xs: o.xs.map((x) => x + o.xs.length) }; return o.xs[0]!", 3],
}

/** Refused by another rule. Whoever admits one has to ask what this rule says of it. */
const ELSEWHERE: Readonly<Record<string, readonly [body: string, node: number, code: string]>> = {
  "a var of a loop": [kept("for (let i = 0; i < 2; i++) { var x = i + n; fs.push(() => x) }"), 44, "TSL-E231"],
  "for of over a local from outside": [kept("let x = 0; for (x of [1, 2]) { fs.push(() => x) }"), 22, "TSL-E230"],
  "for in": [kept("let x = ''; for (const i in { a: 1, bc: 2 }) { x = i; fs.push(() => x.length) }"), 22, "TSL-E233"],
  "a function that is hoisted": ["let k = 1; function h(): number { return k } k = n; return h()", 3, "TSL-E232"],
  "a field": ["const o = { g: (m: number): number => 100 }; o.g = (m) => (m <= 0 ? 0 : 1 + o.g(m - 1)); return o.g(n)", 3, "TSL-E214"],
  "a field that changes later": [kept("const o = { v: 1 }; fs.push(() => o.v); o.v = n;"), 3, "TSL-E314"],
  "a list that grows later": [kept("const o = [1]; fs.push(() => o.length); o.push(n);"), 2, "TSL-E313"],
  "a generator": ["let s = 0; let x = 1; const gs = [1, 2].map(function* () { yield x }); x = n; for (const g of gs) for (const v of g) s = s * 10 + v; return s", 33, "TSL-E251"],
  "an async callback": ["let k = 1; const ps = [1].map(async (x) => { await tick(); return x + k }); k = n; return await ps[0]!", 4, "TSL-E406"],
  "async callbacks that are awaited": ["let k = 1; const ys = await Promise.all([1, 2].map(async (x) => { await tick(); return x + k })); k = n; return ys[0]! + k", 5, "TSL-E406"],
  "an async function that is called at once": ["let k = 1; const p = (async () => { await tick(); return k })(); k = n; return await p", 3, "TSL-E213"],
  // `captures.ts` does not see these two.
  "a write in the condition of a for, after a function in its incrementor": [kept("for (let i = 0; i++ < 3; fs.push(() => i)) { }"), 234, "TSL-E215"],
  "a callback that hands out itself": [
    "let k = 1; const fs: ((x: number) => number)[] = []; [1].map(function g(x: number): number { if (fs.length < 1) fs.push(g); return x + k }); k = n; return fs[0]!(0)", 3, "TSL-E213",
  ],
  "behind a spread": ['const a: [string] = ["a"]; let k = "b"; const r = "aa".replace(...a, () => k); k = "ccc"; return r.length + k.length', 5, "TSL-E214"],
  "in a spread": [kept("let k = 1; fs.push(...[() => k]); k = n;"), 3, "TSL-E214"],
  "in a destructuring with a default": ["let k: number | undefined = 1; let g = (): number => 0; [k = 1, g] = [5, () => k ?? 0]; return g()", 5, "TSL-E215"],
  "an assignment among the arguments": ["let k = 1; return [1, 2].reduce((a, x) => a + x * k, k = 5)", 20, "TSL-E215"],
  "if it has no value yet": ["let go: ((m: number) => number) | undefined = undefined; go ??= (m: number): number => (m <= 0 ? 0 : 1 + go!(m - 1)); return go(n)", 3, "TSL-E213"],
}

describe("a function that would see another value than the model is refused (T-P6-778)", () => {
  it.each([
    ...Object.entries(AROUND).map(([name, row]) => ["around", name, row, ", with a value that holds the lambda"] as const),
    ...Object.entries(AGAIN).map(([name, row]) => ["again", name, row, " in a loop that also creates the lambda"] as const),
    ...Object.entries(KEPT).map(([name, row]) => ["kept", name, row, undefined] as const),
  ])("%s: %s", async (_, __, [body, answer], words) => {
    const { node, outcome, messages } = await judged(body)
    expect(node).toBe(answer)
    expect(outcome).toBe("TSL-E302")
    if (words !== undefined) expect(messages.join()).toContain(words)
  })

  it.each(Object.entries(EXTRACTED))("extracted: %s", async (_, [body, answer]) => {
    expect(await judged(body)).toMatchObject({ node: answer, outcome: "extracted" })
  })

  it.each(Object.entries(ELSEWHERE))("refused by another rule: %s", async (_, [body, answer, code]) => {
    expect(await judged(body)).toMatchObject({ node: answer, outcome: code })
  })
})
