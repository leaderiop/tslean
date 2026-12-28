import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsRunner } from "../src/tsrunner.ts"
import { outputOf } from "../../../tests/support/run-command.mjs"

/**
 * T-P6-405: where the runner's compile cache lives, how long, and that no answer depends on it: whatever happens to its directory, a call
 * gets the program that is on the disk. The edits of a program between two calls are in `worker-isolation.test.ts`.
 */
const node = process as unknown as { readonly execPath: string; readonly env: Record<string, string | undefined>; getuid(): number }
const NODE = Number((process as unknown as { readonly versions: { readonly node: string } }).versions.node.split(".")[0])
const PROGRAM = (n: number): string => `
import * as host from "node:module"
import { execFileSync } from "node:child_process"
export const n: number = ${n}
export function read(): number { return n }
export function cache(): string { return host.getCompileCacheDir() ?? "none" }
export function child(): string { return execFileSync(process.execPath, ["-p", "String(module.constructor.getCompileCacheDir()) + String(process.env.NODE_COMPILE_CACHE)"], { encoding: "utf8" }).trim() }
`
let dir = ""
let saved: Record<string, string | undefined> = {}
const open: TsRunner[] = []
const setEnv = (name: string, value: string | undefined): void => {
  if (!(name in saved)) saved[name] = node.env[name]
  if (value === undefined) delete node.env[name]
  else node.env[name] = value
}
const program = (n: number): string => {
  const file = join(dir, `p${n}.ts`)
  writeFileSync(file, PROGRAM(n))
  return file
}
const runner = (file: string, isolation: "per-call" | "per-module" = "per-call"): TsRunner => {
  const r = openTsRunner(file, { timeoutMs: 20000, isolation })
  open.push(r)
  return r
}
const ask = async (r: TsRunner, exportName: string, times = 1): Promise<unknown[]> =>
  (await r.run(Array.from({ length: times }, () => ({ exportName, kind: "function" as const, async: false, args: [] })))).map((o) => (o.k === "returned" ? o.value : o))
const caches = (): string[] => readdirSync(join(dir, "tmp")).filter((name) => name.startsWith("tsl-runner-")).map((name) => join(dir, "tmp", name))
/** Every file in the one cache there is. */
const entries = (): string[] => {
  const walk = (at: string): string[] => readdirSync(at).flatMap((name) => (statSync(join(at, name), { throwIfNoEntry: false })!.isDirectory() ? walk(join(at, name)) : [join(at, name)]))
  expect(caches()).toHaveLength(1)
  return walk(caches()[0]!)
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-compile-cache-"))
  mkdirSync(join(dir, "tmp"))
  setEnv("TMPDIR", join(dir, "tmp"))
  for (const name of ["NODE_COMPILE_CACHE", "NODE_DISABLE_COMPILE_CACHE"]) setEnv(name, undefined)
})
afterEach(() => {
  for (const r of open.splice(0)) r.close()
  for (const [name, value] of Object.entries(saved)) if (value === undefined) delete node.env[name]; else node.env[name] = value
  saved = {}
  rmSync(dir, { recursive: true, force: true })
})

describe("where the cache is, and how long", () => {
  it("one directory of the process in the temporary directory, for its user only, gone with the last runner", async () => {
    const [a, b] = [runner(program(1)), runner(program(2))]
    expect(caches(), "none before a worker starts").toEqual([])
    expect([await ask(a, "read", 2), await ask(b, "read", 2)]).toEqual([[1, 1], [2, 2]])
    expect(entries().length).toBeGreaterThan(0)
    expect((statSync(caches()[0]!) as unknown as { readonly mode: number }).mode & 0o777).toBe(0o700)
    expect(String((await ask(a, "cache"))[0])).toContain(caches()[0]!)
    a.close()
    expect(await ask(b, "read")).toEqual([2])
    expect(caches()).toHaveLength(1)
    b.close()
    expect(caches()).toEqual([])
    const c = runner(program(3))
    expect(await ask(c, "read")).toEqual([3])
    expect(caches()).toHaveLength(1)
  })

  // Node writes when a worker is taken down, too: that is while the directory is removed, which can leave it behind.
  it("it is written before the first call, not when a worker is taken down", async () => {
    expect(await ask(runner(program(1), "per-module"), "read")).toEqual([1])
    expect(entries().length).toBeGreaterThan(0)
  })

  it("a process that ends without closing its runner leaves none", { timeout: 60000 }, () => {
    const script = join(dir, "s.mts")
    writeFileSync(script, `
      import { readdirSync } from "node:fs"
      import { openTsRunner } from ${JSON.stringify(join(import.meta.dirname, "../src/tsrunner.ts"))}
      await openTsRunner(${JSON.stringify(program(1))}, { timeoutMs: 20000, isolation: "per-call" }).run([{ exportName: "read", kind: "function", async: false, args: [] }])
      console.log(readdirSync(process.env.TMPDIR).length)
      process.exit(0)
    `)
    expect(outputOf(node.execPath, [script], { limitMs: 50_000 }).trim()).toBe("1")
    expect(caches()).toEqual([])
  })

  it("a program that the call starts does not get it", { timeout: 60000 }, async () => {
    expect(await ask(runner(program(1)), "child")).toEqual(["undefinedundefined"])
  })
})

