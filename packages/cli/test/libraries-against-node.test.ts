// T-P6-314 (EL-COMP-009 §8.8): a foreign project is compared with Node, value by value. Real `tsc`, real Lean, a real library.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { DrtFunction, DrtReport } from "@ts-lean/drt"
import { compareProjectWithNode, exportInner, innerName, troubleOf, verdictsOf } from "../src/pipeline/against-node.ts"
import type { AgainstNodeOptions, ProjectAgainstNode } from "../src/pipeline/against-node.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import type { LeanToolchain } from "../src/lean/index.ts"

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
/** A project in `dir` with these files under `src/`; its tsconfig. */
const projectIn = (dir: string, files: Readonly<Record<string, string>>): string => {
  mkdirSync(join(dir, "src"), { recursive: true })
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, "src", name), text)
  const tsconfig = join(dir, "tsconfig.json")
  writeFileSync(tsconfig, JSON.stringify({ compilerOptions: { strict: true, target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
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
    expect(of(r, "compareNumber")).toMatchObject({ kind: "function", verdict: "equal", cases: 100 })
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

const fn = (over: Partial<DrtFunction>): DrtFunction => ({
  key: "v:a.ts#f", module: "a.ts", name: "f", kind: "function", exported: false, params: [], result: { k: "prim", name: "boolean" } as unknown as DrtFunction["result"], throws: null, refused: null,
  modulePath: "/nowhere/a.ts", mutatesParams: [], mutatesCaptures: false, async: false, ...over,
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
