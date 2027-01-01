/**
 * The study for gate 0 (tests/fixtures/gate0, T-P6-857) stays loadable: it lists its units, and each of its rows names a theorem, a declaration
 * and a set that are there. No check runs the study itself: T-P6-316 does.
 */
import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import * as rows from "./fixtures/gate0/rows.mjs"
import { notThere } from "./fixtures/gate0/rows-exist.mjs"

const STUDY = path.join(import.meta.dirname, "fixtures/gate0")
const open = { id: "G0-1", project: "t01-kind-of-a-record", theorem: "isList_never", decl: "v:index.ts#isList", words: /x/ }

describe("the study for gate 0", () => {
  it("lists each set of programs and each project once", () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(STUDY, "all.mjs"), "--list"], { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL" })
    expect(stderr).toBe("")
    expect(status).toBe(0)
    const units = stdout.trim().split("\n").map((line) => line.split(" ")[1])
    expect(new Set(units).size).toBe(units.length)
    const folders = [...readdirSync(STUDY).filter((name) => name.startsWith("programs")), ...readdirSync(path.join(STUDY, "theorems")), ...readdirSync(path.join(STUDY, "real"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `real-${e.name}`)]
    expect(folders.filter((name) => !units.includes(name))).toEqual([])
  })

  it("has rows of what is there only", () => {
    expect(rows.OPEN.length + rows.NAMED.length).toBeGreaterThan(0)
    expect(notThere(rows)).toEqual([])
  })

  it.each([
    ["a project", { OPEN: [{ ...open, project: "t00-none" }] }, ["theorems/t00-none: no theorem isList_never", "theorems/t00-none: no file for v:index.ts#isList"]],
    ["a theorem", { NAMED: [{ project: open.project, theorem: "isList", by: /x/ }] }, ["theorems/t01-kind-of-a-record: no theorem isList"]],
    ["a declaration", { REFUSED: [{ project: open.project, decl: "v:index.ts#isLis" }] }, ["theorems/t01-kind-of-a-record: index.ts has no isLis"]],
    ["a declaration without its kind", { REFUSED: [{ project: open.project, decl: "index.ts#isList" }] }, ["theorems/t01-kind-of-a-record: no file for index.ts#isList"]],
    ["a set of a value", { OPEN: [{ ...open, value: { set: "programs0", decl: "v:a.ts#f" } }] }, ["programs0: no file for v:a.ts#f"]],
    ["a proof file that is turned down", { TURNED_DOWN: { "t00-none": "why" } }, ["theorems/t00-none: no proof file"]],
    ["an exception", { EXCEPTIONS: [{ set: "programs3", decl: "v:f20-cls.ts#GONE", why: "" }] }, ["programs3: f20-cls.ts has no GONE"]],
  ])("says that %s is not there", (_, wrong, said) => {
    expect(notThere(wrong)).toEqual(said)
  })

  it("finds the types that a project names", () => {
    const named = readdirSync(path.join(STUDY, "theorems")).flatMap((project) => {
      const file = path.join(STUDY, "theorems", project, "tsconfig.json")
      const { compilerOptions }: { compilerOptions: { typeRoots?: string[] } } = JSON.parse(readFileSync(file, "utf8"))
      return (compilerOptions.typeRoots ?? []).map((root) => path.resolve(path.dirname(file), root))
    })
    expect(named.length).toBeGreaterThan(0)
    expect(named.filter((root) => !existsSync(root))).toEqual([])
  })

  it("has no file that vitest would take for a test", () => {
    expect(existsSync(path.join(STUDY, "programs/p001-neg-zero.spec.ts"))).toBe(true)
    expect(readdirSync(STUDY, { recursive: true, encoding: "utf8" }).filter((file) => !file.includes("node_modules") && file.endsWith(".test.ts"))).toEqual([])
  })
})
