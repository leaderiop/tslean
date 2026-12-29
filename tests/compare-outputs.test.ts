import { spawn } from "node:child_process"
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, unlinkSync, utimesSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { difference, exitCode, jsonDifference, lineDifference, report } from "../scripts/compare-outputs.mjs"
import { childrenOf } from "../packages/drt/test/support/children.ts"
import { compareOutputs, programsOf, refusePackagesAbove, unitOf, unitsNamedIn } from "../scripts/lib/output-baseline.mjs"
import { MAX_AGE_MS, prune, readBlob, readResult, sha256, writeBlob, writeResult } from "../scripts/lib/output-store.mjs"
import { pathWithFixedStartTimes } from "./support/start-times.ts"
import { outputOf, runCommand } from "./support/run-command.mjs"

/**
 * The comparison of all outputs (T-P6-390) on a small repository with stand-ins for the front end and the translator. The
 * stand-in front end joins the files of the tsconfig, with every `cat` made a `dog`; a line `!x` in a source makes it do x. The
 * values of its outcome are `!value <expression>`, its fields `!fields <expression>`, and `!raise <expression>` is thrown.
 */

const TOOL = path.resolve("scripts/compare-outputs.mjs")

const TSIR = `
import { createHash } from "node:crypto"
export const toCanonicalJson = (value) => JSON.stringify(value)
export const withContentHash = ({ contentHash: _, ...program }) => ({ ...program, contentHash: createHash("sha256").update(JSON.stringify(program)).digest("hex") })
export const decodeTsirProgram = (program) => program
`
const FRONT = `
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { withContentHash } from "../../tsir/src/index.ts"
const rule = (text) => text.replaceAll("cat", "dog")
export async function extractProgram(tsconfig, { repoRoot, onLoaded }) {
  const dir = path.dirname(path.resolve(repoRoot, tsconfig))
  const read = []
  const load = (file) => (read.push(file), readFileSync(file, "utf8"))
  let text = JSON.parse(readFileSync(path.join(repoRoot, tsconfig), "utf8")).files.map((file) => load(path.join(dir, file))).join("")
  for (const [, file] of text.matchAll(/^import "(.*)"$/gm)) text += load(path.join(dir, file))
  const asked = (what) => text.includes("!" + what)
  const given = (what) => (0, eval)("(" + (new RegExp("^!" + what + " (.*)$", "m").exec(text)?.[1] ?? "undefined") + ")")
  if (asked("installed")) load(path.join(repoRoot, "node_modules/dep/index.js"))
  if (asked("stray")) load(path.join(repoRoot, "package.json"))
  onLoaded({ sourceFiles: read.map((fileName) => ({ fileName })), errors: asked("illtyped") ? [{ code: "TSL-E001", message: "ill-typed" }] : [] })
  if (asked("throw")) throw new TypeError("no answer in " + repoRoot)
  if (asked("flaky")) throw new Error("process " + process.pid)
  if (asked("raise")) throw given("raise")
  if (asked("ended")) throw Object.assign(new Error("ended from outside"), { name: "CheckerEndedError" })
  if (asked("alternate")) {
    // One error, then another one, on each side.
    appendFileSync(process.env.TMPDIR + "/asked", "x")
    throw new Error(readFileSync(process.env.TMPDIR + "/asked", "utf8").length % 2 === 1 ? "first" : "second")
  }
  if (asked("once") && !existsSync(process.env.TMPDIR + "/once")) { writeFileSync(process.env.TMPDIR + "/once", ""); process.exit(7) }
  if (asked("die")) process.exit(7)
  if (asked("later") && existsSync(given("later"))) (0, eval)(readFileSync(given("later"), "utf8"))
  if (asked("hang")) await new Promise(() => {})
  if (asked("loop")) { writeFileSync(process.env.TMPDIR + "/loops", ""); for (;;); }
  if (asked("edit")) appendFileSync(path.join(repoRoot, "packages/front/notes.txt"), "x")
  const program = withContentHash({ modules: [{ path: tsconfig, text: rule(text) }], ...(asked("root") ? { at: repoRoot } : {}), ...(asked("env") ? { env: process.env.TSL_LEAK ?? "clean", zone: process.env.TZ } : {}) })
  return { program, outcomes: [{ decl: tsconfig, status: asked("refuse") ? "refused" : "extracted", ...(asked("root") ? { at: repoRoot } : {}), ...(asked("value") ? { value: given("value") } : {}) }], ...given("fields") }
}
`
const TRANSLATE = `
export function translate(modules) {
  const [{ path, text }] = modules
  if (text.includes("!fatal")) process.exit(7)
  if (text.includes("!untranslatable")) throw new Error("no Lean")
  const defects = text.includes("!defect") ? [{ id: path, error: new Error("a defect") }] : []
  return { files: { "Root.lean": "-- lean\\n" + text }, declarations: new Map([[path, { status: "translated", by: new Map([["size", 1n]]), zero: -0 }]]), projectRefusals: [], defects }
}
`

let dir: string
let root: string
const log: string[] = []

const put = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  writeFileSync(path.join(root, file), text)
}
const edit = (file: string, from: string, to: string) => {
  const text = readFileSync(path.join(root, file), "utf8")
  expect(text).toContain(from)
  put(file, text.replace(from, to))
}
const git = (...args: string[]) => outputOf("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: root }).trim()
const commit = () => {
  git("add", "-A")
  git("commit", "-qm", "x")
  return git("rev-parse", "HEAD")
}
const A = "packages/front/test/fixtures/a"
const B = "packages/translate/test/fixtures/b"
const C = "fixtures/c"
const fixture = (at: string, text: string, files = ["input.ts"]) => {
  put(`${at}/tsconfig.json`, JSON.stringify({ files }))
  put(`${at}/input.ts`, text)
}
const store = () => path.join(dir, "cache", "tslean", "output-baseline")
/** The store judges an age by the clock of its process, and a file system has its own: what is new here is new by the first one. So is the
 * mark of the last cleaning, which says that no comparison of these tests cleans the store. */
const stampedNow = (file: string): void => utimesSync(file, new Date(), new Date())
type Options = Partial<Parameters<typeof compareOutputs>[0]>
const compare = (options: Options = {}) => {
  log.length = 0
  return compareOutputs({ root, base: "HEAD", parts: 2, store: store(), log: (line: string) => log.push(line), ...options })
}
const ran = async (options: Options = {}) => {
  const { before, after } = await compare(options)
  return [before.ran, after.ran]
}
const names = (result: { changed: readonly { program: string }[] }) => result.changed.map(({ program }) => path.dirname(program))
const kinds = (result: { changed: readonly { parts: readonly { kind: string; name: string }[] }[] }) => result.changed.map(({ parts }) => parts.map(({ kind, name }) => `${kind} ${name}`))
/** The processes that run programs for the process `pid`. */
const workers = (pid = process.pid) => childrenOf(pid).filter(({ args }) => args.includes("output-worker.mjs") && args.includes(store()))
/** Running: neither gone nor a zombie nobody has waited for yet. Not of a list of all processes: no other one is looked at. */
const running = ({ pid }: { readonly pid: number }): boolean => /^[^Z]/.test(runCommand("ps", ["-o", "stat=", "-p", String(pid)]).stdout)
const stored = (area: string) => {
  const top = path.join(store(), area)
  return existsSync(top) ? readdirSync(top, { recursive: true, encoding: "utf8" }).filter((name) => /\.(?:gz|json)$/.test(name)).map((name) => path.join(top, name)) : []
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "tsl-outputs-")))
  root = path.join(dir, "repo")
  vi.stubEnv("TMPDIR", path.join(dir, "tmp"))
  vi.stubEnv("PATH", pathWithFixedStartTimes(dir))
  mkdirSync(path.join(dir, "tmp"))
  mkdirSync(root)
  mkdirSync(store(), { recursive: true })
  writeFileSync(path.join(store(), "pruned"), "")
  stampedNow(path.join(store(), "pruned"))
  put(".gitignore", "node_modules/\n")
  put("package.json", JSON.stringify({ name: "demo", scripts: { check: "x" } }))
  put("pnpm-lock.yaml", "one\n")
  for (const [name, text, file] of [["tsir", TSIR, "index"], ["front", FRONT, "extract"], ["translate", TRANSLATE, "index"]] as const) {
    put(`packages/${name}/package.json`, JSON.stringify({ name: `@ts-lean/${name}`, type: "module", dependencies: name === "tsir" ? {} : { "@ts-lean/tsir": "workspace:*" } }))
    put(`packages/${name}/src/${file}.ts`, `// @ts-nocheck\n${text}`)
  }
  put("node_modules/.pnpm/lock.yaml", "")
  put("node_modules/dep/index.js", "1")
  // The start scripts of pnpm name the worktree.
  put("node_modules/.bin/dep", `exec ${root}/node_modules/dep/index.js`)
  fixture(A, "a cat\n")
  fixture(B, "b\n")
  fixture(C, "c\n")
  git("init", "-qb", "main")
  commit()
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

