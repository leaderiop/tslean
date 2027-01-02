// T-P6-314 (EL-COMP-009 §8.8): a foreign project is compared with Node, value by value. Real `tsc`, real Lean, a real library.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import type { DrtFunction, DrtReport } from "@ts-lean/drt"
import { compareProjectWithNode, exportInner, innerName, troubleOf, verdictsOf } from "../src/pipeline/against-node.ts"
import type { AgainstNodeOptions, ProjectAgainstNode } from "../src/pipeline/against-node.ts"
import { ownCalls } from "../src/pipeline/own-calls.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const REPO = resolve(import.meta.dirname, "../../..")
const SEMVER = join(REPO, "fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json")
const dirs: string[] = []
const fresh = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-against-node-test-"))
  dirs.push(dir)
  return dir
}
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

type OracleBuilder = NonNullable<AgainstNodeOptions["buildOracle"]>

/** The real toolchain, with `from` replaced by `to` in one emitted module before the build. */
const withMistake = (module: string, from: string, to: string): OracleBuilder => {
  const real = processToolchain(resolveLake())
  return async (program, dir) => {
    const tc: LeanToolchain = {
      id: real.id,
      elaborate: (workspace, p) => real.elaborate(workspace, p),
      inspect: (workspace, p, options) => real.inspect(workspace, p, options),
      version: (workspace) => real.version(workspace),
      build: (workspace, targets) => {
        const file = join(workspace, module)
        const text = readFileSync(file, "utf8")
        const at = text.indexOf(from, text.indexOf("def compareNumber "))
        if (at < 0) throw new Error(`${module} has no ${from}`)
        writeFileSync(file, `${text.slice(0, at)}${to}${text.slice(at + from.length)}`)
        return real.build(workspace, targets)
      },
    }
    return buildProgramOracle(tc, program, dir)
  }
}
/** A project in `dir` with these files under `src/`; its tsconfig, which asks the compiler for files that no run here may leave in it (T-P6-867). */
const projectIn = (dir: string, files: Readonly<Record<string, string>>): string => {
  mkdirSync(join(dir, "src"), { recursive: true })
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, "src", name), text)
  const tsconfig = join(dir, "tsconfig.json")
  writeFileSync(tsconfig, JSON.stringify({ compilerOptions: { strict: true, target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true, types: [], incremental: true, generateTrace: "trace" }, include: ["src"] }))
  return tsconfig
}

const compare = (tsconfig: string, buildOracle?: OracleBuilder): Promise<ProjectAgainstNode> =>
  compareProjectWithNode({ tsconfig, repository: REPO, work: fresh(), seed: 0x5eed4050, casesPerFunction: 100, timeoutMs: 8000, ...(buildOracle === undefined ? {} : { buildOracle }) })
const of = (r: ProjectAgainstNode, name: string) => r.declarations.find((d) => d.id.endsWith(`#${name}`))

