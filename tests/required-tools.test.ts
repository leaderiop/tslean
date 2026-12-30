import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { missingTools, withoutTools } from "../scripts/lib/required-tools.mjs"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-520: a command that asks the records says which tool it does not find; without this every file counted as changed, with exit 0. */
describe("the tools that the records count", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "required-tools-"))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const folder = (name: string, ...programs: readonly string[]): string => {
    mkdirSync(path.join(dir, name))
    for (const program of programs) {
      writeFileSync(path.join(dir, name, program), "#!/bin/sh\nexit 1\n")
      chmodSync(path.join(dir, name, program), 0o755)
    }
    return path.join(dir, name)
  }
  const [lake, z3, empty] = [folder("with-lake", "lake"), folder("with-z3", "z3"), folder("empty")]
  mkdirSync(path.join(dir, "no-programs"))
  mkdirSync(path.join(dir, "no-programs", "lake"))
  writeFileSync(path.join(dir, "no-programs", "z3"), "")

  it("names each one that is in no folder of the PATH; a folder, and a file that nobody can start, are none", () => {
    expect(missingTools({ PATH: `${empty}:${lake}:${z3}` })).toEqual([])
    expect(missingTools({ PATH: `${empty}:${z3}` })).toEqual(["lake"])
    expect(missingTools({ PATH: lake })).toEqual(["z3"])
    expect(missingTools({ PATH: path.join(dir, "no-programs") })).toEqual(["lake", "z3"])
    expect(missingTools({})).toEqual(["lake", "z3"])
  })

  it("TSL_LAKE stands for lake, and GitHub CI, which has no records, is not asked", () => {
    expect(missingTools({ PATH: z3, TSL_LAKE: "/x/lake" })).toEqual([])
    expect(missingTools({ PATH: empty, GITHUB_ACTIONS: "true" })).toEqual([])
  })

  it("the message names the tools and where lake is", () => {
    expect(withoutTools({ PATH: `${lake}:${z3}` }, dir)).toBeNull()
    expect(withoutTools({ PATH: z3 })).toMatch(/^lake is not in the PATH, .*; elan keeps lake in the folder bin of its home/)
    expect(withoutTools({ PATH: empty })).toMatch(/^lake and z3 are not in the PATH/)
  })

  it("asks for the installed packages too, and gives their reason when a landing has to stop (T-P6-729)", () => {
    const [root, cache] = [path.join(dir, "with-packages"), path.join(dir, "cache")]
    mkdirSync(path.join(root, "node_modules/.pnpm"), { recursive: true })
    mkdirSync(path.join(root, "packages"))
    writeFileSync(path.join(root, "pnpm-lock.yaml"), "lock\n")
    writeFileSync(path.join(root, "node_modules/.pnpm/lock.yaml"), "older lock\n")
    const ask = path.join(dir, "scripts/gate.mjs")
    mkdirSync(path.dirname(ask))
    writeFileSync(ask, `import { withoutTools } from ${JSON.stringify(path.resolve("scripts/lib/required-tools.mjs"))}\nconsole.log(withoutTools())\n`)
    const run = (env = {}) => runCommand(process.execPath, [ask], { cwd: root, env: { PATH: `${lake}:${z3}:/usr/bin:/bin`, XDG_CACHE_HOME: cache, ...env } })
    expect(run()).toMatchObject({ stdout: "null\n", stderr: "" })
    const [place] = readdirSync(path.join(cache, "tslean/installations"))
    writeFileSync(path.join(cache, "tslean/installations", place!, "other.json"), JSON.stringify({ root: "/other", packages: "p", fresh: true }))
    expect(run().stdout).toMatch(/^the installed packages of .*with-packages are not those of a fresh installation \(\/other\)/)
    expect(run({ GITHUB_ACTIONS: "true" })).toMatchObject({ stdout: "null\n", stderr: "" })
  })

  it.each([
    ["test-record.mjs keys", ["scripts/test-record.mjs", "keys"], 2],
    ["the check", ["scripts/run-check.mjs", "--step", "11-dod-table"], 2],
    ["the gate", ["scripts/gate.mjs", "--list", "--task", "T-P6-520"], 3],
    // Without this it stacked the branches and made the generated files first, for 7 minutes (T-P6-633).
    ["the gate for several branches", ["scripts/gate-together.mjs", "tsl/T-P6-520"], 3],
  ] as const)("%s ends red before it does anything, and names the tool", (_, args, code) => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(?:TSL_\w+|GITHUB_ACTIONS)$/.test(name)))
    const { code: status, stdout, stderr } = runCommand(process.execPath, args, { env: { ...env, PATH: `${z3}:/usr/bin:/bin` } })
    expect({ status, stderr }, stdout).toEqual({ status: code, stderr: expect.stringMatching(/lake is not in the PATH/) })
    expect(stdout).not.toMatch(/changed|reused|green/)
  })
})
