import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { runCommand } from "./support/run-command.mjs"

/* T-P6-501: when `scripts/lean-canary.sh` is green although the library does not build. The script runs in a directory of its own, with stand-ins
 * for `elan` and `lake`; the log has the form of the one that lake wrote for v4.38.0-rc2 on 2026-12-28. The same for TypeScript: ts-canary.test.ts. */

const REPO = resolve(import.meta.dirname, "..")
const root = mkdtempSync(join(tmpdir(), "tsl-lean-canary-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
for (const dir of ["scripts/lib", "lean", "bin"]) mkdirSync(join(root, dir), { recursive: true })
for (const script of ["lean-canary.sh", "canary-known.mjs", "lib/handed-over.mjs"]) cpSync(join(REPO, "scripts", script), join(root, "scripts", script))
writeFileSync(join(root, "lakefile.toml"), "")
writeFileSync(join(root, "bin/elan"), "#!/bin/sh\nexit 0\n", { mode: 0o755 })
writeFileSync(join(root, "bin/lake"), '#!/bin/sh\necho "$*" > "$LOG.asked"\ncat "$LOG"\nexit "$LAKE_EXIT"\n', { mode: 0o755 })

const RC2 = "leanprover/lean4:v4.38.0-rc2"
const failed = (module: string, ...errors: string[]): string => `✖ [23/63] Building ${module} (2.3s)\ntrace: .> lean ${module}\n${errors.join("\n")}\n`
const REWRITE = `error: lean/TsLean/String.lean:153:60: Tactic \`rewrite\` failed: Did not find an occurrence of the pattern
  (List.toByteArray ?m.76).data.toList
in the target expression
  units s = out

s : String
⊢ units s = out`
const END = "⚠ [57/63] Built TsLean.Lib.DateZone (1.8s)\nwarning: lean/TsLean/Lib/DateZone.lean:143:14: `if_pos` has been deprecated\nerror: build failed\n"
const LOOP = "error: lean/TsLean/Loop.lean:94:34: Application type mismatch: The argument\n  s"

const RECORDED = `# a comment
task T-P6-7
candidate ${RC2}
ended 1
module TsLean.String
error lean/TsLean/String.lean: Tactic \`rewrite\` failed: Did not find an occurrence of the pattern
|   (List.toByteArray ?m).data.toList
| in the target expression
|   units s = out
| s : String
| ⊢ units s = out
`
const canary = ({ log = failed("TsLean.String", REWRITE) + END, toolchain = RC2, exit = 1, known = RECORDED } = {}) => {
  writeFileSync(join(root, "log"), log)
  writeFileSync(join(root, "scripts/lean-canary-known.txt"), known)
  const env = { ...process.env, PATH: `${join(root, "bin")}:${process.env["PATH"]}`, LOG: join(root, "log"), LAKE_EXIT: String(exit) }
  const { code, stdout } = runCommand("sh", [join(root, "scripts/lean-canary.sh"), toolchain], { cwd: root, env })
  return { code, out: stdout }
}

describe("the known failure of the Lean canary (T-P6-501)", () => {
  it("is green while exactly that fails, says which task it is, and shows the error", () => {
    const { code, out } = canary()
    expect(out).toContain("lean-canary: known failure, T-P6-7: exactly what scripts/lean-canary-known.txt names\n")
    expect(out).toContain("Did not find an occurrence of the pattern\n  (List.toByteArray ?m.76).data.toList\n")
    expect(out).not.toContain("if_pos")
    expect(code).toBe(0)
  })

  it("does not depend on the place of the error, the number of the module, or a metavariable", () => {
    expect(canary({ log: failed("TsLean.String", REWRITE.replace("153:60", "160:4").replace("?m.76", "?m.81")).replace("23/63", "24/70") + END }).code).toBe(0)
  })

  it("does not depend on which of two modules lake builds first", () => {
    const known = `${RECORDED.replace("module TsLean.String\n", "module TsLean.Loop\nmodule TsLean.String\nerror lean/TsLean/Loop.lean: Application type mismatch: The argument\n|   s\n")}`
    const [string, loop] = [failed("TsLean.String", REWRITE), failed("TsLean.Loop", LOOP)]
    expect(canary({ known, log: string + loop + END }).code).toBe(0)
    expect(canary({ known, log: loop + string + END }).code).toBe(0)
  })

  it.each([
    ["a second error of the same kind in the same file", { log: failed("TsLean.String", REWRITE, REWRITE.replace("153:60", "201:6")) + END }],
    ["another theorem that fails in the place of the known one", { log: failed("TsLean.String", REWRITE.replaceAll("units s", "bytes s")) + END }],
    ["a crash beside the known error", { log: failed("TsLean.String", REWRITE) + failed("TsLean.Loop", "error: Lean exited with code 137") + END }],
    ["a crash of the module that is known to fail", { log: failed("TsLean.String", REWRITE, "error: Lean exited with code 139") + END }],
    ["a full disk beside the known error", { log: failed("TsLean.String", REWRITE) + "error: could not write TsLean/Loop.olean: No space left on device\n" + END }],
    ["a lake that was killed", { exit: 137 }],
    ["another version", { toolchain: "leanprover/lean4:v4.38.0-rc3" }],
    ["one more module", { log: failed("TsLean.String", REWRITE) + failed("TsLean.Loop", LOOP) + END }],
    ["another module", { log: failed("TsLean.Loop", LOOP) + END }],
    ["another error in the same module", { log: failed("TsLean.String", REWRITE.replace("Tactic `rewrite` failed", "Unknown identifier")) + END }],
    ["a build that says nothing", { log: "" }],
  ])("is red for %s", (_, build) => {
    const { code, out } = canary(build)
    expect(out).toContain("lean-canary: not the known failure. scripts/lean-canary-known.txt names:\n  task T-P6-7\n")
    expect(code).toBe(1)
  })

  it("is red for a candidate that builds: the task can start", () => {
    const { code, out } = canary({ exit: 0, log: "" })
    expect(out).toContain(`lean-canary: T-P6-7 can start: ${RC2} passes`)
    expect(code).toBe(1)
  })

  it("asks lake for the library, its examples and its tests", () => {
    canary()
    expect(readFileSync(join(root, "log.asked"), "utf8")).toBe("build TsLean TsLean.Examples TsLean.Tests\n")
  })

  it("without a known failure a build is green and a failure red", () => {
    expect(canary({ known: "# none\n", exit: 0, log: "" }).code).toBe(0)
    expect(canary({ known: "# none\n" }).code).toBe(1)
    expect(canary({ known: "", log: "" }).code).toBe(1)
  })

  it.each(["lean", "ts"])("the file of %s in the repository names a task that is not done, or nothing", (kind) => {
    const known = readFileSync(join(REPO, `scripts/${kind}-canary-known.txt`), "utf8")
    const task = /^task (T-P6-\d+)$/m.exec(known)?.[1]
    if (task === undefined) return expect(known).not.toMatch(/^[^#\n]/m)
    const { code, stdout } = runCommand("git", ["grep", "-lE", `^id: ${task}$`, "--", ".plan/phases"], { cwd: REPO })
    expect(code).toBe(0)
    expect(readFileSync(join(REPO, stdout.trim()), "utf8")).not.toMatch(/^status: done$/m)
  })
})
