import { spawn } from "node:child_process"
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, expect, it } from "vitest"
import { runCommand } from "./support/run-command.mjs"
import { builtIn } from "./support/shared-lean.mjs"

/** T-P6-760: a row that built in the Lean folder of the worktree was red, because it waited there for another build in its own time limit. */
const REPO = path.resolve(import.meta.dirname, "..")

const dirs: string[] = []
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
/** A Lean folder with a library `Quick`, and `Slow`, whose build takes 40 s. */
function workspace(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "shared-lean-"))
  dirs.push(dir)
  cpSync(path.join(REPO, "lean-toolchain"), path.join(dir, "lean-toolchain"))
  writeFileSync(path.join(dir, "lakefile.toml"), 'name = "w"\n[[lean_lib]]\nname = "Quick"\n[[lean_lib]]\nname = "Slow"\n[[lean_lib]]\nname = "Broken"\n')
  writeFileSync(path.join(dir, "Quick.lean"), "def quick := 1\n")
  writeFileSync(path.join(dir, "Slow.lean"), "#eval IO.sleep 40000\n")
  writeFileSync(path.join(dir, "Broken.lean"), "def broken : Nat := missing\n")
  return dir
}

it("a build of somebody else that takes longer than the limit of a row costs the row nothing, and does without `sharedLean`", () => {
  const run = (head: string) => {
    const lean = workspace()
    const dir = mkdtempSync(path.join(os.tmpdir(), "shared-lean-rows-"))
    dirs.push(dir)
    symlinkSync(path.join(REPO, "node_modules"), path.join(dir, "node_modules"))
    mkdirSync(path.join(dir, "tests"))
    writeFileSync(path.join(dir, "package.json"), '{ "type": "module" }\n')
    writeFileSync(path.join(dir, "vitest.config.ts"), 'export default { test: { pool: "forks", include: ["tests/*.test.ts"] } }\n')
    writeFileSync(path.join(dir, "tests/a.test.ts"), `import { spawn } from "node:child_process"
import { once } from "node:events"
import { expect, it } from "vitest"
import { processToolchain, resolveLake } from ${JSON.stringify(path.join(REPO, "packages/cli/src/lean/index.ts"))}
import { builtIn } from ${JSON.stringify(path.join(REPO, "tests/support/shared-lean.mjs"))}
const lean = ${JSON.stringify(lean)}
const other = spawn("flock", ["--no-fork", lean, "sh", "-c", "echo held; exec sleep 25"], { stdio: ["ignore", "pipe", "inherit"] })
await once(other.stdout, "data")
${head}
it("builds", async () => expect((await processToolchain(resolveLake()).buildAsync(lean, ["Quick"])).exit).toBe(0), 15_000)
`)
    const { code, stdout, stderr } = runCommand(process.execPath, [path.join(REPO, "node_modules/vitest/vitest.mjs"), "run"], { cwd: dir, env: process.env })
    return { code, said: stdout + stderr }
  }
  const before = run("void builtIn")
  expect(before.code, before.said).toBe(1)
  expect(before.said).toContain("Test timed out in 15000ms")
  const now = run('await builtIn(lean, ["Quick"], 15_000)')
  expect(now.code, now.said).toBe(0)
  expect(now.said).toContain(`shared-lean: Quick waits for another build in `)
}, 240_000)

it("a build that itself takes too long is red, and names the limit", async () => {
  await expect(builtIn(workspace(), ["Slow"], 10_000)).rejects.toThrow(/did not finish within 10000 ms .*build Slow/)
}, 60_000)

it("a target that is not there, or that does not compile, fails with what Lake says", async () => {
  const dir = workspace()
  await expect(builtIn(dir, ["Gone"], 60_000)).rejects.toThrow(/unknown target `Gone`/)
  await expect(builtIn(dir, ["Broken"], 60_000)).rejects.toThrow(/lake build Broken in .* ended with 1:\n.*missing/s)
}, 120_000)

it("files that wait together build one after the other, each with the whole limit for its own build", async () => {
  const dir = workspace()
  for (const name of ["One", "Two", "Three"]) writeFileSync(path.join(dir, `${name}.lean`), "#eval IO.sleep 8000\n")
  writeFileSync(path.join(dir, "lakefile.toml"), 'name = "w"\n' + ["One", "Two", "Three"].map((name) => `[[lean_lib]]\nname = "${name}"\n`).join(""))
  // Three builds of 8 s: the last one waits for more than its limit.
  await expect(Promise.all(["One", "Two", "Three"].map((name) => builtIn(dir, [name], 15_000)))).resolves.toHaveLength(3)
}, 120_000)

it("what is built waits for nobody", async () => {
  const dir = workspace()
  await builtIn(dir, ["Quick"], 60_000)
  const other = spawn("flock", ["--no-fork", dir, "sleep", "100"], { stdio: "ignore" })
  try {
    const began = Date.now()
    await builtIn(dir, ["Quick"], 60_000)
    expect(Date.now() - began).toBeLessThan(50_000)
  } finally {
    other.kill("SIGKILL")
  }
}, 120_000)