describe("what is reported", () => {
  it("nothing, where nothing changed", async () => {
    const result = await compare()
    expect(result).toMatchObject({ programs: 3, changed: [], added: [], removed: [], notCompared: [], unfinished: [], throwing: [], unlike: [], unsteady: [], before: { ran: 3, stored: 0 }, after: { ran: 0, stored: 3 } })
  })

  it("the one program a line of a fixture changes, and only it", async () => {
    edit(`${B}/input.ts`, "b", "b cat")
    const result = await compare()
    expect(names(result)).toEqual([B])
    expect(kinds(result)).toEqual([["TSIR front", "Lean translate"]])
    expect(result.after).toEqual({ ran: 1, stored: 2 })
  })

  it("the one program a line of the front end changes, and only it", async () => {
    await compare()
    edit("packages/front/src/extract.ts", '"dog"', '"cow"')
    const result = await compare()
    expect(names(result)).toEqual([A])
    expect(result.changed[0]?.parts.map(({ to }) => to)).toEqual([expect.stringContaining("a cow"), expect.stringContaining("a cow")])
    // Every program goes through the changed front end, and one TSIR document through the translator.
    expect(log).toEqual(["the worktree: 3 of 3 programs to run (front)", "the worktree: 1 of 3 programs to run (translate)"])
  })

  it("a change of the translator, without the front end", async () => {
    await compare()
    edit("packages/translate/src/index.ts", "-- lean", "-- Lean")
    const result = await compare()
    expect(kinds(result)).toEqual([["Lean translate"], ["Lean translate"], ["Lean translate"]])
    expect(log).toEqual(["the worktree: 3 of 3 programs to run (translate)"])
  })

  it("a change of the outcome alone, and what each package makes of it", async () => {
    edit("packages/front/src/extract.ts", '"extracted"', '"typeOnly"')
    expect(kinds(await compare())).toEqual([["outcome front"], ["outcome front"], ["outcome front"]])
    expect((await compare({ stage: "translate" })).changed).toEqual([])
    edit("packages/translate/src/index.ts", '"translated"', '"done"')
    const translated = await compare({ stage: "translate" })
    expect(kinds(translated)).toEqual([["outcome translate"], ["outcome translate"], ["outcome translate"]])
    expect(translated.changed[0]?.parts[0]?.to).toBe(`declarations Map ["${C}/tsconfig.json",{"status":"done","by":Map[["size",1n]],"zero":-0}]\nprojectRefusals []`)
    expect(kinds(await compare({ stage: "front", filters: [A, C] }))).toEqual([["outcome front"], ["outcome front"]])
  })

  it("the front end alone does not start the translator", async () => {
    edit("packages/translate/src/index.ts", "-- lean", "-- Lean")
    expect((await compare({ stage: "front" })).changed).toEqual([])
    expect(log).toEqual([expect.stringContaining("3 of 3 programs to run (front)")])
  })

  it("the errors of a program TypeScript rejects, and its TSIR all the same", async () => {
    edit(`${A}/input.ts`, "a cat", "a cat\n!illtyped")
    const [change] = (await compare()).changed
    expect(change?.parts.map(({ kind, to }) => [kind, to])).toEqual([["outcome", expect.stringContaining("ill-typed")], ["TSIR", expect.stringContaining("a dog")], ["Lean", expect.stringContaining("a dog")]])
  })

  it("a program only one side has is no change", async () => {
    fixture("fixtures/d", "d\n")
    rmSync(path.join(root, C), { recursive: true })
    const result = await compare()
    expect(result).toMatchObject({ programs: 3, changed: [], added: [{ program: "fixtures/d/tsconfig.json", why: null }], removed: [`${C}/tsconfig.json`] })
    expect(exitCode(result)).toBe(0)
    expect(report(result, { base: "1", head: null, lines: 3 }).split("\n").slice(0, -1)).toEqual(["new: fixtures/d/tsconfig.json", `gone: ${C}/tsconfig.json`])
  })

  it.each([
    ["dies", "die", 2, "front ends its process (its process ended with 7: )"],
    ["had its TypeScript process ended", "ended", 2, "front ends its process (its process ended with 1: ended from outside)"],
    ["has an error of the translator beside its result", "defect", 2, 'translate gives an error of its own beside its result: Error {"name":"Error","message":"a defect"}'],
    ["has no end", "loop", 3, "front does not end within 0.5 s of processor time"],
    ["throws", "throw", 0, 'front throws TypeError {"name":"TypeError","message":"no answer in <root>"}'],
  ])("a new program that %s is named with what became of it (T-P6-562)", async (_what, how, code, why) => {
    fixture("fixtures/d", `!${how}\n`)
    const result = await compare({ filters: ["fixtures/d"], limits: { front: how === "loop" ? 0.5 : 30, translate: 30 } })
    expect(result.added).toMatchObject([{ program: "fixtures/d/tsconfig.json", why }])
    expect(exitCode(result)).toBe(code)
    expect(report(result, { base: "1", head: null, lines: 3 }).split("\n")[0]).toBe(`new: fixtures/d/tsconfig.json, no output: ${why}`)
  })

  it("two commits, whatever the worktree holds", async () => {
    const base = git("rev-parse", "HEAD")
    edit(`${B}/input.ts`, "b", "b cat")
    const head = commit()
    edit(`${C}/input.ts`, "c", "c cat")
    expect(names(await compare({ base, head }))).toEqual([B])
    expect(names(await compare({ base }))).toEqual([C, B].sort())
    expect(names(await compare({ base: head, head: base }))).toEqual([B])
  })

  it("no program by that name is an error", async () => {
    await expect(compare({ filters: ["nowhere"] })).rejects.toThrow("no program")
  })
})

