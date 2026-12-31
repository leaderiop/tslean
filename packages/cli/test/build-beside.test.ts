import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { settled } from "../src/lean/index.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { CLI, ENV, REPO, removeScratch, tempDir, testStore, tsProject } from "./support/verify-run.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/** T-P6-757: another build writes in `.lake/build` while `verify` reads it. A build of our own would do that to every test beside this one, so the
 * reads of `verify` answer as they would then, by a file that Node loads first; no compiled file is touched. */

const BUILT = join(REPO, ".lake/build")
const OLEAN = join(BUILT, "lib/lean/TsLean/Array.olean")

const existsSync = (path: string): boolean => statSync(path, { throwIfNoEntry: false }) !== undefined

const BESIDE = `
import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"
import { basename, dirname } from "node:path"
const { file, how, from = 1, to = 1, by } = JSON.parse(process.env.BESIDE)
const real = fs.readFileSync
let reads = 0
// Lake removes the files of a module before it builds it: they are not in the listing that the function "by" makes.
const list = fs.readdirSync
let lists = 0
Error.stackTraceLimit = 50
fs.readdirSync = (path, ...rest) => {
  const all = list(path, ...rest)
  if (how !== "away" || String(path) !== dirname(file) || !new Error().stack.includes("at " + by + " ")) return all
  lists += 1
  return lists < from || lists > to ? all : all.filter((entry) => !(file.endsWith(".olean") ? (entry.name ?? entry).startsWith(basename(file, ".olean") + ".") : (entry.name ?? entry) === basename(file)))
}
fs.readFileSync = (path, ...rest) => {
  if (how === "away" || typeof path !== "string" || !path.startsWith(file)) return real(path, ...rest)
  reads += 1
  if (reads < from || reads > to) return real(path, ...rest)
  if (how === "bug") throw new TypeError("nothing expects this")
  if (how === "ENOENT" || how === "EACCES") throw Object.assign(new Error(how + ": no reading of '" + path + "'"), { code: how, syscall: "open", path })
  const whole = real(path)
  if (how === "half") return whole.subarray(0, (whole.length >> 1) - reads)
  if (how === "other") return Uint8Array.from([...whole, 1])
  throw new Error(how)
}
syncBuiltinESMExports()
`

