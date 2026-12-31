import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { startCheckersWith } from "../../front/src/tsapi.ts"
import { validateReport } from "../src/commands/verify.ts"
import type { LeanToolchain } from "../src/lean/index.ts"
import { DOUBLE, REPO, exists, removeScratch, runCli, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"

// T-P6-578: who wrote an annotation takes a `pass` for a word about it. So one that is not read is named, and the run does not pass.
// That it does not pass beside proofs that are all PROVEN stands in verify-project.test.ts, with the real Lean.

removeScratch()

const toolchain: LeanToolchain = { id: "recorded:none", build: () => ({ exit: 1, diagnostics: [], lines: [] }), elaborate: () => ({ exit: 1, diagnostics: [], lines: [] }), inspect: () => ({ exit: 1, diagnostics: [], lines: [], report: null }), version: () => "" }
const good = "//@ ensures __result === n\nexport function same(n: number): number {\n  return n\n}\n"

async function verified(source: string, gate: readonly string[] = []): Promise<{ readonly code: number; readonly stdout: string; readonly report: Report; readonly workspace: string }> {
  const [project, out] = [tsProject({ "index.ts": source }), tempDir("tsl-unread-")]
  const run = await verifyInProcess([...gate, "--root", REPO, "--project", join(project, "tsconfig.json"), "--workspace", join(out, "ws"), "--report", join(out, "r.json")], toolchain)
  const report = jsonFrom<Report>(run, join(out, "r.json"))
  expect(validateReport(report)).toEqual([])
  return { ...run, report, workspace: join(out, "ws") }
}

describe("verify of a program with an annotation that is not read", () => {
  it.each([
    ["does not parse", `//@ ensures __result >\n${DOUBLE}`, "index.ts:1:13: TSL-E260 Malformed spec annotation on `double`: `__result >` does not parse"],
    ["has a misspelled keyword", `//@ ensure __result > 0\n${DOUBLE}`, "index.ts:1:1: TSL-E260 Malformed spec annotation: `//@ ensure __result > 0`"],
    ["does not type-check", `//@ ensures __result > "a"\n${DOUBLE}`, "index.ts:1:13: TSL-E262 Spec annotation on `double` does not type-check"],
    ["is refused", `//@ requires Date.now() > n\n${DOUBLE}`, "index.ts:1:14: TSL-E262 Spec annotation on `double` is refused"],
    ["names no parameter", `//@ exact q\n${DOUBLE}`, "index.ts:1:11: TSL-E262 `//@ exact q` on `double` names no parameter"],
    ["stands above a declaration that is refused", "//@ ensures true\nexport const re = /(?<=a)b/\n", "index.ts:1:1: TSL-E261 Spec annotation is not attached to an extracted function: `re`"],
    ["stands above a type", `${DOUBLE}//@ ensures __result > 0\nexport type A = number\n`, "index.ts:4:1: TSL-E261 Spec annotation is not attached to a function"],
    ["has a reserved name beside it", "//@ ensures __result > 0\nexport function r(__result: number): number {\n  return __result\n}\n", "index.ts:1:1: TSL-E263 Spec annotation on `r`"],
    ["is one of two", `//@ requires n > 0\n//@ ensures __result >\n${DOUBLE}`, "index.ts:2:13: TSL-E260 Malformed spec annotation on `double`"],
  ])("one that %s is named in the output and in the report, and the step fails", async (_what, source, message) => {
    const { code, stdout, report } = await verified(source + good)
    expect(code).toBe(1)
    expect([report.verdict, report.steps[0]!.status]).toEqual(["fail", "fail"])
    // The one, and not that of `same`, which is read.
    expect(report.steps[0]!.failures.map((f) => f.message.slice(0, message.length))).toEqual([message])
    expect(report.steps[0]!.detail).toMatch(/; 1 `\/\/@` annotation\(s\) not read, and a function with one of them is taken without any of its annotations$/)
    expect(stdout).toContain(message)
    expect(stdout).toContain("verify: verdict fail")
  })

  it("with --gate too, and the steps after it still run", async () => {
    const { code, stdout, report } = await verified(`//@ ensures __result >\n${DOUBLE}`, ["--gate"])
    expect(code).toBe(1)
    expect(stdout).toContain("index.ts:1:13: TSL-E260 ")
    expect(report.steps.map((s) => s.status)).toEqual(["fail", "pass", "fail", "skipped", "skipped"])
  })

  it("annotations that are read leave the step at pass", async () => {
    const { report } = await verified(good)
    expect(report.steps[0]).toMatchObject({ status: "pass", failures: [], detail: expect.not.stringContaining("not read") })
  })

  it("a contract in the words of a comment is counted with its place, and fails nothing (T-P6-697)", async () => {
    const { report } = await verified(`${good}/** @requires n >= 1 */\n${DOUBLE}`)
    expect(report.steps[0]).toMatchObject({ status: "pass", failures: [], detail: expect.stringMatching(/; 1 comment\(s\) with the words of a contract, which is not read \(TSL-E264\): index\.ts:5$/) })
    const many = await verified(Array.from({ length: 6 }, (_, i) => `// @requires n >= ${String(i)}\nexport function f${String(i)}(n: number): number { return n }\n`).join(""))
    expect(many.report.steps[0]!.detail).toMatch(/; 6 comment\(s\) .*: index\.ts:1, index\.ts:3, index\.ts:5, index\.ts:7, index\.ts:9, …$/)
  })

  it("`extract` names both forms and those of a declaration file, and counts only the errors (T-P6-697)", () => {
    const project = tsProject({ "index.ts": `/** @requires n >= 1 */\n${DOUBLE}`, "d.d.ts": "//@ requires n >= 1\nexport declare function g(n: number): number\n" })
    const { stdout } = runCli(["extract", "-p", join(project, "tsconfig.json"), "--out", join(tempDir("tsl-unread-"), "tsir")])
    expect(stdout.split("\n").filter((line) => line.includes("TSL-E26")).map((line) => line.slice(0, line.indexOf(" ", line.indexOf("TSL-"))))).toEqual(["d.d.ts:1:1: TSL-E261", "index.ts:1:5: TSL-E264"])
    expect(stdout).toContain("0 refused, 1 error diagnostics")
  })

  it("an error of ts-lean while they are read is told as one of ts-lean (exit 4), and not of the annotation or the project", async () => {
    let started = 0
    startCheckersWith((_config, start) => {
      const api = start()
      if (++started < 2) return api
      return new Proxy(api, { get: (target, key) => {
        if (key === "updateSnapshot") throw new Error("a defect")
        const value = Reflect.get(target, key) as unknown
        return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value
      } })
    })
    try {
      const { code, stdout, report, workspace } = await verified(good)
      expect([started, code]).toEqual([2, 4])
      expect(report.steps[0]).toMatchObject({ status: "fail", detail: "ts-lean internal error: a defect", failures: [] })
      expect(stdout).not.toMatch(/TSL-E26|project refused:/)
      expect(exists(join(workspace, "tsir"))).toBe(false)
    } finally {
      startCheckersWith(undefined)
    }
  })
})