describe("a result is used again only when nothing that made it changed", () => {
  it("the second agent on a commit runs nothing, in a worktree of its own too", async () => {
    edit(`${A}/input.ts`, "a cat", "a cat\n!root")
    commit()
    expect(await ran()).toEqual([3, 0])
    expect(await ran()).toEqual([0, 0])
    const other = path.join(dir, "other")
    git("worktree", "add", "-q", other)
    outputOf("cp", ["-a", path.join(root, "node_modules"), other])
    writeFileSync(path.join(other, "node_modules/.bin/dep"), `exec ${other}/node_modules/dep/index.js`)
    expect(await ran({ root: other })).toEqual([0, 0])
    // A text names no checkout, and neither does the content hash made over it.
    expect(await compare({ root: other, fresh: true })).toMatchObject({ changed: [], unlike: [], before: { ran: 3 }, after: { ran: 3 } })
  })

  it("a link, and what pnpm links into a package, are the same in a commit and on the disk", async () => {
    symlinkSync("input.ts", path.join(root, A, "link.ts"))
    commit()
    put("packages/front/node_modules/dep/index.js", "2")
    expect(await ran()).toEqual([3, 0])
    unlinkSync(path.join(root, A, "link.ts"))
    symlinkSync("tsconfig.json", path.join(root, A, "link.ts"))
    expect(await ran()).toEqual([0, 1])
  })

  it("two programs of one directory are two results", async () => {
    put(`${A}/other.ts`, "other\n")
    put(`${A}/tsconfig.other.json`, JSON.stringify({ files: ["other.ts"] }))
    commit()
    expect(await ran()).toEqual([4, 0])
    edit("packages/front/src/extract.ts", '"dog"', '"cow"')
    expect((await compare()).changed.map(({ program }) => program)).toEqual([`${A}/tsconfig.json`])
  })

  it("two agents that start at once: one runs the programs", async () => {
    const [a, b] = await Promise.all([1, 2].map(() => compareOutputs({ root, base: "HEAD", parts: 1, store: store() })))
    expect([a!.before.ran, b!.before.ran].sort()).toEqual([0, 3])
  })

  it.each([
    ["an installed package", "node_modules/dep/index.js", 3],
    ["a package.json above a program", "packages/front/package.json", 3],
  ])("%s starts a new baseline or a new other side", async (_what, file) => {
    await compare()
    put(file, readFileSync(path.join(root, file), "utf8").replace("1", "2").replace('"type"', '"description":"1","type"'))
    expect(Math.max(...(await ran()))).toBe(3)
  })

  it.each(["packages/front/test/a.test.ts", "packages/cli/src/main.ts", "README.md"])("%s is in no result", async (file) => {
    await compare()
    put(file, "x\n")
    expect(await ran()).toEqual([0, 0])
  })

  it("a file git ignores counts", async () => {
    await compare()
    put(".gitignore", "node_modules/\nextra.ts\n")
    put(`${A}/extra.ts`, "x")
    expect(await ran()).toEqual([0, 1])
  })

  it.each(["packages/front/test/package.json", "packages/front/test/fixtures/node_modules/p/index.js"])("%s, above a program, is found by TypeScript", async (file) => {
    await compare()
    put(file, "{}")
    expect(await ran()).toEqual([0, 1])
  })

  it("the installed packages change while the programs run", async () => {
    const change = (when: string) => (line: string) => {
      if (line.startsWith(when)) put("node_modules/dep/index.js", when)
    }
    await expect(compare({ log: change("HEAD") })).rejects.toThrow("installed packages changed")
    await compare()
    edit(`${A}/input.ts`, "a cat", "a cow")
    await expect(compare({ log: change("the worktree") })).rejects.toThrow("changed during the run")
  })

  it("the worktree's text of a file is never read for a commit", async () => {
    const base = git("rev-parse", "HEAD")
    put("fixtures/shäred/one.ts", "one\n")
    fixture(A, 'import "../../../../../fixtures/shäred/one.ts"\n')
    const head = commit()
    fixture(A, "a cat\n")
    await compare({ base, head })
    put("fixtures/shäred/one.ts", "two\n")
    const next = commit()
    fixture(A, 'import "../../../../../fixtures/shäred/one.ts"\n')
    expect((await compare({ base: head, head: next })).changed).toMatchObject([{ program: `${A}/tsconfig.json` }])
    expect(await ran({ base: head, head: next })).toEqual([0, 0])
  })

  it("a program is made again when a fixture it leads to changes, however long the way", async () => {
    fixture(A, 'import "../../../../../fixtures/shared/one.ts"\n')
    put("fixtures/shared/one.ts", 'const next = "../far/two.ts"\n')
    put("fixtures/far/two.ts", "far\n")
    commit()
    await compare()
    put("fixtures/far/two.ts", "farther\n")
    expect(await ran()).toEqual([0, 1])
    put("fixtures/shared/one.ts", "a cat\n")
    expect(names(await compare())).toEqual([A])
  })

  it("the caller's environment does not reach a program", async () => {
    edit(`${A}/input.ts`, "a cat", "!env")
    vi.stubEnv("TSL_LEAK", "leaked")
    vi.stubEnv("TZ", "Asia/Tokyo")
    expect((await compare()).changed[0]?.parts[0]?.to).toContain('"env":"clean","zone":"UTC"')
  })

  it("a damaged or missing text and a damaged record are made again", async () => {
    await compare()
    for (const area of ["texts", "records"]) {
      for (const damage of [(file: string) => writeFileSync(file, "{}"), (file: string) => unlinkSync(file)]) {
        for (const file of stored(area)) damage(file)
        expect(await ran()).toEqual([3, 0])
        expect(await ran()).toEqual([0, 0])
      }
    }
    // A text that can be read but is another one.
    const other = writeBlob(store(), "other")
    for (const file of stored("texts")) if (!file.includes(other)) copyFileSync(path.join(store(), "texts", other.slice(0, 2), `${other}.gz`), file)
    expect(await ran()).toEqual([3, 0])
    // A record whose result was edited no longer has its sum.
    for (const file of stored("records")) writeFileSync(file, readFileSync(file, "utf8").replace(/"text":"\w+"/, `"text":"${sha256("")}"`))
    writeBlob(store(), "")
    expect(await compare({ stage: "front" })).toMatchObject({ changed: [], before: { ran: 3 }, after: { ran: 0 } })
  })

  it("--fresh runs everything, names a stored result that was wrong, and corrects it", async () => {
    await compare()
    expect(await compare({ fresh: true })).toMatchObject({ changed: [], unlike: [], before: { ran: 3 }, after: { ran: 3 } })
    const wrong = writeBlob(store(), "wrong")
    for (const file of stored("records")) {
      const { result } = JSON.parse(readFileSync(file, "utf8")) as { result: { text: string; outcome: string } }
      if (readBlob(store(), result.text)?.includes("a dog") === true && readBlob(store(), result.text)?.includes("modules") === true) writeResult(store(), path.basename(file, ".json"), { ...result, text: wrong }, Date.now())
    }
    expect((await compare({ fresh: true })).unlike).toEqual([`${A}/tsconfig.json (front)`])
    expect((await compare({ fresh: true })).unlike).toEqual([])
  })

  const later = () => path.join(dir, "later")
  // The program of A is the same, and answers another way than before (T-P6-589). What the store holds of the others counts on.
  it.each([
    ["that gets no answer", () => "process.exit(7)"],
    ["whose answer is only the second one", () => `process.getBuiltinModule("node:fs").unlinkSync(${JSON.stringify(later())}); process.exit(7)`],
  ])("after a fresh run %s, no stored result of that program counts", async (_, body) => {
    edit(`${A}/input.ts`, "a cat", `!later ${JSON.stringify(later())}`)
    commit()
    // Another program than that of the commit, which would else be asked twice.
    put(`${A}/input.ts`, `!later ${JSON.stringify(later())}\nmore\n`)
    expect(await ran()).toEqual([3, 1])
    writeFileSync(later(), body())
    await compare({ fresh: true })
    const again = existsSync(later()) ? 1 : 0
    rmSync(later(), { force: true })
    expect(await ran()).toEqual([1, again])
    expect(await ran()).toEqual([0, 0])
  })

  it("a fresh run stores what it finds, and that counts", async () => {
    await compare({ fresh: true })
    expect(await ran()).toEqual([0, 0])
  })

  it("nor the result that another run has stored for it since the fresh one began, when that one ends in an exception", async () => {
    edit(`${A}/input.ts`, "a cat", `!later ${JSON.stringify(later())}`)
    // Not committed: a program of both sides is asked, and marked, by each of them.
    await compare()
    const [first, reached, go] = ["first", "reached", "go"].map((name) => path.join(dir, name)) as [string, string, string]
    // A program without an answer is asked once more, and marked again before that. This is about the second time.
    writeFileSync(later(), `const fs = process.getBuiltinModule("node:fs"); if (!fs.existsSync(${JSON.stringify(first)})) { fs.writeFileSync(${JSON.stringify(first)}, ""); process.exit(7) } fs.writeFileSync(${JSON.stringify(reached)}, ""); while (!fs.existsSync(${JSON.stringify(go)})) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); fs.appendFileSync(${JSON.stringify(path.join(root, "packages/front/notes.txt"))}, "x"); process.exit(7)`)
    const fresh = compare({ fresh: true, parts: 1 })
    while (!existsSync(reached)) await sleep(50)
    for (const file of stored("records")) {
      const { result } = JSON.parse(readFileSync(file, "utf8")) as { readonly result: { readonly text: string | null; readonly outcome: string } }
      writeResult(store(), path.basename(file, ".json"), result, Date.now() + 1)
    }
    writeFileSync(go, "")
    await expect(fresh).rejects.toThrow("a file changed during the run")
    rmSync(path.join(root, "packages/front/notes.txt"))
    rmSync(later())
    expect(await ran()).toEqual([0, 1])
  })

  it("after a fresh run that ends in an exception, only what had been given again counts", async () => {
    edit(`${A}/input.ts`, "a cat", `!later ${JSON.stringify(later())}`)
    commit()
    await compare()
    // A file of the front end changes in the middle, so the comparison cannot be made.
    writeFileSync(later(), `process.getBuiltinModule("node:fs").appendFileSync(${JSON.stringify(path.join(root, "packages/front/notes.txt"))}, "x"); process.exit(7)`)
    await expect(compare({ fresh: true })).rejects.toThrow("a file changed during the run")
    rmSync(path.join(root, "packages/front/notes.txt"))
    rmSync(later())
    expect(await ran()).toEqual([1, 0])
  })

  it.each(["SIGTERM", "SIGKILL"] as const)("after a fresh run that %s ends, no stored result counts of the program that ran", async (signal) => {
    edit(`${A}/input.ts`, "a cat", `!later ${JSON.stringify(later())}`)
    commit()
    await compare()
    const reached = path.join(dir, "reached")
    writeFileSync(later(), `process.getBuiltinModule("node:fs").writeFileSync(${JSON.stringify(reached)}, ""); for (;;);`)
    const child = spawn(process.execPath, [TOOL, "--fresh", "--jobs", "1"], { cwd: root, stdio: "ignore", env: { ...process.env, XDG_CACHE_HOME: path.join(dir, "cache") } })
    const ended = new Promise((resolve) => child.on("exit", resolve))
    while (!existsSync(reached)) await sleep(50)
    const started = workers(child.pid)
    child.kill(signal)
    await ended
    while (started.some(running)) await sleep(50)
    rmSync(later())
    expect(await ran()).toEqual([1, 0])
  })

  it("another installation is installed for the commit, not borrowed from the worktree", async () => {
    const bin = path.join(dir, "bin")
    mkdirSync(bin)
    writeFileSync(path.join(bin, "pnpm"), `#!/bin/sh\necho "$*" >> ${dir}/pnpm.log\nmkdir -p node_modules/.pnpm\ntouch node_modules/.pnpm/lock.yaml\n`)
    chmodSync(path.join(bin, "pnpm"), 0o755)
    vi.stubEnv("PATH", `${bin}:${process.env.PATH}`)
    edit("package.json", '"x"', '"y"')
    expect(await ran()).toEqual([3, 3])
    expect(existsSync(path.join(dir, "pnpm.log"))).toBe(false)
    put("pnpm-lock.yaml", "two\n")
    expect(await ran()).toEqual([3, 0])
    expect(readFileSync(path.join(dir, "pnpm.log"), "utf8")).toBe("install --offline --frozen-lockfile --ignore-scripts\n")
    // The usual TMPDIR of an agent is in its worktree: the commit's programs would find the packages of the worktree above them.
    vi.stubEnv("TMPDIR", path.join(root, ".tmp"))
    mkdirSync(path.join(root, ".tmp"))
    await expect(compare()).rejects.toThrow("set TMPDIR")
    put("pnpm-lock.yaml", "one\n")
    expect(await ran({ fresh: true })).toEqual([3, 3])
    // A patch and the settings of pnpm decide what is installed, too.
    vi.stubEnv("TMPDIR", path.join(dir, "tmp"))
    for (const file of ["patches/dep.patch", ".npmrc"]) {
      rmSync(path.join(dir, "pnpm.log"))
      put(file, "x\n")
      await compare({ fresh: true, filters: [A] })
      expect(existsSync(path.join(dir, "pnpm.log")), file).toBe(true)
      rmSync(path.join(root, file))
    }
    // Those of any other directory are never the right ones.
    vi.stubEnv("TMPDIR", path.join(dir, "elsewhere", "tmp"))
    mkdirSync(path.join(dir, "elsewhere", "tmp"), { recursive: true })
    mkdirSync(path.join(dir, "elsewhere", "node_modules"))
    await expect(compare({ fresh: true })).rejects.toThrow("set TMPDIR")
  })
})

