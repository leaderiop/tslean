import { execFileSync } from "node:child_process"
import path from "node:path"
import { describe, expect, it } from "vitest"

/** The gates that ask git which files the repository has, run on it. Such a result depends on every file and on the index, so it can never
 * be reused; these rows stand alone so that the tests of the gates themselves can (T-P6-404). */
const REPO = path.resolve(import.meta.dirname, "..")

describe("the repository passes", () => {
  it.each(["check-lean-seam", "check-extract-callers", "check-translate-imports"])("%s", (gate) => {
    expect(execFileSync(process.execPath, [`scripts/${gate}.mjs`], { cwd: REPO, encoding: "utf8" })).toContain(`${gate}: ok (`)
  })
})
