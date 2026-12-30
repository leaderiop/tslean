/** The change records of the specification (T-P6-453): scripts/spec-changes.mjs in repositories of their own, with two small documents. */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { withoutOwnRows } from "../scripts/lib/spec-changes.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"

const SCRIPTS = path.resolve(import.meta.dirname, "../scripts")

const worlds: string[] = []
afterEach(() => {
  for (const dir of worlds.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const HISTORY = {
  "spec/README.md": ["1.2 (2026-12-02): CCR-EL-002 — T-P0-02 (x): the second", "1.1 (2026-12-01): CCR-EL-001 — T-P0-01 (x): the first"],
  "spec/a.md": ["1.1 (2026-12-01): CCR-EL-001: §1 says more"],
  "spec/b.md": ["1.1 (2026-12-02): CCR-EL-002: §2 says less"],
}
type Doc = keyof typeof HISTORY
const document = (doc: string, rows: ReadonlyArray<string>, body: string): string =>
  [`# ${doc}`, "", "> | Document ID | X |", `> | Revision | ${rows[0]?.split(" ")[0]} |`, "> | Effective Date | 2026-12-02 |", ...rows.map((row) => `> | Change History | ${row} |`), "", body, ""].join("\n")
const FIXTURES = (rows: ReadonlyArray<string>): string =>
  ["# Fixtures", "", "| Fixture | Kind | Owning IDs | Determinism notes | Born via |", "| --- | --- | --- | --- | --- |", ...rows, "", "The end.", ""].join("\n")
const fixture = (name: string, notes = "none"): string => `| \`${name}\` | app | INV-1 | ${notes} | T-P0-01 |`

class World {
  readonly dir: string
  constructor(dir: string) {
    this.dir = dir
  }
  /** Not the time of now, so that a commit that is written again with another date is seen. */
  git(...args: string[]): string {
    return outputOf("git", args, { cwd: this.dir, env: { ...process.env, GIT_EDITOR: "true", GIT_COMMITTER_DATE: "2026-12-20T00:00:00+01:00" } }).trimEnd()
  }
  read(file: string): string {
    return readFileSync(path.join(this.dir, file), "utf8")
  }
  put(file: string, text: string): void {
    mkdirSync(path.dirname(path.join(this.dir, file)), { recursive: true })
    writeFileSync(path.join(this.dir, file), text)
  }
  edit(file: string, from: string, to: string): void {
    const text = this.read(file)
    if (!text.includes(from)) throw new Error(`${file} has not ${from}`)
    this.put(file, text.replace(from, () => to))
  }
  commit(message: string): string {
    this.git("add", "-A")
    this.git("commit", "-q", "-m", message)
    return this.git("rev-parse", "HEAD")
  }
  run(script: string, ...args: string[]): { code: number | null; out: string } {
    const result = runCommand("node", [path.join(SCRIPTS, script), ...args], { cwd: this.dir })
    return { code: result.code, out: result.stdout + result.stderr }
  }
  changes(...args: string[]): { code: number | null; out: string } {
    return this.run("spec-changes.mjs", ...args)
  }
  /** Adds a row on top of the history of a document, as it was done by hand. */
  row(doc: Doc, row: string): void {
    const text = this.read(doc).replace(/^> \| Revision .*$/m, `> | Revision | ${row.split(" ")[0]} |`)
    this.put(doc, text.replace(/^> \| Change History/m, () => `> | Change History | ${row} |\n> | Change History`))
  }
  record(id: string, task: string, front = "", doc = "spec/a.md"): void {
    this.put(`spec/changes/${id}.md`, `---\ndate: 2026-12-20\ntask: ${task}\n${front}---\n\nThe text of ${id}.\n\n## ${doc}\n\n§1 of ${id}.\n`)
  }
  rows(): string[] {
    return this.read("spec/CHANGES.md").split("\n").filter((line) => /^\| \d/.test(line))
  }
  moveSpec(): void {
    this.changes("--move", "spec")
    this.commit("move")
  }
}

/** Each kind of world is made once, and a row has a copy of it. */
const made = new Map<string, { world: World; old: string }>()
afterAll(() => {
  for (const { world } of made.values()) rmSync(world.dir, { recursive: true, force: true })
})
function copyOf(kind: string, make: (world: World) => string): { world: World; old: string } {
  const place = (): World => new World(mkdtempSync(path.join(os.tmpdir(), "spec-changes-")))
  let first = made.get(kind)
  if (first === undefined) {
    const world = place()
    made.set(kind, (first = { world, old: "" }))
    first.old = make(world)
  }
  const world = place()
  worlds.push(world.dir)
  cpSync(first.world.dir, world.dir, { recursive: true, preserveTimestamps: true })
  return { world, old: first.old }
}

function writeOld(world: World): string {
  world.git("init", "-q", "-b", "main")
  world.git("config", "user.name", "t")
  world.git("config", "user.email", "t@example.invalid")
  for (const [doc, rows] of Object.entries(HISTORY)) world.put(doc, document(doc, rows, "The body.\n\nThe last line."))
  world.put("fixtures/README.md", FIXTURES([fixture("apps/one.ts"), fixture("apps/two.ts")]))
  return world.commit("before")
}
const newWorldBefore = (): World => copyOf("before", writeOld).world
const newWorld = (): World =>
  copyOf("new", (world) => {
    writeOld(world)
    world.moveSpec()
    return ""
  }).world
/** A branch from before the change of form, with one change of two documents in two commits, and main with the new form. */
function begun(change?: (world: World) => void): { world: World; old: string } {
  if (change === undefined) return copyOf("begun", (world) => {
    writeOld(world)
    return begin(world, () => {})
  })
  const { world } = copyOf("old", writeOld)
  return { world, old: begin(world, change) }
}
function begin(world: World, change: (world: World) => void): string {
  world.git("switch", "-q", "-c", "work")
  world.edit("spec/a.md", "The body.", "The body, longer.")
  world.row("spec/a.md", "1.2 (2026-12-20): CCR-EL-010: §1 has a longer body")
  world.commit("T-P0-10: the first half")
  world.row("spec/README.md", "1.3 (2026-12-20): CCR-EL-010 — T-P0-10 (x): a longer body")
  world.put("code.ts", "code\n")
  world.commit("T-P0-10: the second half")
  change(world)
  const old = world.git("rev-parse", "HEAD")
  world.git("switch", "-q", "main")
  world.moveSpec()
  world.git("switch", "-q", "work")
  return old
}

describe("the change of form", () => {
  it("moves every header row, and the comparison finds the same bytes", () => {
    const world = newWorld()
    expect(world.run("spec-changes-compare.mjs", "HEAD^", "HEAD").out).toContain("the same, byte for byte: 10 header rows of 3 documents")
    expect(world.changes("--check")).toEqual({ code: 0, out: "spec-changes: ok, 0 record(s), 0 fixture row(s)\n" })
    expect(world.read("spec/a.md")).not.toContain("Change History")
  })

  it.each([
    ["a letter of an old row", "spec/changes/before-records.md", "the second", "the secont", /the history of spec\/README.md: line 3 of 4/],
    ["an old row", "spec/changes/before-records.md", "> | Change History | 1.1 (2026-12-02): CCR-EL-002: §2 says less |\n", "", /the history of spec\/b.md/],
    ["a line of a document", "spec/b.md", "The last line.", "", /spec\/b.md: line/],
  ])("the comparison sees that %s is lost", (_, file, from, to, message) => {
    const world = newWorld()
    world.edit(file, from, to)
    world.commit("lost")
    const result = world.run("spec-changes-compare.mjs", "HEAD~2", "HEAD")
    expect(result.code).toBe(1)
    expect(result.out).toMatch(message)
  })

  it("makes a file of each fixture row, and none while the verify report reads one of them", () => {
    const world = newWorld()
    world.edit("fixtures/README.md", fixture("apps/two.ts"), fixture("apps/two.ts", "**Deviates from qadi**: x"))
    world.commit("deviates")
    expect(world.changes("--move", "fixtures")).toMatchObject({ code: 3, out: expect.stringContaining("T-P6-439 first") })
    world.git("revert", "--no-edit", "HEAD")
    world.changes("--move", "fixtures")
    world.commit("move fixtures")
    expect(world.read("fixtures/provenance/apps_two.ts.md")).toContain(`\n${fixture("apps/two.ts")}\n`)
    expect(world.run("spec-changes-compare.mjs", "HEAD^", "HEAD").out).toContain("2 fixture rows")
    expect(world.changes("--check").out).toContain("2 fixture row(s)")
    world.edit("fixtures/provenance/apps_two.ts.md", "`apps/two.ts` | app", "`apps/six.ts` | app")
    world.commit("another fixture")
    expect(world.run("spec-changes-compare.mjs", "HEAD~2", "HEAD").code).toBe(1)
    expect(world.changes("--check").out).toContain("the row is about `apps/six.ts`")
  })
})

describe("the table", () => {
  it("gives two landings one after the other two numbers, the newest first, and changes no row", () => {
    const world = newWorld()
    for (const [id, task] of [["CCR-EL-011", "T-P0-11"], ["CCR-EL-010", "T-P0-10"]] as const) {
      world.record(id, task)
      world.commit(task)
      expect(world.changes("--check")).toMatchObject({ code: 1, out: expect.stringContaining(`no row for spec/changes/${id}.md`) })
      expect(world.changes("--write").code).toBe(0)
      world.commit("table")
      expect(world.changes("--check").code).toBe(0)
    }
    expect(world.rows()).toEqual([
      "| 1.4 | 2026-12-20 | [CCR-EL-010](changes/CCR-EL-010.md) | T-P0-10 | a | |",
      "| 1.3 | 2026-12-20 | [CCR-EL-011](changes/CCR-EL-011.md) | T-P0-11 | a | |",
    ])
    expect(world.changes("--write").out).toContain("every record has its row")
  })

  it("orders the records of one landing by their commits, each with a number of its own", () => {
    const world = newWorld()
    for (const id of ["CCR-EL-012", "CCR-EL-011", "CCR-EL-013"]) {
      world.record(id, "T-P0-11")
      world.commit(id)
    }
    world.changes("--write")
    expect(world.rows().map((row) => [row.slice(2, 5), /CCR-EL-\d+/.exec(row)?.[0]])).toEqual([["1.5", "CCR-EL-013"], ["1.4", "CCR-EL-011"], ["1.3", "CCR-EL-012"]])
  })

  it("two independent branches meet without a conflict, and a branch needs no row", () => {
    const world = newWorld()
    for (const id of ["CCR-EL-011", "CCR-EL-012"]) {
      world.git("switch", "-q", "-c", id, "main")
      world.record(id, "T-P0-11")
      world.commit(id)
      expect(world.changes("--check")).toMatchObject({ code: 0, out: expect.stringContaining("1 of them new on this branch") })
    }
    world.git("rebase", "CCR-EL-011")
    expect(world.changes("--check").code).toBe(0)
  })

  const landed = (): World =>
    copyOf("landed", (world) => {
      writeOld(world)
      world.moveSpec()
      for (const id of ["CCR-EL-010", "CCR-EL-011"]) {
        world.record(id, "T-P0-10")
        world.commit(id)
        world.changes("--write")
        world.commit("table")
      }
      return ""
    }).world
  const LAST = "| 1.3 | 2026-12-20 | [CCR-EL-010](changes/CCR-EL-010.md) | T-P0-10 | a | |\n"
  it.each([
    ["a row that is edited", (w: World) => w.edit("spec/CHANGES.md", "| 1.3 | 2026-12-20 |", "| 1.3 | 2026-12-21 |"), "the row of spec/changes/CCR-EL-010.md does not say what the file says"],
    ["a row that is gone", (w: World) => w.edit("spec/CHANGES.md", LAST, ""), "no row for spec/changes/CCR-EL-010.md"],
    ["a row that is there twice", (w: World) => w.edit("spec/CHANGES.md", LAST, LAST + LAST), "a second row for"],
    ["a row without a file", (w: World) => rmSync(path.join(w.dir, "spec/changes/CCR-EL-010.md")), "a row without a file"],
    ["a record that is edited", (w: World) => w.edit("spec/changes/CCR-EL-010.md", "task: T-P0-10", "task: T-P0-12"), "is not edited: write a new one"],
    ["a mark that no record asks for", (w: World) => w.edit("spec/CHANGES.md", LAST, LAST.replace("a | |", "a | by [CCR-EL-011](changes/CCR-EL-011.md) |")), "does not say what the file says"],
    ["the closed file", (w: World) => w.edit("spec/changes/before-records.md", "the second", "the third"), "is not the closed file"],
    ["a history in a header", (w: World) => w.edit("spec/a.md", "> | Document ID | X |", "> | Document ID | X |\n> | Revision | 1.2 |"), "a header has no revision"],
    ["a header row that is there twice", (w: World) => w.edit("spec/a.md", "> | Document ID | X |", "> | Document ID | X |\n> | Document ID | X |"), "spec/a.md: its header has the row Document ID twice"],
    ["the line to the changes twice", (w: World) => w.put("spec/a.md", w.read("spec/a.md").replace(/^> \| History .*\n/m, "$&$&")), "spec/a.md: its header has the row History twice"],
    ["a record without a document", (w: World) => w.put("spec/changes/CCR-EL-012.md", "---\ndate: 2026-12-20\ntask: T-P0-12\n---\n\ntext\n"), "it names no document"],
    ["a record without a task", (w: World) => w.record("CCR-EL-012", "none"), "`task` names no task"],
    ["a record of another name", (w: World) => w.record("CCR-EL-012-x", "T-P0-12"), "a record is named"],
    ["a second landing of another task", (w: World) => w.record("CCR-EL-010.2", "T-P0-12"), "CCR-EL-010 is the number of T-P0-10, not of T-P0-12"],
    ["a number from before the records", (w: World) => w.record("CCR-EL-002", "T-P0-02"), "CCR-EL-002 is registered before the records"],
  ])("refuses %s", (_, change, message) => {
    const world = landed()
    change(world)
    world.commit("change")
    expect(world.changes("--check")).toMatchObject({ code: 1, out: expect.stringContaining(message) })
  })

  it("sees that a row was moved, from the history of main alone", () => {
    const world = landed()
    // Both rows change their numbers and places: each still says what its file says.
    const text = world.read("spec/CHANGES.md")
    world.put("spec/CHANGES.md", text.replace("| 1.4 |", "| 1.x |").replace("| 1.3 |", "| 1.4 |").replace("| 1.x |", "| 1.3 |").replace(/(\| 1\.3 .*\n)(\| 1\.4 .*\n)/, "$2$1"))
    world.commit("moved")
    expect(world.changes("--check")).toMatchObject({ code: 1, out: expect.stringMatching(/changed, moved or removed a row/) })
  })

  it("refuses a branch that writes the table, or edits a record that has landed", () => {
    const world = landed()
    world.git("switch", "-q", "-c", "work")
    world.edit("spec/changes/CCR-EL-010.md", "The text", "Another text")
    world.record("CCR-EL-012", "T-P0-12", "", "spec/none.md")
    world.commit("x")
    world.changes("--write")
    world.commit("y")
    const { code, out } = world.changes("--check")
    expect(code).toBe(1)
    expect(out).toContain("the landing writes it, a branch does not")
    expect(out).toContain("CCR-EL-010.md: a record that has landed is not edited")
    expect(out).toContain("there is no spec/none.md")
  })

  it("a change that is taken back keeps its record, has one that says so, and a mark in its row", () => {
    const world = landed()
    world.git("revert", "--no-edit", "HEAD~3") // the landing of CCR-EL-010
    expect(world.changes("--check")).toMatchObject({ code: 1, out: expect.stringContaining("a row without a file, spec/changes/CCR-EL-010.md") })
    world.git("checkout", "HEAD~1", "--", "spec/changes/CCR-EL-010.md")
    world.commit("the record is back")
    expect(world.changes("--check")).toMatchObject({ code: 1, out: expect.stringContaining("no record says so") })
    world.record("CCR-EL-012", "T-P0-10", "takes-back: CCR-EL-010\n")
    world.commit("taken back")
    world.changes("--write")
    world.commit("table")
    expect(world.changes("--check")).toMatchObject({ code: 0 })
    expect(world.rows()[2]).toBe("| 1.3 | 2026-12-20 | [CCR-EL-010](changes/CCR-EL-010.md) | T-P0-10 | a | by [CCR-EL-012](changes/CCR-EL-012.md) |")
    world.edit("spec/CHANGES.md", " by [CCR-EL-012](changes/CCR-EL-012.md) |", " |")
    world.commit("mark gone")
    expect(world.changes("--check")).toMatchObject({ code: 1, out: expect.stringContaining("does not say that spec/changes/CCR-EL-012.md takes it back") })
  })

  it("a change that lands again after it was taken back has a record of its own", () => {
    const world = landed()
    world.git("revert", "--no-edit", "HEAD~3")
    world.git("checkout", "HEAD~1", "--", "spec/changes/CCR-EL-010.md")
    world.record("CCR-EL-012", "T-P0-10", "takes-back: CCR-EL-010\n")
    world.commit("taken back")
    world.changes("--write")
    world.commit("table")
    world.git("switch", "-q", "-c", "again")
    world.edit("spec/a.md", "The body.", "The body of the first landing.")
    const start = world.git("rev-parse", "HEAD")
    world.commit("T-P0-11: another task may change the document")
    expect(world.changes("--check").code).toBe(0)
    world.git("commit", "-q", "--amend", "-m", "T-P0-10: the same change again")
    expect(world.git("rev-parse", "HEAD~1")).toBe(start)
    expect(world.changes("--check")).toMatchObject({ code: 1, out: expect.stringContaining("spec/changes/CCR-EL-012.md took CCR-EL-010 back, and this branch lands T-P0-10 again: a second landing has a record of its own, spec/changes/CCR-EL-010.2.md") })
    world.record("CCR-EL-010.2", "T-P0-10")
    world.commit("T-P0-10: its record")
    expect(world.changes("--check").code).toBe(0)
    // Once it has landed, a later change of the task is no landing again.
    world.git("switch", "-q", "main")
    world.git("merge", "-q", "--ff-only", "again")
    world.changes("--write")
    world.commit("table")
    world.git("switch", "-q", "-c", "later")
    world.edit("spec/a.md", "The last line.", "A last line.")
    world.commit("T-P0-10: a correction")
    expect(world.changes("--check").code).toBe(0)
  })

  it("refuses a record that takes back what is not there", () => {
    const world = landed()
    world.record("CCR-EL-012", "T-P0-10", "takes-back: CCR-EL-099\n")
    world.commit("x")
    world.changes("--write")
    expect(world.changes("--check")).toMatchObject({ code: 1, out: expect.stringContaining("there is no such record") })
  })
})

describe("withoutOwnRows: the header of a branch becomes that of its base", () => {
  const row = (number: string, ccr: number) => `> | Change History | ${number} (2026-12-20): CCR-EL-${ccr} — T-P0-01: text |`
  const header = (...rows: string[]) => ["# X", "", "> | Property | Value |", ...rows, "", "body", ""].join("\n")
  const [D1, D2] = ["> | Effective Date | 2026-10-07 |", "> | Effective Date | 2026-09-27 |"]
  const base = header("> | Revision | 1.2 |", D1, "> | Status | Effective |", row("1.2", 12), row("1.1", 11), D2, row("1.0", 10))

  it("also when a rebase moved the second date between the rows, in one commit of several", () => {
    const now = header("> | Revision | 1.3 |", D1, "> | Status | Effective |", D2, row("1.3", 13), row("1.2", 12), row("1.1", 11), row("1.0", 10))
    expect(withoutOwnRows("spec/x.md", base, now)).toMatchObject({ text: base, left: [], taken: [expect.objectContaining({ line: row("1.3", 13) })] })
  })

  it("also when a reused resolution left the number and the date twice", () => {
    const now = header("> | Revision | 1.3 |", D1, "> | Revision | 1.3 |", D1, "> | Status | Effective |", row("1.3", 13), row("1.2", 12), row("1.1", 11), D2, row("1.0", 10))
    expect(withoutOwnRows("spec/x.md", base, now)).toMatchObject({ text: base, left: [], taken: [expect.objectContaining({ line: row("1.3", 13) })] })
  })

  it("but another row of the header that the branch changed stays as the branch has it", () => {
    const now = header("> | Revision | 1.3 |", D1, "> | Status | Superseded |", row("1.3", 13), row("1.2", 12), row("1.1", 11), D2, row("1.0", 10))
    expect(withoutOwnRows("spec/x.md", base, now).text).toBe(base.replace("Effective |", "Superseded |"))
  })
})

describe("a branch that was begun before", () => {
  it("has its rows as a record in each commit, and rebases without a conflict", () => {
    const { world, old } = begun()
    const who = world.git("log", "--format=%an %ae %aI %cI %B", "main..")
    const taken = world.changes("--take")
    expect(taken).toMatchObject({ code: 0, out: expect.stringContaining("2 row(s) taken, 2 of 2 commits written again, nothing lost") })
    expect(taken.out).toContain("a longer body") // it prints what it takes
    expect(world.git("log", "--format=%an %ae %aI %cI %B", "main..")).toBe(who)
    expect(world.git("rev-parse", "refs/tsl/before-take/work")).toBe(old)
    world.git("rebase", "main")
    expect(world.read("spec/changes/CCR-EL-010.md")).toBe("---\ndate: 2026-12-20\ntask: T-P0-10\n---\n\nCCR-EL-010 — T-P0-10 (x): a longer body\n\n## spec/a.md\n\nCCR-EL-010: §1 has a longer body\n")
    expect(world.changes("--proof", old)).toMatchObject({ code: 0, out: expect.stringContaining("nothing is missing: 2 history row(s) and 1 other line(s)") })
    expect(world.changes("--check").code).toBe(0)
    expect(world.changes("--take").out).toContain("nothing to take")
  })

  it("tells several rows of one document in the order in which they came", () => {
    const { world, old } = begun((w) => {
      w.row("spec/a.md", "1.3 (2026-12-21): CCR-EL-010: §3 as well")
      w.commit("a second row")
    })
    expect(world.changes("--take").out).toContain("3 row(s) taken")
    expect(world.read("spec/changes/CCR-EL-010.md")).toContain("## spec/a.md\n\nCCR-EL-010: §1 has a longer body\n\nCCR-EL-010: §3 as well\n")
    world.git("rebase", "main")
    expect(world.changes("--proof", old).code).toBe(0)
  })

  it("--proof sees a sentence that the branch took out and a rebase put back beside its replacement", () => {
    const { world, old } = begun((w) => {
      w.edit("spec/a.md", "The last line.", "Another last line.")
      w.commit("replaces a sentence")
    })
    world.changes("--take")
    world.git("rebase", "main")
    expect(world.changes("--proof", old).code).toBe(0)
    world.edit("spec/a.md", "Another last line.", "Another last line.\nThe last line.")
    world.commit("keeps both sides")
    expect(world.changes("--proof", old)).toMatchObject({ code: 1, out: expect.stringContaining("BACK AGAIN, though the branch took it out: spec/a.md: The last line.") })
  })

  it("writes a row that an old rebase left twice once into the record", () => {
    const { world, old } = begun((w) => {
      w.edit("spec/a.md", "> | Change History | 1.2", "> | Change History | 1.9 (2026-12-20): CCR-EL-010: §1 has a longer body |\n> | Change History | 1.2")
      w.commit("a doubled row")
    })
    expect(world.changes("--take").code).toBe(0)
    expect(world.read("spec/changes/CCR-EL-010.md").split("§1 has a longer body")).toHaveLength(2)
    world.git("rebase", "main")
    expect(world.changes("--proof", old).code).toBe(0)
  })

  it("leaves out a commit that only gave the revisions new numbers, and prints it", () => {
    const { world, old } = begun((w) => {
      w.edit("spec/README.md", "| 1.3 (", "| 1.4 (")
      w.edit("spec/README.md", "Revision | 1.3", "Revision | 1.4")
      w.commit("a number only")
    })
    expect(world.changes("--take").out).toMatch(/Commits of which nothing is left .*\n {2}\w+ a number only/)
    world.git("rebase", "main")
    expect(world.git("rev-list", "--count", "main..")).toBe("2")
    expect(world.changes("--proof", old).code).toBe(0)
  })

  it("does not write again what main has with other numbers in what it cites, as a stacked branch has it", () => {
    const told = (cited: string) => `CCR-EL-007 — T-P0-07 (EL-A revision ${cited} §1): the change below`
    const world = newWorldBefore()
    world.git("switch", "-q", "-c", "work")
    world.row("spec/README.md", `1.3 (2026-12-19): ${told("1.2")}`)
    world.row("spec/a.md", "1.2 (2026-12-19): CCR-EL-007: §1, as in revision 1.1")
    world.commit("the change below")
    world.row("spec/README.md", "1.4 (2026-12-20): CCR-EL-010 — T-P0-10 (x): the own one")
    world.row("spec/a.md", "1.3 (2026-12-20): CCR-EL-010: the own one")
    const old = world.commit("the own change")
    world.git("switch", "-q", "main")
    world.row("spec/README.md", `1.9 (2026-12-19): ${told("1.8")}`)
    world.row("spec/a.md", "1.8 (2026-12-19): CCR-EL-007: §1, as in revision 1.7")
    world.commit("the change below has landed")
    world.moveSpec()
    world.git("switch", "-q", "work")
    const { code, out } = world.changes("--take")
    expect(code).toBe(0)
    expect(out).toMatch(/On main already, so not written again:\n {2}spec\/README\.md: .*CCR-EL-007.*\n {2}spec\/a\.md: .*CCR-EL-007/)
    world.git("rebase", "main")
    expect(world.git("diff", "--name-only", "main")).toBe("spec/changes/CCR-EL-010.md")
    expect(world.changes("--proof", old).code).toBe(0)
  })

  it("refuses an earlier state of what main has in other words, and says what to do", () => {
    const world = newWorldBefore()
    world.git("switch", "-q", "-c", "work")
    world.row("spec/README.md", "1.3 (2026-12-19): CCR-EL-007 — T-P0-07 (x): the first words")
    world.row("spec/a.md", "1.2 (2026-12-19): CCR-EL-007: §1")
    const old = world.commit("the first state")
    world.git("switch", "-q", "main")
    world.row("spec/README.md", "1.3 (2026-12-19): CCR-EL-007 — T-P0-07 (x): the last words")
    world.row("spec/a.md", "1.2 (2026-12-19): CCR-EL-007: §1")
    world.commit("landed")
    world.moveSpec()
    world.git("switch", "-q", "work")
    expect(world.changes("--take")).toMatchObject({ code: 3, out: expect.stringContaining("CCR-EL-007: only spec/README.md has a row, and no document; main has this change in other words") })
    expect(world.git("rev-parse", "HEAD")).toBe(old)
    // The other way round: the register is as on main, and the document has other words.
    world.edit("spec/README.md", "the first words", "the last words")
    world.edit("spec/a.md", "CCR-EL-007: §1", "CCR-EL-007: §2")
    world.commit("the other way round")
    expect(world.changes("--take")).toMatchObject({ code: 3, out: expect.stringContaining("CCR-EL-007: spec/a.md has a row and spec/README.md none; main has this change in other words") })
  })

  it("does not take a row that the branch edited or removed: it prints it and leaves it", () => {
    const { world } = begun((w) => {
      w.edit("spec/a.md", "CCR-EL-001: §1 says more", "CCR-EL-001: §1 says much more")
      w.edit("spec/b.md", "> | Change History | 1.1 (2026-12-02): CCR-EL-002: §2 says less |\n", "")
      w.commit("edits the history")
    })
    const { code, out } = world.changes("--take")
    expect(code).toBe(1)
    expect(out).toContain("LEFT TO YOU")
    expect(out).toContain("spec/a.md: gone: > | Change History | 1.1 (2026-12-01): CCR-EL-001: §1 says more |")
    expect(out).toContain("spec/a.md: changed, or without a CCR: > | Change History | 1.1 (2026-12-01): CCR-EL-001: §1 says much more |")
    expect(out).toContain("spec/b.md: gone:")
    expect(world.read("spec/a.md")).toContain("says much more")
    expect(world.read("spec/changes/CCR-EL-010.md")).not.toContain("much more")
    expect(() => world.git("rebase", "main")).toThrow(/CONFLICT/) // a person sees it
  })

  it("refuses a number that main has for another change, and gives a second landing of the same task a file of its own", () => {
    const { world, old } = begun()
    world.git("switch", "-q", "main")
    world.record("CCR-EL-010", "T-P0-77")
    world.commit("another task was first")
    world.git("switch", "-q", "work")
    expect(world.changes("--take")).toMatchObject({ code: 3, out: expect.stringContaining("CCR-EL-010 is on main already, for T-P0-77, and here for T-P0-10") })
    expect(world.git("rev-parse", "HEAD")).toBe(old)

    world.git("switch", "-q", "main")
    world.git("reset", "-q", "--keep", "HEAD^")
    world.record("CCR-EL-010", "T-P0-10")
    world.commit("the same task, landed before")
    world.git("switch", "-q", "work")
    expect(world.changes("--take").code).toBe(0)
    expect(existsSync(path.join(world.dir, "spec/changes/CCR-EL-010.2.md"))).toBe(true)
    world.git("rebase", "main")
    expect(world.changes("--proof", old).code).toBe(0)
  })

  it("two branches that take the same number collide when the second one is rebased", () => {
    const { world } = begun()
    world.git("branch", "other")
    world.changes("--take")
    world.git("switch", "-q", "other")
    world.edit("spec/README.md", "CCR-EL-010 — T-P0-10", "CCR-EL-010 — T-P0-78")
    world.commit("the same number for another task")
    world.changes("--take")
    world.git("rebase", "main")
    world.git("switch", "-q", "main")
    world.git("merge", "-q", "--ff-only", "other")
    world.git("switch", "-q", "work")
    expect(() => world.git("rebase", "main")).toThrow(/CONFLICT \(add\/add\).*CCR-EL-010/)
  })

  it("refuses a half-done rebase, a dirty tree and a merge, and says that an empty branch has nothing", () => {
    const { world, old } = begun()
    expect(() => world.git("rebase", "main")).toThrow(/CONFLICT/)
    expect(world.changes("--take")).toMatchObject({ code: 3, out: expect.stringContaining("a rebase or merge is not finished here") })
    world.git("rebase", "--abort")
    world.put("code.ts", "dirty\n")
    expect(world.changes("--take")).toMatchObject({ code: 3, out: expect.stringContaining("commit first") })
    world.git("checkout", "--", "code.ts")
    expect(world.git("rev-parse", "HEAD")).toBe(old)
    world.git("switch", "-q", "-c", "empty", "main")
    expect(world.changes("--take")).toMatchObject({ code: 0, out: expect.stringContaining("nothing to take") })
    world.git("switch", "-q", "-c", "empty-old", "main^")
    expect(world.changes("--take")).toMatchObject({ code: 0, out: expect.stringContaining("no commit of its own") })
    world.git("switch", "-q", "main")
    expect(world.changes("--take").code).toBe(3)
    world.git("switch", "-q", "-c", "side", "main^")
    world.put("side.ts", "x\n")
    world.commit("side")
    world.git("merge", "-q", "--no-edit", "-s", "ours", "work")
    expect(world.changes("--take")).toMatchObject({ code: 3, out: expect.stringContaining("the branch has a merge commit") })
  })

  it("keeps what stacked branches share", () => {
    const { world } = begun()
    world.git("switch", "-q", "-c", "above")
    world.put("above.ts", "x\n")
    world.commit("above")
    world.changes("--take")
    world.git("switch", "-q", "work")
    world.changes("--take")
    expect(world.git("rev-parse", "above^")).toBe(world.git("rev-parse", "work"))
  })

  it("asks a person for a row without a number of a change, and refuses one that only one side has", () => {
    const { world } = begun((w) => {
      w.row("spec/b.md", "1.2 (2026-12-20): a word is spelled right")
      w.commit("no number")
    })
    expect(world.changes("--take")).toMatchObject({ code: 1, out: expect.stringContaining("spec/b.md: changed, or without a CCR") })
    const second = begun((w) => {
      w.row("spec/b.md", "1.2 (2026-12-20): CCR-EL-011: only here")
      w.commit("not in the register")
    }).world
    expect(second.changes("--take")).toMatchObject({ code: 3, out: expect.stringContaining("CCR-EL-011: spec/b.md has a row and spec/README.md none") })
  })

  it("a document that the branch made has no history afterwards", () => {
    const { world, old } = begun((w) => {
      w.put("spec/c.md", document("spec/c.md", ["1.0 (2026-12-20): CCR-EL-010: new"], "The body of c."))
      w.commit("a new document")
    })
    expect(world.changes("--take").code).toBe(0)
    world.git("rebase", "main")
    expect(world.read("spec/c.md")).toContain("> | History | [the changes of the specification](CHANGES.md)")
    expect(world.changes("--check").code).toBe(0)
    expect(world.changes("--proof", old).code).toBe(0)
  })

  it("the fixture rows of the branch are files, and one that it changed is left", () => {
    const { world, old } = begun((w) => {
      w.edit("fixtures/README.md", fixture("apps/two.ts"), `${fixture("apps/two.ts")}\n${fixture("apps/three.ts")}`)
      w.commit("a fixture")
    })
    world.git("switch", "-q", "main")
    world.changes("--move", "fixtures")
    world.commit("move fixtures")
    world.git("switch", "-q", "work")
    expect(world.changes("--take").code).toBe(0)
    world.git("rebase", "main")
    expect(world.read("fixtures/provenance/apps_three.ts.md")).toContain(fixture("apps/three.ts"))
    expect(world.changes("--proof", old).code).toBe(0)
    expect(world.changes("--check").code).toBe(0)
    world.git("switch", "-q", "-c", "edits", "main~2")
    world.edit("fixtures/README.md", fixture("apps/two.ts"), fixture("apps/two.ts", "sorted"))
    world.commit("another text")
    expect(world.changes("--take")).toMatchObject({ code: 1, out: expect.stringContaining("fixtures/README.md: changed: | `apps/two.ts`") })
  })

  it.each<[string, (w: World, row: string) => void]>([
    ["with the table, as the branch had it", (w, row) => w.put("fixtures/README.md", FIXTURES([row]))],
    ["alone, where the table was", (w, row) => w.put("fixtures/README.md", `${w.read("fixtures/README.md")}\n${row}\n`)],
    ["under the table of the folders", (w, row) => w.put("fixtures/README.md", `| Directory | Holds | Consumers |\n| --- | --- | --- |\n| \`apps/\` | a | b |\n${row}\n`)],
  ])("a branch that was rebased without --take is red while its row stands in the old place: %s", (_, leave) => {
    const { world } = begun(() => {})
    world.git("switch", "-q", "main")
    world.changes("--move", "fixtures")
    world.commit("move fixtures")
    expect(world.changes("--check").code).toBe(0)
    leave(world, fixture("apps/three.ts"))
    const { code, out } = world.changes("--check")
    expect(code).toBe(1)
    expect(out.match(/the row of/g)).toHaveLength(1)
    expect(out).toContain("the row of `apps/three.ts` is a file of its own now, fixtures/provenance/apps_three.ts.md. Before the rebase of the branch, run node scripts/spec-changes.mjs --take")
  })

  const [ONE, TWO] = [fixture("apps/one.ts"), fixture("apps/two.ts")]
  const FILE = "fixtures/provenance/apps_two.ts.md"
  it.each<[string, string, (w: World) => void, (w: World) => void, string | null]>([
    ["changed by the branch and settled", fixture("apps/two.ts", "sorted"), () => {}, (w) => w.edit(FILE, TWO, fixture("apps/two.ts", "sorted")), null],
    ["changed by the branch and forgotten", fixture("apps/two.ts", "sorted"), () => {}, () => {}, "MISSING of the branch: fixtures/README.md: | `apps/two.ts`"],
    ["changed by the branch and settled with other words", fixture("apps/two.ts", "sorted"), () => {}, (w) => w.edit(FILE, TWO, fixture("apps/two.ts", "sort")), `MISSING of main: ${FILE} is another one`],
    ["changed by both, with the text of the branch", fixture("apps/two.ts", "sorted"), (w) => w.edit(FILE, TWO, fixture("apps/two.ts", "frozen")), (w) => w.edit(FILE, "frozen", "sorted"), `MISSING of main: ${FILE} is another one`],
    ["taken out by the branch and settled", "", () => {}, (w) => w.git("rm", "-q", FILE), null],
    ["taken out by the branch and forgotten", "", () => {}, () => {}, `BACK AGAIN, though the branch took it out: ${FILE}`],
    ["changed by main only, and lost", TWO, (w) => w.edit(FILE, TWO, fixture("apps/two.ts", "frozen")), (w) => w.edit(FILE, "frozen", "none"), `MISSING of main: ${FILE} is another one`],
  ])("the proof on the row of a fixture: %s", (_, row, onMain, settle, message) => {
    const { world, old } = begun((w) => {
      w.edit("fixtures/README.md", `${ONE}\n${TWO}`, [ONE, row].filter(Boolean).join("\n"))
      w.put("src/of-the-branch.ts", "")
      w.commit("the row")
    })
    world.git("switch", "-q", "main")
    world.changes("--move", "fixtures")
    world.commit("move fixtures")
    onMain(world)
    world.put("src/of-main.ts", "")
    world.commit("main goes on")
    world.git("switch", "-q", "work")
    world.changes("--take")
    // The conflict of the table is settled for main, the row is settled in its file.
    world.git("rebase", "-X", "ours", "main")
    world.git("checkout", "main", "--", "fixtures/README.md")
    settle(world)
    world.put("src/settled.ts", "")
    world.commit("settled")
    const { code, out } = world.changes("--proof", old)
    if (message === null) expect({ code, out }).toEqual({ code: 0, out: expect.stringContaining("nothing is missing") })
    else expect({ code, out }).toEqual({ code: 1, out: expect.stringContaining(message) })
  })

  it.each([
    ["a line of the branch", (w: World) => w.edit("spec/a.md", "The body, longer.", "The body."), "of the branch: spec/a.md: The body, longer."],
    ["a row of the branch", (w: World) => w.edit("spec/changes/CCR-EL-010.md", "§1 has a longer body", "§1"), "of the branch: spec/a.md: > | Change History"],
    ["a row of main", (w: World) => w.edit("spec/changes/before-records.md", "the first", "the"), "of main: spec/changes/before-records.md is another one"],
    ["a line of main", (w: World) => w.edit("spec/a.md", "The last line.", ""), "of main: spec/a.md: The last line."],
  ])("the proof after the rebase sees that %s is missing", (_, lose, message) => {
    const { world, old } = begun()
    world.changes("--take")
    world.git("rebase", "main")
    lose(world)
    world.commit("lost in a conflict")
    expect(world.changes("--proof", old)).toMatchObject({ code: 1, out: expect.stringContaining(`MISSING ${message}`) })
  })
})
