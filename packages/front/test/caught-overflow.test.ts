import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import * as nodeModule from "node:module"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { REALM_ASSUMPTIONS, REALM_FIVE } from "../src/ownership/realm.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-312, EL-COMP-007 §10: Node throws a `RangeError` when the stack is full and the model never does. A `try` that makes a result of that
 * error gives another answer in Node, and has an entry `a:realm.5.<name>.<n>`. */

// The types of Node in this repository have it not yet.
const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

async function judged(text: string) {
  const dir = mkdtempSync(join(tmpdir(), "tsl-caught-overflow-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", lib: ["ES2024"], strict: true, types: [], module: "esnext", moduleResolution: "bundler" }, include: ["*.ts"] }))
  writeFileSync(join(dir, "a.ts"), text)
  const { program, outcomes, realmReliances } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return {
    refused: outcomes.filter(({ status }) => status === "refused").map(({ decl }) => decl),
    entries: program.modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id.startsWith(`${REALM_FIVE}.`)),
    reliances: realmReliances.filter(({ assumption }) => assumption === REALM_FIVE),
  }
}

const DOWN = "const down = (n: number): number => (n <= 0 ? 0 : 1 + down(n - 1))\n"
/** Deeper than the stack of any run of the tests. */
const DEEP = 1e6