describe("no answer depends on it", () => {
  it("a temporary directory that is not there: no cache, the same answers", async () => {
    setEnv("TMPDIR", join(dir, "nowhere"))
    const r = runner(program(1))
    expect(await ask(r, "read", 3)).toEqual([1, 1, 1])
    expect(await ask(r, "cache")).toEqual(["none"])
  })

  it("switched off by the user", async () => {
    setEnv("NODE_DISABLE_COMPILE_CACHE", "1")
    expect(await ask(runner(program(1)), "read", 3)).toEqual([1, 1, 1])
  })

  it.each<[string, (files: readonly string[]) => void]>([
    ["removed", () => rmSync(caches()[0]!, { recursive: true, force: true })],
    ["replaced by a file", () => { const at = caches()[0]!; rmSync(at, { recursive: true, force: true }); writeFileSync(at, "") }],
    ["garbage in every entry", (files) => { for (const f of files) writeFileSync(f, "garbage") }],
    ["empty entries", (files) => { for (const f of files) writeFileSync(f, "") }],
    ["every entry cut", (files) => { for (const f of files) { const b = readFileSync(f) as unknown as Uint8Array; writeFileSync(f, b.slice(0, b.length >> 1) as unknown as string) } }],
    ["one byte changed in every entry, of the program where its text stands there", (files) => {
      let changed = 0
      for (const f of files) {
        const before = (readFileSync(f) as unknown as { toString(encoding: string): string }).toString("latin1")
        const text = before.replace(/n +(: number|        )? *= [12]/, (m) => `${m.slice(0, -1)}9`)
        if (text !== before) changed += 1
        const half = before.length >> 1
        const damaged = text !== before ? text : `${before.slice(0, half)}${String.fromCharCode(before.charCodeAt(half) ^ 1)}${before.slice(half + 1)}`
        writeFileSync(f, Uint8Array.from(damaged, (c) => c.charCodeAt(0)) as unknown as string)
      }
      // Node 26 keeps the program without its types beside the compiled code; the pinned 22.22.0 (H-8) keeps only the compiled code.
      if (NODE === 22) expect(changed, "no program text in the entries").toBe(0)
      else expect(changed, "the program text stands in the entries").toBeGreaterThanOrEqual(2)
    }],
    ["the entries exchanged", (files) => {
      const all = files.map((f) => readFileSync(f) as unknown as string)
      files.forEach((f, i) => writeFileSync(f, all[(i + 1) % all.length]!))
    }],
  ])("the directory between two calls: %s", async (_, damage) => {
    const [a, b] = [runner(program(1)), runner(program(2))]
    expect([await ask(a, "read", 2), await ask(b, "read", 2)]).toEqual([[1, 1], [2, 2]])
    const files = entries()
    expect(files.length).toBeGreaterThan(1)
    damage(files)
    expect([await ask(a, "read", 3), await ask(b, "read", 3)]).toEqual([[1, 1, 1], [2, 2, 2]])
  })

  it("many runners at once, of the same and of different programs", { timeout: 60000 }, async () => {
    const files = [1, 2, 3].map(program)
    const runners = [...files, ...files].map((file) => runner(file))
    expect(await Promise.all(runners.map((r) => ask(r, "read", 5)))).toEqual([1, 2, 3, 1, 2, 3].map((n) => [n, n, n, n, n]))
    expect(caches()).toHaveLength(1)
  })

  it("two runs at once have a directory each", { timeout: 60000 }, async () => {
    const script = join(dir, "s.mts")
    writeFileSync(script, `
      import { openTsRunner } from ${JSON.stringify(join(import.meta.dirname, "../src/tsrunner.ts"))}
      const r = openTsRunner(${JSON.stringify(program(1))}, { timeoutMs: 20000, isolation: "per-call" })
      console.log((await r.run([{ exportName: "cache", kind: "function", async: false, args: [] }]))[0].value)
    `)
    const r = runner(program(1))
    const [mine] = await ask(r, "cache")
    const other = outputOf(node.execPath, [script], { limitMs: 50_000 }).trim()
    expect(other).toContain("tsl-runner-")
    expect(other).not.toBe(mine)
    expect(await ask(r, "read")).toEqual([1])
  })
})