describe("a result that cannot be trusted is not stored", () => {
  it("a program that read a source outside its key runs every time", async () => {
    edit(`${A}/input.ts`, "a cat", "!stray")
    commit()
    expect(await ran()).toEqual([3, 1])
    expect(await ran()).toEqual([1, 1])
  })

  it("code outside the packages a stage depends on is an error", async () => {
    put("packages/other/x.ts", "export const x = 1\n")
    edit("packages/front/src/extract.ts", "// @ts-nocheck", '// @ts-nocheck\nimport "../../other/x.ts"')
    await expect(compare()).rejects.toThrow("packages/other/x.ts")
    put("packages/front/test/y.ts", "export const y = 1\n")
    edit("packages/front/src/extract.ts", "../../other/x.ts", "../test/y.ts")
    await expect(compare()).rejects.toThrow("packages/front/test/y.ts")
  })

  it("a file that changes during the run stops the comparison", async () => {
    edit(`${A}/input.ts`, "a cat", "!edit")
    await expect(compare()).rejects.toThrow("changed during the run")
    const kept = stored("records")
    expect(kept).toHaveLength(6)
    await expect(compare()).rejects.toThrow("changed during the run")
    expect(stored("records")).toEqual(kept)
  })

  it("an edit that is taken back during the run is seen too", async () => {
    const file = path.join(root, C, "input.ts")
    edit(`${A}/input.ts`, "a cat", "a cow")
    const comparison = compareOutputs({ root, base: "HEAD", parts: 1, store: store(), log: (line: string) => {
      if (line.startsWith("the worktree")) writeFileSync(file, readFileSync(file))
    } })
    await expect(comparison).rejects.toThrow("changed during the run")
  })

  it("an error a program throws twice is its outcome; the TSIR of the other side stays", async () => {
    edit(`${A}/input.ts`, "a cat", "!throw")
    const result = await compare()
    expect(result.changed[0]?.parts.map(({ kind, name, to }) => [kind, name, to])).toEqual([["outcome", "front", 'front throws TypeError {"name":"TypeError","message":"no answer in <root>"}'], ["TSIR", "front", null], ["outcome", "translate", null], ["Lean", "translate", null]])
    expect(await ran()).toEqual([0, 0])
    edit(`${A}/input.ts`, "!throw", "!untranslatable")
    expect((await compare()).changed[0]?.parts.at(-1)).toMatchObject({ kind: "Lean", to: null })
    expect(await ran()).toEqual([0, 0])
  })

  it("a translation with an error of the translator is not compared: what it made beside the error is not looked at (T-P6-562)", async () => {
    const why = 'translate gives an error of its own beside its result: Error {"name":"Error","message":"a defect"}'
    edit(`${A}/input.ts`, "a cat", "!defect")
    expect((await compare()).notCompared).toEqual([{ program: `${A}/tsconfig.json`, stage: "translate", before: null, after: why }])
    commit()
    // The outcome beside it changes, and nobody would say so.
    edit("packages/translate/src/index.ts", "zero: -0", "zero: 0")
    const result = await compare({ filters: [A] })
    expect(result).toMatchObject({ changed: [], throwing: [], notCompared: [{ before: why, after: why }] })
    expect(exitCode(result)).toBe(2)
  })

  const DIED = "front ends its process (its process ended with 7: )"
  const second = 'front throws Error {"name":"Error","message":"second"}'
  it.each([
    ["dies", "die", DIED],
    ["throws two different errors, the same two on both sides", "alternate", second],
    ["throws another error each time", "flaky", expect.stringContaining("front throws Error")],
  ])("a program that %s is not compared and not stored, whatever changed", async (_what, how, failure) => {
    edit(`${A}/input.ts`, "a cat", `!${how} cat`)
    fixture(B, "b cat\n")
    commit()
    const silent = { program: `${A}/tsconfig.json`, stage: "front", before: failure, after: failure }
    expect(await compare()).toMatchObject({ changed: [], notCompared: [silent], throwing: [], unsteady: [`${A}/tsconfig.json (front)`], before: { ran: 3 }, after: { ran: 1 } })
    edit("packages/front/src/extract.ts", '"dog"', '"cow"')
    const result = await compare()
    expect(result).toMatchObject({ notCompared: [silent], before: { ran: 1 }, after: { ran: 3 } })
    // What the others say is still said.
    expect(names(result)).toEqual([B])
    // The output of the translator is not known either.
    expect((await compare({ stage: "translate", filters: [A] })).notCompared).toEqual([silent])
  })

  it("a program that hangs is not compared", async () => {
    edit(`${A}/input.ts`, "a cat", "!hang")
    commit()
    const { notCompared, changed } = await compare({ filters: [A], stage: "front", hangs: () => 300 })
    expect(notCompared).toEqual([{ program: `${A}/tsconfig.json`, stage: "front", before: "front ends its process (it waited without an end)", after: "front ends its process (it waited without an end)" }])
    expect(changed).toEqual([])
    expect(workers()).toEqual([])
  })

  it("a program with an answer on one side only is not compared, and no change", async () => {
    edit(`${A}/input.ts`, "a cat", "!die")
    expect(await compare()).toMatchObject({ changed: [], notCompared: [{ before: null, after: DIED }] })
    commit()
    edit(`${A}/input.ts`, "!die", "a cat")
    expect(await compare()).toMatchObject({ changed: [], notCompared: [{ before: DIED, after: null }] })
  })

  it("a translator that dies leaves the TSIR compared", async () => {
    edit(`${A}/input.ts`, "a cat", "!fatal")
    const result = await compare()
    expect(result.notCompared).toEqual([{ program: `${A}/tsconfig.json`, stage: "translate", before: null, after: "translate ends its process (its process ended with 7: )" }])
    expect(kinds(result)).toEqual([["TSIR front"]])
    expect((await compare({ stage: "front" })).notCompared).toEqual([])
  })

  it("a program that dies once and then answers is compared by its answer", async () => {
    edit(`${A}/input.ts`, "a cat", "!once")
    commit()
    expect(await compare()).toMatchObject({ changed: [], notCompared: [], unsteady: [`${A}/tsconfig.json (front)`], before: { ran: 3 }, after: { ran: 1 } })
  })

  it("a program that throws on both sides has no output to compare, and is counted", async () => {
    edit(`${A}/input.ts`, "a cat", "!throw")
    fixture(B, "!untranslatable\n")
    expect((await compare()).throwing).toEqual([])
    commit()
    expect(await compare()).toMatchObject({ changed: [], notCompared: [], throwing: [{ program: `${A}/tsconfig.json`, stage: "front" }, { program: `${B}/tsconfig.json`, stage: "translate" }], after: { ran: 0 } })
    expect((await compare({ stage: "front" })).throwing).toEqual([{ program: `${A}/tsconfig.json`, stage: "front" }])
    // Two stages that throw, one on each side, are a change.
    fixture(A, "!untranslatable\n")
    expect(await compare({ filters: [A] })).toMatchObject({ changed: [{ program: `${A}/tsconfig.json` }], throwing: [] })
  })

  it("a program may read an installed package, and code may load one", async () => {
    edit(`${A}/input.ts`, "a cat", "!installed")
    edit("packages/front/src/extract.ts", "// @ts-nocheck", '// @ts-nocheck\nimport "../../../node_modules/dep/index.js"')
    commit()
    expect(await ran()).toEqual([3, 0])
    expect(await ran()).toEqual([0, 0])
  })

  it("a program without an end is an outcome of its own", async () => {
    const limits = { front: 0.5, translate: 0.5 }
    edit(`${A}/input.ts`, "a cat", "!loop")
    const first = await compare({ limits })
    expect(first.changed[0]?.parts[0]?.to).toBe("front does not end within 0.5 s of processor time")
    expect(first.unfinished).toEqual([])
    commit()
    expect(await compare({ limits })).toMatchObject({ changed: [], unfinished: [{ program: `${A}/tsconfig.json`, stage: "front" }], before: { ran: 0 }, after: { ran: 0 } })
    // Another limit is another question.
    expect(await ran({ limits: { front: 0.6, translate: 0.5 } })).toEqual([3, 0])
  })

  it("a comparison that fails leaves no process running", async () => {
    edit(`${A}/input.ts`, "a cat", "!loop")
    put("packages/other/x.ts", "export const x = 1\n")
    edit("packages/front/src/extract.ts", "// @ts-nocheck", '// @ts-nocheck\nimport "../../other/x.ts"')
    await expect(compare()).rejects.toThrow("packages/other/x.ts")
    await sleep(500)
    expect(workers()).toEqual([])
  })
})