/** Each has a function `f` of a number. `node`: what `f(DEEP)` answers in Node, where the model answers something else or `down`'s error. */
const CAUGHT: Readonly<Record<string, { readonly text: string; readonly node: unknown; readonly ids?: readonly string[]; readonly says?: string }>> = {
  "a catch around a function that calls itself": { text: `${DOWN}export function f(n: number): number { try { return down(n) } catch { return -5 } }`, node: -5, says: "`down` can call itself" },
  "a function that calls itself below its own catch": { text: "export function f(n: number): number { try { return n <= 0 ? 0 : 1 + f(n - 1) } catch { return 0 } }", node: undefined, says: "`f` can call itself" },
  "over a function between": { text: `${DOWN}const mid = (n: number): number => down(n) + 1\nexport function f(n: number): number { try { return mid(n) } catch { return -5 } }`, node: -5, says: "`mid` leads to a function that can call itself" },
  "over a function that only names it": { text: `${DOWN}const all = (n: number): number => [n].map(down).length\nexport function f(n: number): number { try { return all(n) } catch { return -5 } }`, node: -5, says: "`all` leads to" },
  "over a constant": { text: `${DOWN}const list = [down]\nexport function f(n: number): number { try { return list.map((g) => g(n)).length } catch { return -5 } }`, node: -5, says: "`list` leads to" },
  "the first of two is named": { text: `${DOWN}const up = (n: number): number => (n <= 0 ? 0 : 1 + up(n - 1))\nexport function f(n: number): number { try { return down(n) + up(n) } catch { return -5 } }`, node: -5, says: "`down` can call itself" },
  "two functions that call each other": {
    text: "const even = (n: number): boolean => (n <= 0 ? true : !odd(n - 1))\nconst odd = (n: number): boolean => (n <= 0 ? false : !even(n - 1))\nexport function f(n: number): number { try { return even(n) ? 1 : 2 } catch { return -5 } }",
    node: -5,
  },
  "a recursion that waits": {
    text: "const down = async (n: number): Promise<number> => (n <= 0 ? 0 : 1 + (await down(n - 1)))\nexport async function f(n: number): Promise<number> { try { return await down(n) } catch { return -5 } }", node: -5,
  },
  "a finally that always leaves": { text: `${DOWN}export function f(n: number): number { try { return down(n) } finally { return -5 } }`, node: -5 },
  "handed to a function that calls it": { text: `${DOWN}export function f(n: number): number { try { return [n].map(down).length } catch { return -5 } }`, node: -5 },
  "a local arrow function": { text: `${DOWN}export function f(n: number): number { const g = (k: number): number => down(k); try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "another name for it": { text: `${DOWN}export function f(n: number): number { const g = down; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "another name for it, handed on": { text: `${DOWN}export function f(n: number): number { const g = down; try { return [n].map(g)[0]! } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a local list of functions": { text: `${DOWN}export function f(n: number): number { const o = [down]; try { return o.map((g) => g(n))[0]! } catch { return -5 } }`, node: -5, says: "`o` leads to" },
  "a local without parameters": { text: `${DOWN}export function f(n: number): number { const g = (): number => down(n); try { return g() } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a local that is assigned": { text: `${DOWN}export function f(n: number): number { let g = (k: number): number => k; g = down; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function of a list that is walked": { text: `${DOWN}export function f(n: number): number { for (const g of [down]) { try { return g(n) } catch { return -5 } } return 0 }`, node: -5, says: "`g` leads to" },
  "a try in a local function": { text: `${DOWN}export function f(n: number): number { const h = (k: number): number => down(k); const g = (k: number): number => { try { return h(k) } catch { return -5 } }; return g(n) }`, node: -5, says: "`h` leads to" },
  "closures that a loop puts into each other": { text: `${DOWN}export function f(n: number): number { let g = (k: number): number => k; for (let i = 0; i < n; i++) { const h = g; g = (k) => h(k) + 1 } try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function that another one made": { text: `${DOWN}const mk = (): ((k: number) => number) => (k) => down(k)\nexport function f(n: number): number { const g = mk(); try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "for...of over a list in a function that a recursion calls": {
    text: "const part = (n: number): number => { let r = 0; try { for (const x of [n]) r += x } catch { return -5 } return r }\nexport const f = (n: number): number => (n <= 0 ? part(1) : f(n - 1))",
    node: undefined, ids: ["a:realm.5.part.1"], says: "runs inside a function that calls itself",
  },
  "a try in a closure of such a chain": {
    text: "export function f(n: number): number { let g = (k: number): number => k; for (let i = 0; i < n; i++) { const h = g; g = (k) => { let r = 0; try { r = Math.abs(k) } catch { r = -5 } return r + h(k) } } return n > 9 ? 0 : g(0) }",
    node: undefined, says: "runs inside a function that calls itself",
  },
  "a catch in a function that a recursion calls": {
    text: "const part = (n: number): number => { try { return Math.abs(n) } catch { return -5 } }\nexport const f = (n: number): number => (n <= 0 ? 0 : part(n) + f(n - 1))",
    node: undefined, ids: ["a:realm.5.part.1"], says: "runs inside a function that calls itself",
  },
  "two in one function": {
    text: `${DOWN}export function f(n: number): number { let r = 0; try { r += down(n) } catch { r += 1 } try { r += down(n) } catch { r += 2 } return r }`,
    node: 3, ids: ["a:realm.5.f.1", "a:realm.5.f.2"],
  },
}

const NONE: Readonly<Record<string, string>> = {
  "no function calls itself": "const twice = (n: number): number => n * 2\nexport function f(n: number): number { try { return twice(n) } catch { return -5 } }",
  "a recursion without a catch": `${DOWN}export const f = (n: number): number => down(n)`,
  "the recursion is behind the try": `${DOWN}export function f(n: number): number { let r = 0; try { r = Math.abs(n) } catch { r = 1 } return r + down(n) }`,
  "the recursion is in the catch": `${DOWN}export function f(n: number): number { try { if (n > 3) throw new Error("e"); return n } catch { return down(n) } }`,
  "a finally that goes on": `${DOWN}export function f(n: number): number { let r = 0; try { r = down(n) } finally { r += 1 } return r }`,
  "a number that a recursion gave before the try": `${DOWN}export function f(n: number): number { const r = down(n); let s = r; try { s = Math.abs(r) } catch { s = 1 } return s }`,
  "a number that counts on itself": "export function f(n: number): number { let r = 0; for (let i = 0; i < n; i++) r = r + 1; try { r = Math.abs(r) } catch { r = 1 } return r }",
  "a constant that a recursion gave": `${DOWN}const K = down(3)\nexport function f(n: number): number { try { return Math.abs(n) + K } catch { return -5 } }`,
  "for...of over a list where nothing calls itself": "export function f(n: number): number { let r = 0; try { for (const x of [n]) r += x } catch { return -5 } return r }",
  "nothing in the try calls": "export function f(n: number): number { let r = 0; try { r = n + 1 } catch { r = 1 } return n <= 0 ? r : f(n - 1) }",
}

describe("a caught stack overflow has an entry of its own (T-P6-312)", () => {
  it.each(Object.entries(CAUGHT))("%s", async (_, { text, node, ids = ["a:realm.5.f.1"], says }) => {
    const { refused, entries, reliances } = await judged(text)
    expect(refused).toEqual([])
    expect(entries.map(({ id }) => id)).toEqual(ids)
    expect(reliances.map(({ id }) => id)).toEqual(ids)
    for (const { note, span } of entries) {
      expect(note).toContain(REALM_ASSUMPTIONS[4])
      expect(note).toContain(says ?? "can call itself")
      expect(text.slice(0, span.start)).toMatch(/try \{/)
    }
    const { f } = (await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(text))}`)) as { readonly f: (n: number) => unknown }
    if (node !== undefined) expect(await f(DEEP)).toBe(node)
  })

  it.each(Object.entries(NONE))("none: %s", async (_, text) => {
    const { refused, entries } = await judged(text)
    expect(refused).toEqual([])
    expect(entries).toEqual([])
  })

  // A function of a body that names itself. Where one is accepted some day, `caughtOverflows` finds it, since a local leads to what it is given.
  it.each([
    "const go = (m: number): number => (m <= 0 ? 0 : 1 + go(m - 1))",
    "function go(m: number): number { return m <= 0 ? 0 : 1 + go(m - 1) }",
    "let go = (m: number): number => m; go = (m) => (m <= 0 ? 0 : 1 + go(m - 1))",
    "const o = { go: (m: number): number => (m <= 0 ? 0 : 1 + o.go(m - 1)) }; const go = o.go",
  ])("refused: a function of a body that calls itself, `%s`", async (go) => {
    const { refused } = await judged(`export function f(n: number): number { ${go}; try { return go(n) } catch { return -5 } }`)
    expect(refused).toEqual(["v:a.ts#f"])
  })
})
