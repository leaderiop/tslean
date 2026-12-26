import { globSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { closedTasks } from "../packages/translate/test/support/unsound-programs.ts"

// T-P6-309. It is here and not beside the programs, because it reads the plan: the recorded answer of a package suite leaves
// `.plan/` and `.tasks/` out of its key (`tests/suite-record.test.ts`), so it would stay green after a task is closed.
const LIST = "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
const REPO = join(import.meta.dirname, "..")

describe("the expected failures of the unsound programs", () => {
  it("the list names open tasks only", () => {
    const expected = JSON.parse(readFileSync(join(REPO, LIST), "utf8")) as Record<string, readonly string[]>
    const tasks = globSync(["{.plan/phases,.tasks/epics}/*/tasks/T-*.md"], { cwd: REPO })
    const status = new Map<string, string>()
    for (const file of tasks) {
      const text = readFileSync(join(REPO, file), "utf8")
      status.set(/^id: "?([\w-]+)/m.exec(text)?.[1] ?? file, /^status: "?([\w-]+)/m.exec(text)?.[1] ?? "none")
    }
    expect(status.size).toBeGreaterThan(1100)
    expect(closedTasks(expected, status), "tasks that are closed or do not exist").toEqual([])
  })
})