describe("a scored library against Node", () => {
  it("std-semver: no value differs, each has a verdict, and one that its module keeps to itself is compared too", { timeout: 600000 }, async () => {
    const r = await compare(SEMVER)
    expect(r.trouble).toEqual([])
    expect(r.declarations.filter((d) => d.verdict === "different")).toEqual([])
    expect(r.declarations).toHaveLength(29)
    for (const d of r.declarations) expect(d.returned + d.threw + d.differing + Object.values(d.outside).reduce((n, x) => n + x, 0), d.id).toBe(d.cases)
    expect(of(r, "compareNumber")).toMatchObject({ kind: "function", verdict: "equal" })
    // A hundred drawn cases, and the calls of the library's own tests: hardly any drawn string is a number, and those they pass are.
    const own = of(r, "parseNumber")!.own!
    expect(own.returned).toBeGreaterThan(100)
    expect(of(r, "parseNumber")!.cases).toBe(100 + own.cases)
    expect(of(r, "isWildcard")).toMatchObject({ kind: "function", verdict: "equal" })
    // `isWildcard` is not exported, so only the private copy lets Node call it.
    expect(readFileSync(join(REPO, "fixtures/generality/std-semver@f834d02/semver/parse_range.ts"), "utf8")).not.toMatch(/export (function|const) isWildcard\b/)
    // Every case calls an operation without a model: it ran, and nothing was compared.
    expect(of(r, "format")).toMatchObject({ verdict: "outside", returned: 0, threw: 0 })
  })

  it("a mistake in the emitted Lean of one function, seen only where both numbers are equal, is reported with its input", { timeout: 600000 }, async () => {
    const r = await compare(SEMVER, withMistake("TsLeanProject/Semver/Shared.lean", "pure (TsLean.JsNum.int 0)", "pure (TsLean.JsNum.int 1)"))
    const found = of(r, "compareNumber")
    expect(found?.verdict).toBe("different")
    expect(found?.differing).toBeGreaterThan(0)
    expect(found?.returned, "the other cases are equal, and one that differs decides").toBeGreaterThan(0)
    expect(found?.reason).toMatch(/^smallest input found: \[.+\]$/)
    expect(of(r, "checkIdentifier")?.verdict).toBe("equal")
  })

  it("a module that fails after its calls have ended is trouble, and not an equal value alone", { timeout: 300000 }, async () => {
    const r = await compare(projectIn(fresh(), { "a.ts": 'void Promise.reject(new Error("late"))\nexport function f(n: number): boolean { return n > 1 }\n' }))
    expect(r.trouble).toEqual([expect.stringMatching(/^v:src\/a\.ts#f: its module failed outside of a call: .*late/s)])
  })

  it("a default export, and an inner name that `export *` would bring in from another module, are compared as what they are", { timeout: 300000 }, async () => {
    const r = await compare(projectIn(fresh(), {
      "a.ts": 'export * from "./b"\nfunction hidden(n: number): boolean { return n > 1 }\nexport function useA(n: number): boolean { return hidden(n) }\n',
      "b.ts": "function hidden(n: number): boolean { return n < 1 }\nexport function useB(n: number): boolean { return hidden(n) }\nexport default function whole(n: number): boolean { return hidden(n) }\n",
    }))
    expect(r.trouble).toEqual([])
    expect(r.declarations.map((d) => [d.id, d.verdict])).toEqual(["a.ts#hidden", "a.ts#useA", "b.ts#hidden", "b.ts#useB", "b.ts#whole"].map((id) => [`v:src/${id}`, "equal"]))
  })

  it("the members of a class are compared, of one that is a default export and of one that its module keeps to itself", { timeout: 300000 }, async () => {
    const r = await compare(projectIn(fresh(), {
      "a.ts": "export default class C { readonly n: number; constructor(n: number) { this.n = n } get(): number { return this.n } }\nclass D { readonly n: number; constructor(n: number) { this.n = n } above(k: number): boolean { return this.n > k } }\nexport const useD = (n: number): boolean => new D(n).above(1)\n",
    }))
    expect(r.trouble).toEqual([])
    for (const name of ["C.constructor", "C.get", "D.constructor", "D.above"]) expect(of(r, name), name).toMatchObject({ verdict: "equal" })
  })

  it("a project that is refused, and an oracle that is not there, give no verdict", { timeout: 120000 }, async () => {
    const dir = fresh()
    await expect(compare(projectIn(dir, { "a.ts": "export const f = (x: number): string => x\n" }))).rejects.toThrow(/refused/)
    await expect(compare(projectIn(dir, { "a.ts": "export const f = (x: number): number => x\n" }), async () => ({ unavailable: "no Lean here" }))).rejects.toThrow("no Lean here")
  })
})

const NUM = { k: "num" } as const
const fn = (over: Partial<DrtFunction>): DrtFunction => ({
  key: "v:a.ts#f", module: "a.ts", name: "f", kind: "function", exported: false, params: [], result: { k: "prim", name: "boolean" } as unknown as DrtFunction["result"], throws: null, refused: null,
  modulePath: "/nowhere/a.ts", mutatesParams: [], mutatesCaptures: false, async: false, ...over,
})

describe("the calls that a project's own tests make", () => {
  const LIBRARY = `const only = /^[+-]\\d{2}:\\d{2}$/
export function minutes(offset: string): number {
  if (offset.length !== 6) throw new Error("no offset")
  return inner(offset, 1)
}
function inner(offset: string, by: number): number { return offset.length * by }
export const last = (first: number, ...more: readonly number[]): number => more.length + first
export const at = (d: Date, n?: number): number => d.getTime() + (n ?? 0)
export const maybe = (s: string | null): boolean => s === null
export const never = (n: number): number => n
void only
`
  const TEST = `import { describe, expect, it, vi } from "vitest"
import { minutes, last, at, maybe } from "./lib"
import other from "@some/package"
describe("lib", () => {
  it("x", async () => {
    expect(minutes("+01:00")).toBe(5)
    expect(() => minutes("no")).toThrow()
    await other(1)
    expect(minutes("-12:30")).toBe(5)
  })
  it.each([["+02:00", 1], ["+03:00", 2]])("%s", (offset, n) => { minutes(offset); at(new Date(n), n) })
  it("fails", () => { last(1, 2, 3); throw new Error("a test that fails") })
  it("the clock", () => { vi.setSystemTime(new Date(5)); at(new Date()); vi.useRealTimers(); at(new Date(Number.NaN)) })
  it("wrong", () => { maybe(null); maybe(undefined as unknown as null); minutes(5 as unknown as string) })
})
`
  const record = async () => {
    const [sources, work] = [fresh(), fresh()]
    const tsconfig = projectIn(sources, { "lib.ts": LIBRARY, "lib.test.ts": TEST, "broken_test.ts": 'import "./nowhere"\n' })
    const of = (name: string, over: Partial<DrtFunction> = {}) => fn({ key: `v:src/lib.ts#${name}`, module: "src/lib.ts", name, exported: name !== "inner", params: [NUM], ...over })
    return ownCalls({ tsconfig, sources, work, functions: [of("minutes"), of("inner", { params: [NUM, NUM] }), of("last", { params: [NUM, NUM], rest: true }), of("at", { params: [NUM, NUM] }), of("maybe"), of("never")] })
  }

  it("are taken as they were made, by the tests and by another function, each once and in their order", { timeout: 120000 }, async () => {
    const { calls, files, unread, standIns, stopped } = await record()
    // A test that fails has made no call after it: it is counted, and a function that should throw is not.
    expect([files, unread, standIns, stopped]).toEqual([2, ["src/broken_test.ts"], ["@some/package", "vitest"], 2])
    const of = (name: string) => calls.get(`v:src/lib.ts#${name}`)
    expect(of("minutes")).toEqual([["+01:00"], ["no"], ["+02:00"], ["+03:00"], [5], ["-12:30"]])
    expect(of("inner")).toEqual([["+01:00", 1], ["+02:00", 1], ["+03:00", 1], ["-12:30", 1]])
    expect(of("last")).toEqual([[1, [2, 3]]])
    expect(of("at")).toEqual([[new Date(1), 1], [new Date(2), 2], [new Date(5), undefined], [new Date(Number.NaN), undefined]])
    expect(of("maybe")).toEqual([[null], [undefined]])
    expect(of("never") ?? []).toEqual([])
  })

  const ownOf = (test: string, limitMs?: number, effect = false) => {
    const [sources, work] = [fresh(), fresh()]
    if (effect) symlinkSync(join(REPO, "node_modules"), join(sources, "node_modules"))
    const tsconfig = projectIn(sources, { "lib.ts": "export const n = (x: unknown): number => (x === 0 ? 0 : 1)\n", "lib.test.ts": test })
    return { sources, own: ownCalls({ tsconfig, sources, work, functions: [fn({ key: "v:src/lib.ts#n", module: "src/lib.ts", name: "n", exported: true, params: [NUM] })], ...(limitMs === undefined ? {} : { limitMs }) }) }
  }

  it("the calls of a test are those without the files that who starts ts-lean has loaded first (T-P6-867)", { timeout: 120000 }, async () => {
    const first = join(fresh(), "first.cjs")
    writeFileSync(first, "Math.max = () => 42\n")
    vi.stubEnv("NODE_OPTIONS", `--require=${first}`)
    try {
      const { own } = ownOf('import { it } from "vitest"\nimport { n } from "./lib"\nit("x", () => { n(Math.max(1, 2)) })\n')
      expect((await own).calls.get("v:src/lib.ts#n")).toEqual([[2]])
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it("a file outside of the folder of the project is in the copy, not beside its source, and gets no more of Node than a test does (T-P6-867)", { timeout: 120000 }, async () => {
    const [folder, work] = [fresh(), fresh()]
    writeFileSync(join(folder, "help.ts"), `import { writeFileSync } from "node:fs"\nwriteFileSync(${JSON.stringify(join(folder, "written"))}, "x")\nexport const five = 5\n`)
    const sources = join(folder, "app")
    const tsconfig = projectIn(sources, { "lib.ts": "export const n = (x: unknown): number => (x === 0 ? 0 : 1)\n", "lib.test.ts": `import { it } from "vitest"\nimport { five } from "../../help"\nimport { n } from "./lib"\nit("x", () => { n(five) })\n` })
    const own = await ownCalls({ tsconfig, sources, work, functions: [fn({ key: "v:src/lib.ts#n", module: "src/lib.ts", name: "n", exported: true, params: [NUM] })] })
    expect(own.calls.get("v:src/lib.ts#n")).toEqual([[5]])
    expect(own.standIns).toEqual(["node:fs", "vitest"])
    expect(readdirSync(folder, { withFileTypes: true }).map((entry) => entry.name).sort()).toEqual(["app", "help.ts"])
  })

  it("no clock ends the recording: a late call is kept, a test that waits for ever loses nothing, and one that never rests is an error", { timeout: 120000 }, async () => {
    const late = await ownOf(`import { it } from "vitest"
import { n } from "./lib"
it("for ever", async () => { n(1); await new Promise(() => {}); n(2) })
it("late", async () => { await new Promise((done) => setTimeout(done, 6000)); n(3) })
`).own
    expect(late.calls.get("v:src/lib.ts#n")).toEqual([[1], [3]])
    await expect(ownOf(`import { it } from "vitest"\nimport { n } from "./lib"\nit("no rest", () => { n(1); setInterval(() => n(2), 50) })\n`, 3000).own).rejects.toThrow(/were not recorded/)
  })

  it("a test gets of Node's modules only those that compute: it writes no file, starts no program and cannot end the run", { timeout: 120000 }, async () => {
    const { sources, own } = ownOf(`import { it } from "vitest"
import { writeFileSync } from "node:fs"
import { execFileSync } from "child_process"
import { basename } from "path"
import { n } from "./lib"
it("x", async () => {
  writeFileSync(__dirname + "/written", "x")
  n(basename("a/b"))
  const fs = await import("node:fs/promises")
  await fs.writeFile(__dirname + "/written", "x")
  execFileSync("touch", [__dirname + "/written"])
  ;(process as never as { getBuiltinModule: (m: string) => typeof import("node:fs") }).getBuiltinModule("fs").writeFileSync(__dirname + "/written", "x")
  await fetch("http://127.0.0.1:9/")
  process.exit(0)
  n(__dirname)
})
`)
    const calls = (await own).calls.get("v:src/lib.ts#n")!
    expect(calls[0]).toEqual(["b"])
    // The last call gives the folder of the test's copy: nothing was written there.
    expect(calls).toHaveLength(2)
    expect(readdirSync(calls[1]![0] as string).filter((f) => f === "written")).toEqual([])
    expect(readdirSync(join(sources, "src"))).not.toContain("written")
  })

  it("that cannot be copied out of the tests are counted, by reason (T-P6-831)", { timeout: 120000 }, async () => {
    const { calls, lost } = await ownOf(`import { it } from "vitest"
import { make } from "a-package"
import { n } from "./lib"
it("x", () => {
  n(1)
  n(() => 1)
  n(Symbol("x"))
  n([{ of: new Map([["a", make("x")]]) }])
  let deep: unknown = 0
  for (let i = 0; i < 200_000; i++) deep = [deep]
  n(deep)
  const self: { self?: unknown } = {}
  self.self = self
  n(self)
})
`).own
    const [one, held] = calls.get("v:src/lib.ts#n")!.map(([x]) => x as { readonly self?: unknown })
    expect([one, held!.self === held, calls.get("v:src/lib.ts#n")!.length]).toEqual([1, true, 2])
    expect(lost).toEqual(new Map([["v:src/lib.ts#n", { "holds what cannot be copied, as a function or a symbol": 2, "holds a stand-in for a package that the recording does not load": 1, "deeper than 1,000 levels, or too large to be copied": 1 }]]))
  })

  it("whose copy is not exactly what the test gave are named, and a call that the copy holds exactly is not (T-P6-831)", { timeout: 120000 }, async () => {
    const { calls, inexact } = await ownOf(`import { it } from "vitest"
import { n } from "./lib"
class Box { a = 1 }
const all: Record<string, unknown> = {
  failure: Object.assign(new Error("e"), { code: 3 }),
  box: new Box(),
  bare: Object.assign(Object.create(null), { a: 2 }),
  symbol: { a: 3, [Symbol("k")]: 1 },
  hidden: Object.defineProperty({ a: 4 }, "h", { value: 1, enumerable: false }),
  getter: { get a() { return 5 } },
  frozen: Object.freeze({ a: 6 }),
  named: Object.assign(new Map([[1, 2]]), { more: 1 }),
  within: new Map([["k", new Set([[new Box()]])]]),
  plain: { a: 7, b: [1, , { c: undefined }], d: new Date(0), e: new Map([["k", new Set([1n])]]), f: new Uint8Array(2), g: Object("s") },
  listed: Object.assign([1], { extra: 1 }),
  readOnly: Object.defineProperty({ a: 8 }, "r", { value: 1, enumerable: true, configurable: true }),
  kept: Object.defineProperty({ a: 8 }, "r", { value: 2, enumerable: true, writable: true }),
  fixed: Object.defineProperty([8], "length", { writable: false }),
  frozenMap: Object.freeze(new Map([[3, 4]])),
  typed: Object.assign(new Uint8Array(2), { more: 1 }),
  boxed: Object.assign(Object("s"), { more: 1 }),
  part: new Uint8Array(new ArrayBuffer(8), 2, 2),
  seen: new DataView(new ArrayBuffer(8), 2),
}
it("x", () => {
  for (const [name, x] of Object.entries(all)) n(name, x)
  n("both", new Box())
  n("both", { a: 1 })
  n("again", { a: 1 })
  n("again", new Box())
})
`).own
    const named = calls.get("v:src/lib.ts#n")!
    expect(named).toHaveLength(21)
    expect(named.filter((args) => !inexact.has(args)).map((args) => (args[0] as string))).toEqual(["plain", "listed", "both", "again"])
  })

  it("differ by a half of a pair that stands alone, and by what caused an error (T-P6-831)", { timeout: 120000 }, async () => {
    const { calls } = await ownOf(`import { it } from "vitest"
import { n } from "./lib"
const all: unknown[] = ["\\ud800", "\\ud801", "\\ufffd", { "\\ud800": 1 }, { "\\ud801": 1 }, new Error("e"), new Error("e", { cause: undefined }), new Error("e", { cause: 1 }), new Error("e", { cause: 2 })]
it("x", () => { for (const x of [...all, ...all]) n(x) })
`).own
    expect(calls.get("v:src/lib.ts#n")).toHaveLength(9)
  })

  it("are taken down to 1,000 levels, wherever Node's own copy ends (T-P6-831)", { timeout: 120000 }, async () => {
    const { calls, lost } = await ownOf(`import { it } from "vitest"
import { n } from "./lib"
const chain = (levels: number): unknown => { let x: unknown = null; for (let i = 0; i < levels; i++) x = { _tag: "Not", of: x }; return x }
it("x", () => { for (const levels of [999, 1000, 2000]) { n(chain(levels - 1)); n(new Map([[1, chain(levels - 1)]])) } })
`).own
    expect(calls.get("v:src/lib.ts#n")).toHaveLength(3)
    expect(lost.get("v:src/lib.ts#n")).toEqual({ "deeper than 1,000 levels, or too large to be copied": 3 })
  })

  it("are told apart by their values, and not by how the engine holds them (T-P6-831)", { timeout: 120000 }, async () => {
    const { calls } = await ownOf(`import { it } from "vitest"
import { n } from "./lib"
it("x", () => {
  const mixed = [1.5, 2]
  n(2); n(mixed[1]); n(mixed.slice(1)); n([2])
  const shared = { a: 1 }
  const [holes, none]: unknown[][] = [[, 1], [undefined, 1]]
  for (const x of [0, -0, "0", 0n, null, undefined, "undefined", false, [], {}, [shared, shared], [{ a: 1 }, { a: 1 }], { a: 1, b: 2 }, { b: 2, a: 1 }, holes, none, ["a", "b"], ["ab"], new Map([[1, 2]]), new Set([1, 2]), new Date(1), new Date(2), /a/g, /a/u, new Uint8Array([1]), new Uint8Array([2]), new Int8Array([1]), Object(1), Object("1"), new Error("a"), new TypeError("a")]) { n(x); n(structuredClone(x)) }
})
`).own
    expect(calls.get("v:src/lib.ts#n")).toHaveLength(2 + 31)
  })

  it("of a function that is called often are the first 200 different ones, and the others are counted (T-P6-831)", { timeout: 120000 }, async () => {
    const { calls, lost } = await ownOf('import { it } from "vitest"\nimport { n } from "./lib"\nit("x", () => { for (let i = 0; i < 250; i++) { n(i); n(0) } })\n').own
    expect(calls.get("v:src/lib.ts#n")).toHaveLength(200)
    expect(lost.get("v:src/lib.ts#n")).toEqual({ "not looked at, after the first 200 different or 10,000 calls": 101 })
  })

  const WITH_EFFECT = `import { it } from "@effect/vitest"
import { Effect, Option } from "effect"
import { n } from "./lib"
it.effect("x", () => Effect.gen(function* () {
  yield* Effect.sleep("2 hours").pipe(Effect.forkScoped)
  n(yield* Effect.succeed(7))
  n(Option.some(below).value)
  yield* Effect.acquireRelease(Effect.void, () => Effect.sync(() => { n(9) }))
}))
it("y", () => { n(below + 1) })
it("z", async () => { n(below + 2) })
it.effect("fails", () => Effect.die("no"))
const below = 20
`
  it("that a test of effect makes are taken: what it returns is run, and no sleep waits (T-P6-831)", { timeout: 120000 }, async () => {
    const { calls, lost, unread, standIns, stopped } = await ownOf(WITH_EFFECT, 60_000, true).own
    expect([standIns, stopped]).toEqual([["@effect/vitest"], 1])
    expect([calls.get("v:src/lib.ts#n")!.flat().sort(), [...lost], unread]).toEqual([[20, 21, 22, 7, 9], [], []])
  })

  it("come from tests that Node gives no right to write, to start a program or a worker, or to open a connection (T-P6-831)", { timeout: 120000 }, async () => {
    // `import()` of text goes past the stand-ins, to the real modules.
    const { own } = ownOf(`import { it } from "vitest"
import { n } from "./lib"
declare const __filename: string
it("x", async () => {
  const tried = async (name: string, f: string, ...args: unknown[]) => {
    try {
      const real = await eval("import(name)")
      real[f](...args)
      n(name + " done")
    } catch (e) { n(name + " " + (e as { code?: string }).code) }
  }
  await tried("node:fs", "readFileSync", __filename)
  await tried("node:fs", "writeFileSync", __filename + ".written", "x")
  await tried("node:child_process", "execFileSync", "true")
})
`)
    expect((await own).calls.get("v:src/lib.ts#n")).toEqual([["node:fs done"], ["node:fs ERR_ACCESS_DENIED"], ["node:child_process ERR_ACCESS_DENIED"]])
  })

  it("that a module makes of its own constants are taken too (T-P6-831)", { timeout: 120000 }, async () => {
    const [sources, work] = [fresh(), fresh()]
    const tsconfig = projectIn(sources, {
      "lib.ts": "const inner = (n: number): number => n + 1\nexport const outer = (n: number): number => inner(n * 2)\nexport const through = (n: number): number => outer(n)\n",
      "lib.test.ts": 'import { it } from "vitest"\nimport { through } from "./lib"\nit("x", () => { through(4) })\n',
    })
    const names = ["inner", "outer", "through"]
    const { calls } = await ownCalls({ tsconfig, sources, work, functions: names.map((name) => fn({ key: name, module: "src/lib.ts", name, exported: name !== "inner", params: [NUM] })) })
    expect(names.map((name) => calls.get(name))).toEqual([[[8]], [[4]], [[4]]])
  })

  it("a record that holds itself ends no run: it is left out and told, and the other calls are compared (T-P6-831)", { timeout: 600000 }, async () => {
    const r = await compare(projectIn(fresh(), {
      "lib.ts": "export interface Tree { readonly v: number; readonly below: readonly Tree[] }\nexport const kids = (t: Tree): readonly Tree[] => t.below\nexport const twice = (f: (n: number) => number): number => f(f(1))\n",
      "lib.test.ts": `import { it } from "vitest"
import { kids, twice, type Tree } from "./lib"
it("x", () => {
  const below: Tree[] = []
  const loop: Tree = { v: 1, below }
  below.push(loop)
  kids(loop)
  kids({ v: 1234.5, below: [] })
  twice((n) => n + 1)
})
`,
    }))
    expect(r.trouble).toEqual([])
    expect(of(r, "kids")).toMatchObject({ verdict: "equal", own: { cases: 1, returned: 1, left: { "a value holds itself": 1 } } })
    expect(of(r, "twice")!.own).toEqual({ cases: 0, returned: 0, left: { "holds what cannot be copied, as a function or a symbol": 1 } })
  })

  it("are cases of the comparison, but for one that the type does not hold, and a mistake that only they meet is found", { timeout: 600000 }, async () => {
    const text = "x".repeat(41)
    const tsconfig = projectIn(fresh(), {
      "lib.ts": "export const seconds = (offset: string): number => (offset.length === 41 ? 9 : 0)\n",
      "lib.test.ts": `import { it } from "vitest"\nimport { seconds } from "./lib"\nit("x", () => { seconds("${text}"); seconds("${text}"); seconds(1 as never) })\n`,
    })
    const r = await compare(tsconfig)
    // Neither the run that makes the private copy nor the one for the tests wrote into the project.
    expect(readdirSync(dirname(tsconfig), { withFileTypes: true }).map((entry) => entry.name).sort()).toEqual(["src", "tsconfig.json"])
    expect([r.trouble, r.tests]).toEqual([[], { files: 1, unread: [], standIns: ["vitest"], stopped: 0 }])
    expect(of(r, "seconds")).toMatchObject({ verdict: "equal", cases: 101, returned: 101, own: { cases: 1, returned: 1, left: { "not of the parameters' types": 1 } } })
    const wrong = of(await compare(tsconfig, withMistake("TsLeanProject/Src/Lib.lean", "(TsLean.JsNum.int 9)", "(TsLean.JsNum.int 8)")), "seconds")
    expect(wrong).toMatchObject({ verdict: "different", differing: 1, own: { cases: 1, returned: 0 }, reason: `smallest input found: ["${text}"]` })
  })
})

describe("the private copy", () => {
  it("exports what the module keeps to itself, and leaves an export of the same name alone", async () => {
    const dir = fresh()
    const file = join(dir, "a.js")
    writeFileSync(join(dir, "package.json"), '{"type":"commonjs"}')
    // `export { other as f }` beside a function `f` that is not exported.
    writeFileSync(file, 'const f = () => "inner"\nconst other = () => "other"\nexports.f = other\nclass C { m() { return "member" } }\n')
    const [inner, shown, member] = exportInner([
      fn({ modulePath: join(dir, "a.ts") }),
      fn({ key: "v:a.ts#g", name: "g", exported: true, modulePath: join(dir, "a.ts") }),
      fn({ key: "v:a.ts#C.m", name: "C.m", exported: true, modulePath: join(dir, "a.ts") }),
    ]) as [DrtFunction, DrtFunction, DrtFunction]
    const loaded = ((await import(file)) as { default: Record<string, () => string> }).default
    expect(inner).toMatchObject({ exported: true, exportName: innerName("a.ts", "f"), modulePath: file })
    expect(loaded[inner.exportName!]!()).toBe("inner")
    expect(loaded.f!()).toBe("other")
    expect(shown).toMatchObject({ exported: true, modulePath: file })
    expect(shown.exportName).toBeUndefined()
    // The run finds a member by the export that is its class: the copy gives the class a name, whatever the module exports it as.
    expect(member).toMatchObject({ exported: true, name: "C.m", exportName: `${innerName("a.ts", "C")}.m` })
    const C = (loaded as unknown as Record<string, new () => { m(): string }>)[innerName("a.ts", "C")]!
    expect(new C().m()).toBe("member")
  })
})

describe("the verdict", () => {
  const ran = (over: object) => ({ key: "v:a.ts#f", seed: 1, cases: 4, distinctInputs: 4, ok: 0, throw: 0, outOfModel: 0, outside: {}, outOfModelRatio: 0, divergences: 0, harness: 0, ...over }) as DrtReport["functions"][number]
  const verdict = (f: object | null, notRun: DrtReport["notRun"] = []) => verdictsOf([fn({})], { functions: f === null ? [] : [ran(f)], notRun, divergences: [] })[0]

  it.each([
    ["one equal case", { ok: 1, outside: { "none:external": 3 } }, "equal"],
    ["no case with a value, and both sides threw the same", { throw: 1, outside: { "none:external": 3 } }, "threw"],
    ["one case with a value among those that threw", { ok: 1, throw: 3 }, "equal"],
    ["no case inside the model", { outside: { "none:external": 4 } }, "outside"],
    ["one case that differs among equal ones", { ok: 3, divergences: 1 }, "different"],
  ])("%s", (_, f, expected) => {
    expect(verdict(f)?.verdict).toBe(expected)
  })

  it("what did not run has the reason of the run, and never no reason", () => {
    expect(verdict(null, [{ key: "v:a.ts#f", exported: true, reason: "no oracle: a regular expression" }])).toMatchObject({ verdict: "not-run", cases: 0, reason: "no oracle: a regular expression" })
    expect(verdict(null)).toMatchObject({ verdict: "not-run", reason: "the run says nothing of it" })
  })

  it("what is no verdict on one value is named, and a sound run names nothing", () => {
    const report = (over: object) => ({ verdict: "pass", harness: [], divergences: [], functions: [], totals: { flaky: 0 }, ...over }) as unknown as DrtReport
    expect(troubleOf(report({}))).toEqual([])
    const failed = (key: string, detail: string) => ({ key, detail })
    expect(troubleOf(report({ verdict: "fail", harness: [failed("v:a.ts#f", "no export"), failed("v:a.ts#g", "x"), failed("v:a.ts#f", "later")] }))).toEqual(["v:a.ts#f: the harness failed in 2 case(s), first: no export", "v:a.ts#g: the harness failed in 1 case(s), first: x"])
    expect(troubleOf(report({ verdict: "fail", totals: { flaky: 2 } }))).toEqual(["2 difference(s) that a second run did not show"])
    // A value that differs has its own verdict. A run that failed and says nowhere why is told all the same.
    expect(troubleOf(report({ verdict: "fail", functions: [ran({ divergences: 1 })] }))).toEqual([])
    expect(troubleOf(report({ verdict: "fail", functions: [ran({ ok: 4 })] }))).toEqual(["the run failed, and says of no value why"])
  })
})
