import path from "node:path"
import { describe, expect, it } from "vitest"
import { staticImports, worktree } from "../scripts/lib/test-record.mjs"

/** What a command loads. The record of a test file names each module that the file loads, and the file runs again when one
 * of them changes; so a command that never runs a program must not load the worker that runs programs. */

const tree = worktree(path.resolve(import.meta.dirname, ".."))
const RUNNER = "packages/drt/src/tsrunner.ts"
const known = new Map()
const loads = (file: string): boolean => staticImports(tree, file, known).has(RUNNER)

describe("the worker of the comparison is loaded by the commands that run it", () => {
  it.each(["packages/drt/src/without-runner.ts", ...["report", "translate", "verify"].map((name) => `packages/cli/src/commands/${name}.ts`)])("%s does not load it", (file) => {
    expect(tree.text(file)).not.toBeNull()
    expect(loads(file)).toBe(false)
  })

  it("the command that compares does, so the way there is followed", () => {
    expect(loads("packages/cli/src/commands/drt.ts")).toBe(true)
  })
})
