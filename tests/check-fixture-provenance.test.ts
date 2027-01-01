import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { LIST } from "../scripts/check-fixture-provenance.mjs"
import { fixtureFile, writeFixture } from "../scripts/lib/spec-changes.mjs"
import { outputOf, runCommand } from "./support/run-command.mjs"

/** The command in a small repository, whose first commit on `main` has one old folder on the list and one fixture with its file. */
const REPO = path.resolve(import.meta.dirname, "..")
const worlds: string[] = []
afterAll(() => {
  for (const root of worlds) rmSync(root, { recursive: true, force: true })
})

const OLD = "packages/front/test/fixtures/old"
const NEW = "packages/translate/test/fixtures/new"
const HEAD = "| x | test fixture | T-P0-10 | runs in Node | delivered (T-P0-10) |"

function newWorld() {
  const root = mkdtempSync(path.join(tmpdir(), "fixture-provenance-"))
  worlds.push(root)
  const put = (file: string, text = "x\n") => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
  const git = (...args: string[]) => outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: root })
  const world = {
    put,
    git,
    remove: (file: string) => rmSync(path.join(root, file), { recursive: true }),
    move: (from: string, to: string) => renameSync(path.join(root, from), path.join(root, to)),
    row: (key: string, born = "delivered (T-P0-10)") => {
      put(fixtureFile(key), writeFixture({ key, line: HEAD.replace("x", key).replace("delivered (T-P0-10)", born) }))
      return fixtureFile(key)
    },
    list: (...folders: string[]) => put(LIST, JSON.stringify({ folders })),
    commit: () => (git("add", "-A"), git("commit", "-q", "-m", "x")),
    check: () => {
      const { code, stdout, stderr } = runCommand(process.execPath, ["scripts/check-fixture-provenance.mjs"], { cwd: root })
      return { code, out: `${stdout}${stderr}` }
    },
  }
  for (const file of ["scripts/check-fixture-provenance.mjs", "scripts/lib/spec-changes.mjs"]) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    cpSync(path.join(REPO, file), path.join(root, file))
  }
  git("init", "-q", "-b", "main")
  put(`${OLD}/input.ts`)
  put(`${NEW}/input.ts`)
  put(`${NEW}/src/m.ts`)
  world.row(`\`${NEW}/**\` (\`input.ts\`, \`src/{m}.ts\`)`)
  world.list(OLD)
  world.commit()
  git("switch", "-q", "-c", "work")
  return world
}
type World = ReturnType<typeof newWorld>

describe("the provenance of the fixtures", () => {
  it("is green when each folder has its file or is an old one of the list", () => {
    expect(newWorld().check()).toEqual({ code: 0, out: "fixture-provenance: ok, 1 row(s), 1 older folder(s) without one\n" })
  })

  const rows: readonly (readonly [string, (world: World) => void, string])[] = [
    ["a new folder without its file", (world) => world.put("packages/cli/test/fixtures/two/input.ts"), "packages/cli/test/fixtures/two: no file in fixtures/provenance/"],
    ["a new folder of tests/ without its file", (world) => world.put("tests/fixtures/two/input.ts"), "tests/fixtures/two: no file in fixtures/provenance/"],
    ["a folder whose name another one begins with", (world) => world.put("packages/translate/test/fixtures/ne/input.ts"), "packages/translate/test/fixtures/ne: no file"],
    ["a source that is gone", (world) => world.remove(`${NEW}/input.ts`), "there is no input.ts"],
    ["a source of a list in braces that is gone", (world) => world.move(`${NEW}/src/m.ts`, `${NEW}/src/n.ts`), "there is no src/m.ts"],
    ["a file for a folder that is gone", (world) => world.remove(NEW), `there is no ${NEW}`],
    ["a part of a golden that is gone", (world) => (world.put("fixtures/golden/a.elir.json"), world.row("`golden/a.elir.json` (+ `.lean`)")), "there is no .lean"],
    ["an old folder that is gone and still on the list", (world) => world.remove(OLD), `${OLD} is gone, take it off`],
    ["an old folder that has its file and is still on the list", (world) => world.row(`\`${OLD}/**\` (\`input.ts\`)`), `${OLD} has its file, take it off`],
    ["a new folder put on the list", (world) => (world.put("tests/fixtures/two/input.ts"), world.list(OLD, "tests/fixtures/two")), "tests/fixtures/two is new there. The list only gets shorter"],
  ]
  it.each(rows)("is red for %s, and says which", (_, change, message) => {
    const world = newWorld()
    change(world)
    const { code, out } = world.check()
    expect(out).toContain(message)
    expect(out.trim().split("\n").length).toBe(message.startsWith(`there is no ${NEW}`) ? 3 : 1)
    expect(code).toBe(1)
  })

  it("accepts the file written for an old folder, a pattern, the parts of a golden, and a row that tells of a superseded fixture", () => {
    const world = newWorld()
    world.row(`\`${OLD}/**\` (\`input.ts\`)`)
    world.list()
    world.put("fixtures/golden/a.elir.json")
    world.put("fixtures/golden/a.lean")
    world.row("`golden/a.elir.json` (+ `.lean`)")
    world.row("`packages/translate/test/recorded/<sha256>.json.gz`")
    world.row("`packages/tsir/test/fixtures/gone/**` (`input.ts`)", "superseded (T-P0-11)")
    expect(world.check()).toEqual({ code: 0, out: "fixture-provenance: ok, 5 row(s), 0 older folder(s) without one\n" })
  })

  it("holds an old folder of the repository to one sentence on why", () => {
    const { why, folders } = JSON.parse(readFileSync(path.join(REPO, LIST), "utf8"))
    expect(why).toMatch(/older than the check/)
    expect(folders).toEqual([...new Set(folders)].sort())
  })
})
