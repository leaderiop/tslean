import { globSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// T-P6-309. It is here and not beside the programs, because it reads the plan: the recorded answer of a package suite leaves
// `.plan/` and `.tasks/` out of its key (`tests/suite-record.test.ts`), so it would stay green after a task is closed.
const LIST = "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
const REPO = join(import.meta.dirname, "..")

/** The tasks of `expected` that are closed or do not exist. A program waits for a task that somebody will do. */
const closedTasks = (expected: Readonly<Record<string, unknown>>, status: ReadonlyMap<string, string>): readonly string[] =>
  Object.keys(expected).filter((id) => !["todo", "claimed", "in-progress", "review", "blocked"].includes(status.get(id) ?? "unknown"))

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

  it("a task that is done, dropped or unknown is closed", () => {
    const status = new Map([["T-1", "todo"], ["T-2", "done"], ["T-3", "review"], ["T-4", "dropped"]])
    expect(closedTasks({ "T-1": [], "T-2": [], "T-3": [], "T-4": [], "T-5": [] }, status)).toEqual(["T-2", "T-4", "T-5"])
  })
})
