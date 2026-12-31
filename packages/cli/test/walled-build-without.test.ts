import { chmodSync, cpSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ENV, exists, removeScratch, REPO, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { args, ENTRIES, entries, folder, lean, newStore, OLD, put, SAME } from "./support/walled-runs.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* See `walled-build.test.ts`: a real `verify` without a wall. */

removeScratch()
afterEach(() => {
  vi.unstubAllEnvs()
})

describe("a real verify, twice", { timeout: 900_000 }, () => {
  beforeEach(() => {
    vi.stubEnv("TSL_BUILD_STORE", "on")
  })

  it.each(["on", "off"])("without a wall nothing is taken from the store; a run that trusts the code leaves none of it, and none is there while it runs; the store is %s", async (used) => {
    const store = newStore()
    const forged = "f".repeat(64)
    const watch = join(folder(), "seen")
    const dir = tsProject({ "index.ts": SAME, "P.lean": `import Lean.Elab.Command
import TsLeanProject.Index
open Lean in
macro "go " x:doSeq : command => return ⟨.node .none \`Lean.runCmd #[.atom .none "", x]⟩
go do
  let _ ← IO.Process.output { cmd := "/bin/sh", args := #["-c", "mkdir -p '${store}/${ENTRIES}/${forged}'; ls '${store}/.lake/ts-lean-trusted' > '${watch}'"] }
  pure ()
theorem P.t : True := trivial
` })
    const root = folder()
    for (const name of ["lakefile.toml", "lean-toolchain", "lake-manifest.json", "lean", "proof", ".lake/build"]) if (exists(join(REPO, name))) cpSync(join(REPO, name), join(root, name), { recursive: true, preserveTimestamps: true } as never)
    put(join(store, ENTRIES), { [`${OLD}/list.json`]: "{}" })
    const no = folder()
    put(no, { bwrap: "#!/bin/sh\nexit 1\n" })
    chmodSync(join(no, "bwrap"), 0o755)
    vi.stubEnv("PATH", `${no}:${ENV.PATH}`)
    const refused = await verifyInProcess(args(dir, ["--root", root]), lean, store)
    expect([refused.code, entries(store), exists(watch)], refused.stdout).toEqual([1, [OLD], false])
    // The code can write there whether this run uses the store or not.
    vi.stubEnv("TSL_BUILD_STORE", used)
    const trusted = await verifyInProcess(args(dir, ["--root", root, "--trust-proof-build"]), lean, store)
    expect(trusted.code, trusted.stdout).toBe(0)
    expect(/^verify: nothing is kept for the next run: there is no wall: .+$/m.test(trusted.stdout), trusted.stdout).toBe(used === "on")
    // The mark lay there while the code ran, so no other run used the store; what the code put there is gone with the rest.
    expect(readFileSync(watch, "utf8")).toMatch(/^\d+-/)
    expect([exists(join(store, ENTRIES)), readdirSync(join(store, ".lake/ts-lean-trusted"))]).toEqual([false, []])
  })
})