describe("the outcome holds every value in full", () => {
  /** One program for each pair: its outcome before, and after. */
  const pairs = (how: string, list: readonly (readonly [string, string])[]) => {
    list.forEach(([from], index) => fixture(`fixtures/v${index}`, `!${how} ${from}\n`))
    commit()
    list.forEach(([, to], index) => fixture(`fixtures/v${index}`, `!${how} ${to}\n`))
    return compare({ stage: "front", filters: ["fixtures/v"] })
  }
  const outcomes = (result: Awaited<ReturnType<typeof compare>>) => result.changed.map(({ program, parts }) => [program, parts.find(({ kind }) => kind === "outcome")?.to])

  it("two values that are not the same are a change", async () => {
    const list = [
      ["[undefined]", "[null]", "[null]"],
      ["{}", "{ a: undefined }", '{"a":undefined}'],
      ["undefined", '"undefined"', '"undefined"'],
      ["1", "NaN", "NaN"],
      ["null", "Infinity", "Infinity"],
      ["0", "-0", "-0"],
      ["1", "1n", "1n"],
      ["[[1]]", "new Set([[1]])", "Set[[1]]"],
      ["new Set([1])", "new Set([2])", "Set[2]"],
      ["{ Map: [[1, 2]] }", "new Map([[1, 2]])", "Map[[1,2]]"],
      ['new Error("one")', 'new Error("two")', 'Error {"name":"Error","message":"two"}'],
      ['new Error("one")', 'new TypeError("one")', 'TypeError {"name":"TypeError","message":"one"}'],
      ['new Error("one")', 'new Error("one", { cause: 1 })', 'Error {"name":"Error","message":"one","cause":1}'],
      ['"1970-01-01T00:00:00.000Z"', "new Date(0)", "Date(0)"],
      ["/a/", "/a/g", 'RegExp("/a/g",0)'],
      ["{}", "Object.defineProperty({}, 'a', { value: 1 })", '{"a":1}'],
      ["{}", "Object.assign(Object.create(null), { a: 1 })", '{"a":1}'],
    ] as const
    const result = await pairs("value", list.map(([from, to]) => [from, to]))
    expect(new Map(outcomes(result) as [string, string][])).toEqual(new Map(list.map(([, , text], index) => {
      const program = `fixtures/v${index}/tsconfig.json`
      return [program, `projectErrors []\noutcomes[] {"decl":"${program}","status":"extracted","value":${text}}`]
    })))
  })

  it("a list, a map, one item and none are not the same field", async () => {
    const result = await pairs("fields", [["{ x: [] }", "{}"], ["{ x: [] }", "{ x: new Map() }"], ["{ x: 1 }", "{ x: [1] }"], ["{ x: [[1, 2]] }", "{ x: new Map([[1, 2]]) }"]])
    expect(outcomes(result).map(([, text]) => text?.split("\n")[2])).toEqual([undefined, "x Map[]", "x[] 1", "x Map [1,2]"])
  })

  /** `depth` pairs, each of the one below it twice: 2^depth ways to the end. As source text. */
  const chain = (depth: number, end: string) => `(() => { let x = ${end}; for (let i = 0; i < ${depth}; i++) x = [x, x]; return x })()`

  it("a chain of 40 pairs has an end, is compared, and a change at its end is found (T-P6-562)", async () => {
    const limits = { front: 5, translate: 5 }
    fixture(A, `!value ${chain(40, '"here"')}\n`)
    commit()
    expect(await compare({ stage: "front", filters: [A], limits })).toMatchObject({ changed: [], unfinished: [] })
    fixture(A, `!value ${chain(40, '"gone"')}\n`)
    const result = await compare({ stage: "front", filters: [A], limits })
    expect(result.unfinished).toEqual([])
    expect(outcomes(result)).toHaveLength(1)
    expect(outcomes(result)[0]?.[1]?.length).toBeLessThan(40_000)
  })

  it("a part that is shared reads as its copies do, and the root is not in the name of a long value", async () => {
    // Below, at and above the length from which a value is written once.
    const long = (end: string) => `{ at: ${end}, text: "${"x".repeat(5000)}" }`
    const result = await pairs("value", [
      [`(() => { const x = ${long("1")}; return [x, x] })()`, `[${long("1")}, ${long("1")}]`],
      [`[${long("1")}, ${long("2")}]`, `[${long("2")}, ${long("1")}]`],
      [chain(12, '"a"'), `[${chain(11, '"a"')}, ${chain(11, '"a"')}]`],
    ])
    // The TSIR of the stand-in has the source, so only the outcomes say what was read.
    expect(outcomes(result).filter(([, text]) => text !== undefined).map(([program]) => program)).toEqual(["fixtures/v1/tsconfig.json"])
    // A long value that holds the path of the checkout: the commit has a checkout of its own, the worktree is another one.
    fixture(A, `!value { at: { file: process.cwd(), text: "${"x".repeat(5000)}" } }\n`)
    commit()
    expect(await compare({ stage: "front", filters: [A], base: "HEAD~1" })).toMatchObject({ changed: [{ program: `${A}/tsconfig.json` }] })
    expect(await compare({ stage: "front", filters: [A], fresh: true })).toMatchObject({ changed: [], unlike: [] })
  })

  it("a long value stands once, below the fields that name it, and an item of a list in full", async () => {
    const text = "x".repeat(5000)
    const result = await pairs("fields", [["{}", `(() => { const x = { text: "${text}" }; return { a: [x, [x]], b: { x } } })()`]])
    const written = `{"text":"${text}"}`
    expect(outcomes(result)[0]?.[1]?.split("\n").slice(2)).toEqual([`a[] ${written}`, `a[] [#${sha256(written)}]`, `b {"x":#${sha256(written)}}`, `#${sha256(written)} = ${written}`])
  })

  it("whatever is thrown is told in full", async () => {
    const result = await pairs("raise", [['"one"', '"two"'], ['Object.assign(new Error("x"), { code: 1 })', 'Object.assign(new Error("x"), { code: 2 })']])
    expect(outcomes(result).map(([, text]) => text)).toEqual(['front throws "two"', 'front throws Error {"name":"Error","message":"x","code":2}'])
    // A long part of what is thrown stands below it, as in a result.
    const long = `{"text":"${"x".repeat(5000)}"}`
    fixture(A, `!raise Object.assign(new Error("x"), { why: ${long} })\n`)
    const { changed } = await compare({ stage: "front", filters: [A] })
    expect(changed[0]?.parts.find(({ kind }) => kind === "outcome")?.to).toBe(`front throws Error {"name":"Error","message":"x","why":#${sha256(long)}}\n#${sha256(long)} = ${long}`)
  })

  it.each([
    ["a function", "value () => 1"],
    ["a symbol", "value Symbol()"],
    ["a field named by a symbol", "value { [Symbol()]: 1 }"],
    ["a value of the class Uint8Array", "value new Uint8Array(1)"],
    ["a value of the class Array", "value [1, , 2]"],
    ["a value of the class Array", "fields { x: [1, , 2] }"],
    ["a value of the class Array", "value Object.assign([1], { index: 0 })"],
    ["a value of the class Map", "value Object.assign(new Map(), { index: 0 })"],
    ["a value of the class Set", "value Object.assign(new Set(), { index: 0 })"],
    ["a value of the class Date", "value Object.assign(new Date(0), { index: 0 })"],
    ["a value of the class RegExp", "value Object.assign(/a/, { index: 0 })"],
    ["a value that holds itself", "value (() => { const a = []; a.push(a); return a })()"],
    ["a function", "raise () => 1"],
  ])("%s, which has no text, stops the comparison: %s", async (what, how) => {
    edit(`${A}/input.ts`, "a cat", `!${how}`)
    await expect(compare({ stage: "front", filters: [A] })).rejects.toThrow(`${A}/tsconfig.json (front): its result holds ${what}`)
  })

  it.each(["value", "raise"])("a result too deep to be written stops the comparison, and is no error of the program: %s (T-P6-562)", async (how) => {
    fixture(A, `!${how} (() => { let x = 0; for (let i = 0; i < 1e5; i++) x = [x]; return x })()\n`)
    commit()
    await expect(compare({ stage: "front", filters: [A] })).rejects.toThrow(`${A}/tsconfig.json (front): writing its result ends with RangeError: Maximum call stack size exceeded`)
  })
})