removeScratch()
describe("a build beside verify (T-P6-757)", { timeout: 900_000 }, () => {
  let dir: string
  let store: string
  let project: string
  let plain: string

  /** `verify` with a report and a digest of an earlier run at their paths, in a folder where nothing can be removed (`closed`), or with no store of
   * builds (`kept: false`): then the generated library is built outside the wall, and the builds behind it get a copy. */
  const verify = (beside: { readonly file?: string; readonly how?: string; readonly from?: number; readonly to?: number; readonly by?: string } = {}, { closed = false, kept = true } = {}) => {
    const out = tempDir("tsl-beside-out-")
    const [report, digest] = [join(out, "r.json"), join(out, "d.json")]
    for (const path of [report, digest]) writeFileSync(path, "of an earlier run")
    if (closed) chmodSync(out, 0o555)
    const env = { ...ENV, TSL_BUILD_STORE: kept ? "on" : "off", NODE_OPTIONS: `${ENV.NODE_OPTIONS ?? ""} --import=file://${join(dir, "beside.mjs")}`, BESIDE: JSON.stringify({ file: "/none", ...beside }) }
    const args = ["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "ws"), "--report", report, "--digest", digest, "--proofs", "P", "--proof-dir", join(dir, "proofs")]
    const { code, stdout, stderr } = runCommand(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", ...(kept ? [join(import.meta.dirname, "support/verify-in-store.ts"), store] : [CLI, "verify"]), ...args], { cwd: REPO, env, limitMs: 800_000 })
    chmodSync(out, 0o755)
    const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null)
    return { code, stdout, stderr, report: read(report), digest: read(digest) }
  }
  const none = { report: null, digest: null }
  const changes = `error: no result: ${BUILT} changes while it is read (${OLEAN}), so what was read does not fit together. Another build is probably writing there: start again when it has ended\n`

  beforeAll(() => {
    dir = tempDir("tsl-beside-")
    store = testStore("tsl-beside-store-")
    project = tsProject({ "src/a.ts": "export function next(n: number): number { return n + 1 }\n" })
    writeFileSync(join(dir, "beside.mjs"), BESIDE)
    mkdirSync(join(dir, "proofs"))
    writeFileSync(join(dir, "proofs/P.lean"), "import TsLeanProject\nnamespace P\ntheorem same : TsLeanProject.Src.A.next (ε := Empty) = TsLeanProject.Src.A.next := rfl\nend P\n")
    const first = verify()
    expect(first.code, `${first.stdout}${first.stderr}`).toBe(0)
    plain = first.report!
    expect(JSON.parse(plain).verdict).toBe("pass")
  }, 900_000)

  it.each(["ENOENT", "half"])("a compiled file that is gone or half written once (%s): the verdict is the one without it", (how) => {
    const { code, stderr, report } = verify({ file: OLEAN, how })
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" })
    expect(report).toBe(plain)
  })

  it.each(["ENOENT", "half"])("at each look (%s): it names the folder and the file, has no verdict, and leaves no report", (how) => {
    const { code, stderr, report, digest } = verify({ file: OLEAN, how, to: 1e9 })
    expect({ code, stderr, report, digest }).toEqual({ code: 5, stderr: changes, ...none })
  })

  it("the files of a module are away when the folder is listed: once is as if nothing was, at each look there is no verdict", () => {
    const once = verify({ file: OLEAN, how: "away", by: "pathsNow" })
    expect({ code: once.code, stderr: once.stderr }).toEqual({ code: 0, stderr: "" })
    expect(once.report).toBe(plain)
    const { code, stderr, report, digest } = verify({ file: OLEAN, how: "away", by: "pathsNow", to: 1e9 })
    expect({ code, stderr, report, digest }).toEqual({ code: 5, stderr: changes, ...none })
  })

  it.each([["the files of a module", "olean"], ["the trace of a module, which Lake writes last,", "trace"]])("%s of the generated library are away when it is copied, and there again at both marks: no verdict", (_, ending) => {
    const { code, stderr, report, digest } = verify({ file: join(dir, `ws/.lake/build/lib/lean/TsLeanProject/Shapes.${ending}`), how: "away", by: "regularFiles" }, { kept: false })
    expect({ code, report, digest }).toEqual({ code: 5, ...none })
    expect(stderr).toMatch(/^error: no result: \S+ changes while it is read \(\S+Shapes\.\w+\), .*\n$/)
  })

  it("the same with nothing away: nothing that verify writes there itself counts as one that was", () => {
    const { code, stderr, report } = verify({}, { kept: false })
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" })
    expect(JSON.parse(report!).verdict).toBe("pass")
  })

  it("a report in a folder where nothing can be removed is written as before", () => {
    const { code, stderr, report, digest } = verify({}, { closed: true })
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" })
    expect(report).toBe(plain)
    expect(digest).not.toBe("of an earlier run")
  })

  it("a compiled file that is another one when all is read: no verdict, whatever the steps said", () => {
    const { code, stderr, report, digest } = verify({ file: OLEAN, how: "other", from: 2, to: 1e9 })
    expect({ code, stderr, report, digest }).toEqual({ code: 5, stderr: changes, ...none })
  })

  it("the marks before and after the build of the proof library look again too", () => {
    // Its first reader is the mark: the build of the library is copied from elsewhere.
    const file = join(dir, "ws/.lake/build/lib/lean/TsLeanProject/Shapes.olean")
    const once = verify({ file, how: "ENOENT" })
    expect({ code: once.code, stderr: once.stderr }).toEqual({ code: 0, stderr: "" })
    expect(once.report).toBe(plain)
    const always = verify({ file, how: "ENOENT", to: 1e9 })
    expect({ code: always.code, report: always.report }).toEqual({ code: 5, report: null })
    expect(always.stderr).toMatch(/^error: no result: \S+ changes while it is read \(\S+Shapes\.olean\), .*\n$/)
  })

  it("a missing Lean removes the report of an earlier run, a usage error does not", () => {
    const out = tempDir("tsl-beside-out-")
    const [report, digest] = [join(out, "r.json"), join(out, "d.json")]
    const said = (more: readonly string[], env: Record<string, string>) => {
      for (const path of [report, digest]) writeFileSync(path, "of an earlier run")
      const { code } = runCommand(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", CLI, "verify", "--project", join(project, "tsconfig.json"), "--report", report, "--digest", digest, ...more], { cwd: REPO, env: { ...ENV, ...env } })
      return { code, left: [report, digest].map((path) => existsSync(path)) }
    }
    expect(said([], { TSL_LAKE: join(out, "no-lake") })).toEqual({ code: 2, left: [false, false] })
    expect(said(["--no-such-flag"], {})).toEqual({ code: 2, left: [true, true] })
    // Found out after Lean was asked.
    expect(said(["--namespace", "not a name"], {})).toEqual({ code: 2, left: [true, true] })
  })

  it("an old report that cannot be removed is emptied, and one that cannot be emptied either is said", () => {
    const out = tempDir("tsl-beside-out-")
    const report = join(out, "r.json")
    const noLean = (path: string) => {
      const { code, stderr } = runCommand(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", CLI, "verify", "--project", join(project, "tsconfig.json"), "--report", path], { cwd: REPO, env: { ...ENV, TSL_LAKE: join(out, "no-lake") } })
      return { code, stderr }
    }
    writeFileSync(report, "of an earlier run")
    chmodSync(out, 0o555)
    try {
      expect(noLean(report).code).toBe(2)
      expect(readFileSync(report, "utf8")).toBe("")
      writeFileSync(report, "of an earlier run")
      chmodSync(report, 0o444)
      const { code, stderr } = noLean(report)
      expect(code).toBe(5)
      expect(stderr).toContain(`error: no result: what an earlier run wrote is still at ${report}, for it can be neither removed nor emptied: EACCES`)
      expect(readFileSync(report, "utf8")).toBe("of an earlier run")
    } finally {
      chmodSync(out, 0o755)
    }
    // Regular files lie there too; only what leads elsewhere is left alone.
    if (!existsSync("/dev/shm")) return
    const shared = mkdtempSync("/dev/shm/tsl-beside-")
    try {
      writeFileSync(join(shared, "r.json"), "of an earlier run")
      expect(noLean(join(shared, "r.json")).code).toBe(2)
      expect(existsSync(join(shared, "r.json"))).toBe(false)
    } finally {
      rmSync(shared, { recursive: true, force: true })
    }
  })

  it("a compiled file of the generated library that is another one after the proofs were built: only the marks see it, and there is no verdict", () => {
    const file = join(dir, "ws/.lake/build/lib/lean/TsLeanProject/Shapes.olean")
    const { code, stderr, report, digest } = verify({ file, how: "other", from: 2, to: 1e9 })
    expect({ code, report, digest }).toEqual({ code: 5, ...none })
    expect(stderr).toMatch(/^error: no result: \S+ changes while it is read \(\S+Shapes\.olean\), .*\n$/)
  })

  it("another error of the system is no result, and one of ts-lean is called that: never the exit code of a verdict", () => {
    const system = verify({ file: OLEAN, how: "EACCES" })
    expect(system).toMatchObject({ code: 5, stderr: `error: no result: EACCES: no reading of '${OLEAN}'\n`, ...none })
    const bug = verify({ file: OLEAN, how: "bug" })
    expect(bug).toMatchObject({ code: 4, ...none })
    expect(bug.stderr).toMatch(/^TypeError: nothing expects this\n {4}at [^]*\nts-lean internal error: TypeError: nothing expects this\n$/)
  })
})

it("a look that never fits: the same misfit twice is damage and is handed on, another one each time is a folder that changes", () => {
  let looks = 0
  const of = (mark: () => string) => settled("folder", () => ++looks, () => [{ file: "a.olean", mark: mark() }])
  expect(of(() => "the same")).toBe(6)
  expect(() => of(() => String(looks))).toThrow("folder changes while it is read (a.olean)")
  expect(looks).toBe(12)
}, 60_000)
