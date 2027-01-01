import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { DECLARED, declaredList, keysOf } from "../scripts/lib/declared-inputs.mjs"
import { SKIPPED, worktree } from "../scripts/lib/test-record.mjs"

/**
 * The real declarations of scripts/lib/declared-inputs.mjs (T-P6-409). What one does is in tests/declared-inputs.test.ts. These rows make the list of every declared file, so they
 * have the files of all those lists as inputs, and stand apart from the rows that take minutes and need the tools alone (T-P6-849).
 */
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
const REPO = path.resolve(import.meta.dirname, "..")

describe("the declarations", () => {
  it("are of test files that are there, and each path of a list too", () => {
    const tree = worktree(REPO)
    for (const [file, how] of Object.entries(DECLARED)) {
      expect(existsSync(path.join(REPO, file)), file).toBe(true)
      if ("reads" in how) expect(declaredList(REPO, tree, file, how).looks, file).toEqual(expect.arrayContaining([file, "scripts/run-check.mjs", "packages/cli/package.json"]))
    }
    const { looks } = declaredList(REPO, tree, "tests/test-reuse.test.ts", DECLARED["tests/test-reuse.test.ts"] as { reads: string[] })
    for (const program of ["git", "systemd-run", "systemctl", "busctl"]) expect(looks.some((name) => name.endsWith(`/${program}`)), program).toBe(true)
    expect(() => declaredList(REPO, tree, "tests/heavy-queue.test.ts", { reads: ["scripts/gone.mjs"] })).toThrow("scripts/gone.mjs is declared for tests/heavy-queue.test.ts and is not there")
  })

  it("name a script that a listed one starts by its place beside it: no import says so (red 980c474f0, T-P6-729)", async () => {
    const tree = worktree(REPO)
    // For the lanes of a complete check. These tests run `--tests-only`, `--vitest-only`, or one step of their own.
    const never = ["scripts/lib/step-child.mjs"]
    const missing = new Set<string>()
    let started = 0
    for (const [file, how] of Object.entries(DECLARED)) {
      if (!("reads" in how)) continue
      // What is only `there` is not loaded from here, so it starts nothing beside it. Its text is no input of this file either.
      const { looks } = declaredList(REPO, tree, file, { reads: how.reads })
      for (const script of looks.filter((name: string) => /^scripts\/.*\.mjs$/.test(name))) for (const [, to] of readFileSync(path.join(REPO, script), "utf8").matchAll(/import\.meta\.dirname, "([^"]+\.(?:mjs|c))"/g)) {
        started += 1
        const place = path.join(path.dirname(script), to!)
        if (!looks.includes(place) && !never.includes(place)) missing.add(`${script} starts ${place}`)
      }
    }
    expect(started).toBeGreaterThan(20)
    expect([...missing]).toEqual([])
  })

  it("name a script with all that it imports, and no script that these tests never load (T-P6-622)", () => {
    const tree = worktree(REPO)
    const { looks } = declaredList(REPO, tree, "tests/heavy-queue.test.ts", { reads: ["scripts/run-check.mjs"] })
    expect(looks).toEqual(expect.arrayContaining(["scripts/run-check.mjs", "scripts/lib/test-reuse.mjs", "scripts/lib/marks.mjs", "packages/cli/src/lean/toolchain.ts"]))
    for (const [file, how] of Object.entries(DECLARED)) {
      if (!("reads" in how)) continue
      const list = declaredList(REPO, tree, file, how)
      for (const other of ["scripts/lib/gate-rules.mjs", "scripts/tsl-census-generality.mjs", "scripts/check-steps/10-plan-lint.mjs"]) expect(list.looks, file).not.toContain(other)
      expect(list.lists, file).not.toContain("scripts")
      const ours = list.looks.filter((name) => /^packages\/(?:front|tsir)\/src\//.test(name))
      // One makes the lists of all, the other runs Lean's cache through the support of packages/translate.
      const needs: Record<string, RegExp> = { "tests/declarations.test.ts": /./, "tests/test-reuse-answers.test.ts": /^packages\/tsir\// }
      expect(ours.filter((name) => !needs[file]?.test(name)), `${file} is a test of the tools: it reads nothing of these packages (T-P6-720)`).toEqual([])
    }
  })

  it("the tests of the wall are among those with the texts of the system in their key, and each limit without which there is no wall (T-P6-823)", () => {
    const file = "packages/cli/test/kept-library.test.ts"
    const marks = (looks: string[]) => JSON.stringify(keysOf(worktree(REPO), "shared", undefined).marks({ file, looks, lists: [] }))
    const wall = marks(["/usr/bin/bwrap", "packages/cli/src/lean/wall.ts"])
    for (const name of ["user", "mnt", "pid", "net", "ipc", "uts", "cgroup"]) expect(wall).toContain(`max_${name}_namespaces`)
    expect(marks(["packages/cli/src/lean/wall.ts"])).not.toContain("namespaces")
    expect(marks(["/usr/bin/bwrap"])).not.toContain("namespaces")
  })

  it("waive no skipped test: such a file runs at every check", () => {
    for (const [file, how] of Object.entries(DECLARED)) expect("waives" in how ? how.waives : [], file).not.toContain(SKIPPED)
  })
})