describe("the command", () => {
  const start = (...args: string[]) => {
    const { code, stdout, stderr } = runCommand(process.execPath, [TOOL, ...args], { cwd: root, env: { ...process.env, XDG_CACHE_HOME: path.join(dir, "cache"), GIT_DIR: path.join(dir, "of-another-tree") } })
    return { status: code, stdout, stderr }
  }

  it("a program without an answer on both sides is exit 2, and in the last line", () => {
    fixture(A, "!die cat\n")
    fixture(B, "!throw\n")
    commit()
    const base = git("rev-parse", "--short=9", "HEAD")
    const report = (after: string) => [
      `NOT COMPARED, no answer: ${A}/tsconfig.json (front)`,
      "    before: front ends its process (its process ended with 7: )",
      "    after: front ends its process (its process ended with 7: )",
      `the same error on both sides, no output: ${B}/tsconfig.json (front)`,
      `not the same answer twice, not stored: ${A}/tsconfig.json (front)`,
      `compare-outputs: 0 of 3 programs changed (outcome 0, TSIR 0, Lean 0); 0 new, 0 gone; 1 NOT COMPARED; 1 with an error thrown on both sides; ${base} → worktree; before ${after}\n`,
    ].join("\n")
    expect(start()).toMatchObject({ status: 2, stdout: report("3 run, 0 from the store; after 1 run, 2 from the store") })
    edit("packages/front/src/extract.ts", '"dog"', '"cow"')
    expect(start()).toMatchObject({ status: 2, stdout: report("1 run, 2 from the store; after 3 run, 0 from the store") })
    // A change beside it does not hide it.
    fixture(C, "c cat\n")
    const { status, stdout } = start()
    expect(status).toBe(2)
    expect(stdout).toContain("1 of 3 programs changed")
  })

  it("a program without an end on both sides is named, and exit 3 where nothing else changed (T-P6-562)", () => {
    const result = { programs: 3, changed: [], added: [], removed: [], notCompared: [], unfinished: [{ program: "b", stage: "translate" }], throwing: [], unlike: [], unsteady: [], before: { ran: 0, stored: 3 }, after: { ran: 0, stored: 3 } }
    expect(exitCode(result)).toBe(3)
    expect(exitCode({ ...result, unfinished: [] })).toBe(0)
    expect(exitCode({ ...result, unfinished: [], throwing: [{ program: "c", stage: "front" }] })).toBe(0)
    expect(exitCode({ ...result, changed: [{ program: "a", parts: [] }] })).toBe(1)
    expect(exitCode({ ...result, notCompared: [{ program: "a", stage: "front", before: null, after: null }] })).toBe(2)
    expect(exitCode({ ...result, unlike: ["a (front)"] })).toBe(2)
    const fresh = { program: "d", why: "front does not end", answered: true, ended: false }
    expect(exitCode({ ...result, changed: [{ program: "a", parts: [] }], added: [fresh] })).toBe(1)
    expect(exitCode({ ...result, changed: [{ program: "a", parts: [] }], added: [{ ...fresh, answered: false, ended: true }] })).toBe(2)
  })

  it("compares with the commit the branch started from, says what changed, and ends with one line", () => {
    const base = git("rev-parse", "--short=9", "HEAD")
    git("switch", "-qc", "task")
    expect(start()).toMatchObject({ status: 0, stdout: `compare-outputs: 0 of 3 programs changed (outcome 0, TSIR 0, Lean 0); 0 new, 0 gone; ${base} → worktree; before 3 run, 0 from the store; after 0 run, 3 from the store\n` })
    edit(`${B}/input.ts`, "b", "b cat")
    commit()
    git("branch", "-f", "elsewhere")
    const { status, stdout } = start("--lines", "1")
    expect(status).toBe(1)
    expect(stdout.split("\n")).toEqual([
      `${B}/tsconfig.json (TSIR, Lean)`,
      "  TSIR",
      '    modules[0].text: "b\\n" → "b dog\\n"',
      "  Lean",
      "    Root.lean",
      "      - b",
      "      + b dog",
      `compare-outputs: 1 of 3 programs changed (outcome 0, TSIR 1, Lean 1); 0 new, 0 gone; ${base} → worktree; before 0 run, 3 from the store; after 1 run, 2 from the store`,
      "",
    ])
    expect(start("--base", "HEAD").status).toBe(0)
    expect(start("--package", "front", "--filter", A)).toMatchObject({ status: 0, stdout: expect.stringContaining("0 of 1 program changed") })
    expect(start("--base", `${base}`, "--head", "task").stdout).toContain(`${base} → ${git("rev-parse", "HEAD").slice(0, 9)}`)
  })

  it.each([["no program", "--filter", "nowhere"], ["front or translate", "--package", "cli"], ["--jobs needs", "--jobs", "0"], ["--lines needs", "--lines", "many"], ["gone", "--base", "gone"], ["--what", "--what"]])("%s: exit 2", (why, ...args) => {
    expect(start(...args)).toMatchObject({ status: 2, stdout: "", stderr: expect.stringMatching(new RegExp(`^compare-outputs: .*${why}`)) })
  })

  it("a store that was wrong is exit 2", () => {
    start()
    const wrong = writeBlob(store(), "wrong")
    for (const file of stored("records")) writeResult(store(), path.basename(file, ".json"), { text: wrong, outcome: wrong }, Date.now())
    const { status, stdout } = start("--fresh")
    expect(status).toBe(2)
    expect(stdout).toContain(`THE STORE WAS WRONG, and is corrected: ${A}/tsconfig.json (front)`)
  })

  it.each(["SIGTERM", "SIGKILL"] as const)("leaves no process behind after %s, and no checkout", async (signal) => {
    edit(`${A}/input.ts`, "a cat", "!loop")
    commit()
    const child = spawn(process.execPath, [TOOL], { cwd: root, stdio: "ignore", env: { ...process.env, XDG_CACHE_HOME: path.join(dir, "cache") } })
    const ended = new Promise((resolve) => child.on("exit", resolve))
    while (!readdirSync(dir, { recursive: true, encoding: "utf8" }).some((name) => name.endsWith("/loops"))) await sleep(50)
    const started = workers(child.pid)
    expect(started.length).toBeGreaterThan(0)
    child.kill(signal)
    await ended
    while (started.some(running)) await sleep(50)
    if (signal === "SIGKILL") await compare({ filters: [B] })
    expect(readdirSync(path.join(dir, "tmp"))).toEqual([])
  })
})

