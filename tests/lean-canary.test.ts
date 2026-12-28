import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { runCommand } from "./support/run-command.mjs"

/* T-P6-501: when `scripts/lean-canary.sh` is green although the library does not build. The script runs in a directory of its own, with stand-ins
 * for `elan` and `lake`; the build log has the lines that lake printed for v4.38.0-rc2 on 2026-12-28. */

const REPO = resolve(import.meta.dirname, "..")
const root = mkdtempSync(join(tmpdir(), "tsl-lean-canary-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
for (const dir of ["scripts", "lean", "bin"]) mkdirSync(join(root, dir))
cpSync(join(REPO, "scripts/lean-canary.sh"), join(root, "scripts/lean-canary.sh"))
writeFileSync(join(root, "lakefile.toml"), "")
writeFileSync(join(root, "bin/elan"), "#!/bin/sh\nexit 0\n", { mode: 0o755 })
writeFileSync(join(root, "bin/lake"), '#!/bin/sh\ncat "$LOG"\nexit "$LAKE_EXIT"\n', { mode: 0o755 })

const RC2 = "leanprover/lean4:v4.38.0-rc2"
const failed = (module: string, error: string): string => `✖ [23/63] Building ${module} (2.3s)
trace: .> lean ${module}
${error}
  (List.toByteArray ?m.76).data.toList
error: Lean exited with code 1
`
const STRING = failed("TsLean.String", "error: lean/TsLean/String.lean:153:60: Tactic `rewrite` failed: Did not find an occurrence of the pattern")
const END = "⚠ [57/63] Built TsLean.Lib.DateZone (1.8s)\nwarning: `if_pos` has been deprecated\nerror: build failed\n"

const KNOWN = readFileSync(join(REPO, "scripts/lean-canary-known.txt"), "utf8")
const canary = ({ log = STRING + END, toolchain = RC2, passes = false, known = KNOWN } = {}) => {
  writeFileSync(join(root, "log"), log)
  writeFileSync(join(root, "scripts/lean-canary-known.txt"), known)
  const env = { ...process.env, PATH: `${join(root, "bin")}:${process.env["PATH"]}`, LOG: join(root, "log"), LAKE_EXIT: passes ? "0" : "1" }
  const { code, stdout } = runCommand("sh", [join(root, "scripts/lean-canary.sh"), toolchain], { cwd: root, env })
  return { code, out: stdout }
}

/** The failure as it was when these rows were written: the file of the repository changes with the next candidate. */
const RECORDED = `task T-P6-502
toolchain ${RC2}
module TsLean.String
error lean/TsLean/String.lean: Tactic \`rewrite\` failed: Did not find an occurrence of the pattern
`

describe("the known failure of the Lean canary (T-P6-501)", () => {
  it("is green while exactly that fails, says which task it is, and shows the error", () => {
    const { code, out } = canary({ known: RECORDED })
    expect(out).toContain("canary: known failure, T-P6-502: ")
    expect(out).toContain("Did not find an occurrence of the pattern\n  (List.toByteArray ?m.76).data.toList\n")
    expect(out).not.toContain("if_pos")
    expect(code).toBe(0)
  })

  it("does not depend on the line of the error or the number of the module", () => {
    expect(canary({ known: RECORDED, log: STRING.replace("153:60", "160:4").replace("23/63", "24/70") + END }).code).toBe(0)
  })

  it.each([
    ["another version", { toolchain: "leanprover/lean4:v4.38.0-rc3" }, "> toolchain leanprover/lean4:v4.38.0-rc3"],
    ["one more module", { log: STRING + failed("TsLean.Loop", "error: lean/TsLean/Loop.lean:94:34: Application type mismatch: The argument") + END }, "> module TsLean.Loop"],
    ["another module", { log: failed("TsLean.Loop", "error: lean/TsLean/Loop.lean:94:34: Application type mismatch") + END }, "< module TsLean.String"],
    ["another error in the same module", { log: STRING.replace("Tactic `rewrite` failed", "Unknown identifier") + END }, "> error lean/TsLean/String.lean: Unknown identifier"],
    ["one more error in the same module", { log: STRING.replace("error: Lean", "error: lean/TsLean/String.lean:9:1: second\nerror: Lean") + END }, "> error lean/TsLean/String.lean: second"],
    ["a module that fails without an error of Lean", { log: "✖ [23/63] Building TsLean.String (2.3s)\nerror: Lean exited with code 137\n" }, "< error lean/TsLean/String.lean"],
    ["a build that says nothing", { log: "" }, "< module TsLean.String"],
  ])("is red for %s, and says what differs", (_, build, difference) => {
    const { code, out } = canary({ known: RECORDED, ...build })
    expect(out).toContain("canary: not the known failure")
    expect(out).toContain(difference)
    expect(code).toBe(1)
  })

  it("is red for a candidate that builds: the task can start", () => {
    const { code, out } = canary({ known: RECORDED, passes: true, log: "" })
    expect(out).toContain("canary: T-P6-502 can start")
    expect(code).toBe(1)
  })

  it("without a known failure a build is green and a failure red", () => {
    const known = "# none\n"
    expect(canary({ known, passes: true, log: "" }).code).toBe(0)
    expect(canary({ known }).code).toBe(1)
    expect(canary({ known: "", log: "" }).code).toBe(1)
  })

  it("the file of the repository names a task that is not done, or none", () => {
    const task = /^task (T-P6-\d+)$/m.exec(KNOWN)?.[1]
    if (task === undefined) return expect(KNOWN).not.toMatch(/^[^#\n]/m)
    const { code, stdout } = runCommand("git", ["grep", "-lE", `^id: ${task}$`, "--", ".plan/phases"], { cwd: REPO })
    expect(code).toBe(0)
    expect(readFileSync(join(REPO, stdout.trim()), "utf8")).not.toMatch(/^status: done$/m)
  })
})