describe("its parts", () => {
  it("a checkout with no directory above it that the worktree shares, such as one in /tmp", () => {
    expect(() => refusePackagesAbove(`/${path.basename(dir)}/checkout`, root, false)).not.toThrow()
    mkdirSync(path.join(dir, "other/node_modules"), { recursive: true })
    expect(() => refusePackagesAbove(path.join(dir, "other/checkout"), "/repo", false)).toThrow("set TMPDIR")
  })

  it("a program is a tsconfig of a fixture directory", () => {
    const files = ["packages/a/test/fixtures/x/tsconfig.json", "packages/a/test/fixtures/x/tsconfig.other.json", "fixtures/tsconfig.json", "packages/a/tsconfig.json", "packages/a/test/fixtures/x/node_modules/p/tsconfig.json", "fixtures/x/not-a-tsconfig.json"]
    expect(programsOf(new Map(files.map((file) => [file, ""])))).toEqual([files[2], files[0], files[1]])
  })

  // One by another name is a program that tests extract and no comparison sees (T-P6-562).
  it("every configuration of the compiler in a fixture directory of this repository is a program", () => {
    const files = outputOf("git", ["ls-files", "-z", "--", "fixtures/*.json", "packages/*/test/fixtures/*.json", ":!fixtures/golden/", ":!fixtures/test262/"]).split("\0").filter((file) => file !== "" && !file.includes("/node_modules/"))
    const holds = (file: string) => {
      const text = readFileSync(file, "utf8")
      // A configuration may have comments, which are no JSON.
      return /^\s*"(?:compilerOptions|extends)"\s*:/m.test(text) || /^\s*\{\s*"(?:compilerOptions|extends|files|include)"\s*:/.test(text)
    }
    const programs = programsOf(new Map(files.map((file) => [file, ""])))
    expect(programs.length).toBeGreaterThan(700)
    expect(files.filter((file) => holds(file) && !programs.includes(file))).toEqual([])
  })

  it("the directory a file is read with", () => {
    expect(["packages/a/test/fixtures/x/deep/i.ts", "packages/a/test/fixtures/*/i.ts", "packages/a/test/fixtures", "fixtures/x/y/i.ts", "fixtures", "packages/a/src/i.ts", "scripts/i.ts"].map(unitOf)).toEqual(["packages/a/test/fixtures/x", "packages/a/test/fixtures", "packages/a/test/fixtures", "fixtures/x", "fixtures", "packages/a", "scripts"])
  })

  it("every relative path in a string leads somewhere, and a package of the repository", () => {
    const text = `import "./own.ts"; it's "../../y/a.ts" // "b/../../../z/c"\nconst x = \`../../w\`; import "@ts-lean/tsir"; import "effect"; import "../../../../../../../out.ts"; "a..b"`
    expect([...unitsNamedIn("fixtures/x/v/i.ts", text)].sort()).toEqual(["fixtures/w", "fixtures/x", "fixtures/y", "fixtures/z", "packages/tsir"])
  })

  it("the difference of two lists of lines", () => {
    expect(lineDifference("a\nb\nb\nc", "a\nb\nd\ne", 1)).toEqual(["- b", "… 1 more", "+ d", "… 1 more"])
    expect(lineDifference("a\nb", "b\na", 3)).toEqual(["the same lines in another order"])
    expect(lineDifference(null, "a", 3)).toEqual(["+ a"])
    expect(lineDifference("", "x".repeat(500), 3)).toEqual([`+ ${"x".repeat(218)}…`])
  })

  it("the difference of two documents, the content hash only when it is alone", () => {
    expect(jsonDifference('{"a":[1,{"b":2}],"contentHash":"x"}', '{"a":[1,{"b":3,"c":null}],"contentHash":"y"}', 1)).toEqual(["a[1].b: 2 → 3", "… 1 more"])
    expect(jsonDifference('{"contentHash":"x"}', '{"contentHash":"y"}', 3)).toEqual(['contentHash: "x" → "y"'])
    expect(jsonDifference('{"a":[]}', '{"a":{}}', 3)).toEqual(["a: [] → {}"])
    expect(jsonDifference('{"a":null}', '{"a":{}}', 3)).toEqual(["a: null → {}"])
  })

  it("the difference of the files of a program", () => {
    const part = { kind: "Lean", name: "translate", from: '{"A":"x","B":"y","C":"z"}', to: '{"A":"x","B":"w","D":"v"}' }
    expect(difference(part, 2)).toEqual(["B", "  - y", "  + w", "C (gone)", "  - z", "… 1 more files"])
    expect(difference({ ...part, from: null }, 2)).toEqual(["none before"])
    expect(difference({ ...part, to: null }, 2)).toEqual(["none now"])
  })

  it("the report names the side that has an answer, and counts what has no output on both", () => {
    const side = { ran: 0, stored: 3 }
    const result = { programs: 3, changed: [], added: [], removed: [], notCompared: [{ program: "a", stage: "front", before: null, after: "front ends its process" }], unfinished: [{ program: "b", stage: "translate" }], throwing: [{ program: "c", stage: "front" }], unlike: [], unsteady: [], before: side, after: side }
    expect(report(result, { base: "1", head: null, lines: 3 }).split("\n")).toEqual([
      "NOT COMPARED, no answer: a (front)",
      "    before: an answer",
      "    after: front ends its process",
      "NOT COMPARED, no end on both sides: b (translate)",
      "the same error on both sides, no output: c (front)",
      expect.stringContaining("; 1 NOT COMPARED; 1 NOT COMPARED, without an end on both sides; 1 with an error thrown on both sides; "),
    ])
  })

  it("what nobody asked for is dropped, at most once a day; what is read stays", () => {
    const [old, used, fresh] = ["old", "used", "fresh"].map((text) => writeBlob(store(), text)) as [string, string, string]
    writeResult(store(), sha256("k"), { text: used, outcome: used }, Date.now())
    const file = (id: string) => path.join(store(), "texts", id.slice(0, 2), `${id}.gz`)
    // By the clock of the files, as `prune` counts: that of a run alone is years ahead, and nothing would be old (T-P6-641).
    const long = new Date(statSync(file(old)).mtimeMs - 2 * MAX_AGE_MS)
    for (const id of [old, used]) utimesSync(file(id), long, long)
    stampedNow(file(fresh))
    expect(readResult(store(), sha256("k"))).toEqual({ text: used, outcome: used })
    prune(store())
    expect(existsSync(file(old)), "cleaned today").toBe(true)
    unlinkSync(path.join(store(), "pruned"))
    prune(store())
    expect([old, used, fresh].map((id) => readBlob(store(), id))).toEqual([null, "used", "fresh"])
    utimesSync(file(fresh), long, long)
    stampedNow(path.join(store(), "pruned"))
    prune(store())
    expect(existsSync(file(fresh))).toBe(true)
    stampedNow(path.join(store(), "pruned"))
    prune(store(), Date.now() + MAX_AGE_MS / 7 + 1)
    expect(existsSync(file(fresh))).toBe(false)
  })

  it("nothing is dropped because the clock of the process is not that of the files (T-P6-624)", () => {
    const id = writeBlob(store(), "fresh")
    const now = Date.now()
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 2 * MAX_AGE_MS)
    try {
      prune(store())
    } finally {
      clock.mockRestore()
    }
    expect(readBlob(store(), id)).toBe("fresh")
  })

  it("what is read gets the time of the files, not that of the process (T-P6-624)", () => {
    const id = writeBlob(store(), "read")
    const file = path.join(store(), "texts", id.slice(0, 2), `${id}.gz`)
    const written = statSync(file).mtimeMs
    const twoDays = 2 * 24 * 3_600_000
    utimesSync(file, new Date(written - twoDays), new Date(written - twoDays))
    // `new Date()` too, which a spy on `Date.now` does not move.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 1000 * 24 * 3_600_000 })
    try {
      expect(readBlob(store(), id)).toBe("read")
    } finally {
      vi.useRealTimers()
    }
    expect(Math.abs(statSync(file).mtimeMs - written), "ms").toBeLessThan(twoDays / 4)
    expect(readdirSync(path.dirname(file)), "nothing is left of the question").toEqual([`${id}.gz`])
  })

  it("a comparison cleans the store", async () => {
    const old = path.join(store(), "texts", "00", `${"0".repeat(64)}.gz`)
    mkdirSync(path.dirname(old), { recursive: true })
    writeFileSync(old, "")
    utimesSync(old, new Date(0), new Date(0))
    await compare({ filters: [B] })
    expect(existsSync(old), "cleaned today").toBe(true)
    unlinkSync(path.join(store(), "pruned"))
    await compare({ filters: [B] })
    expect(existsSync(old)).toBe(false)
  })
})
