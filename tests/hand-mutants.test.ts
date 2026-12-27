import { existsSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, it } from "vitest"
import { a, answers, later, never, repository, type Row, SOURCE, useRepositories, waits } from "./support/hand-mutants-repository.ts"

/** scripts/hand-mutants.mjs (T-P6-392): what it answers for each kind of mutant. The other rows: hand-mutants-answers.test.ts, and hand-mutants-file.test.ts, that the file comes back on every end. */
useRepositories()

const TABLES: ReadonlyArray<readonly [string, readonly Row[]]> = [
  ["a failure of the code is a kill", [
    [a("assertion", "a < b", "a > b"), "KILLED", "compares: expected false to be true"],
    [a("hook", "setup = (): void => {}", 'setup = (): void => { throw new Error("in the hook") }'), "KILLED", "in the hook"],
    [a("hook inside", "setupInside = (): void => {}", 'setupInside = (): void => { throw new Error("in the hook inside") }'), "KILLED", "a hook of inside: in the hook inside"],
    [later("escaped", 'void Promise.reject(new Error("nobody waits"))'), "KILLED", "an error outside the tests: nobody waits"],
    [a("endless", "i += 1", "i += 0"), "KILLED", "the tests do not end"],
    [a("equal", "a < b", "a <= b"), "SURVIVED", "3 tests passed"],
  ]],
  ["a file that is no TypeScript", [
    [{ id: "json", file: "src/data.json", old: "1", new: "2", tests: ["test/data.test.ts"] }, "KILLED", "has a size"],
    [{ id: "dollar", file: "src/data.json", old: "1", new: '"$&"', tests: ["test/data.test.ts"] }, "KILLED", "expected '$&' to be 1"],
    [{ id: "not parsed", file: "src/M.lean", old: "def x", new: "def def x", tests: ["test/lean.test.ts"] }, "KILLED", ".lean is not parsed here: check that the mutant compiles"],
    [{ id: "tsconfig", file: "tsconfig.json", old: "true", new: "false", tests: ["test/fields.test.ts"] }, "KILLED", "defines a field"],
    [{ id: "package", file: "package.json", old: "one", new: "two", tests: ["test/imports.test.ts"] }, "KILLED", "expected 2 to be 1"],
  ]],
  ["a mutant that is not there", [
    [a("not there", "a << b", "a"), "ERROR", "does not apply: the old text is not in the file"],
    [{ id: "twice", file: "src/twice.ts", old: "1", new: "2" }, "ERROR", "the old text is 2 times in the file"],
    [{ id: "over itself", file: "src/three.ts", old: "aa", new: "b" }, "ERROR", "the old text is 2 times in the file"],
    [a("same", "a < b", "a < b"), "ERROR", "does not change the file"],
    [a("no syntax", "a < b", "a < < b"), "ERROR", "does not parse"],
    [{ id: "no json", file: "src/data.json", old: "1", new: "1,", tests: ["test/data.test.ts"] }, "ERROR", "does not parse"],
    [{ id: "no file", file: "src/b.ts", old: "1", new: "2" }, "ERROR", "there is no file src/b.ts"],
    [{ id: "outside", file: "../b.ts", old: "1", new: "2" }, "ERROR", "there is no file ../b.ts"],
    [{ id: "link", file: "src/link.ts", old: "1", new: "2" }, "ERROR", "src/link.ts is no file of this worktree"],
    [{ id: "installed", file: "node_modules/own.js", old: "1", new: "2" }, "ERROR", "node_modules/own.js is no file of this worktree"],
    [{ id: "latin", file: "src/latin.ts", old: "1", new: "2" }, "ERROR", "src/latin.ts is not a text in UTF-8"],
  ]],
  ["no test ran to its end", [
    [{ id: "after the tests", file: "src/whole.ts", old: "=> {}", new: '=> { throw new Error("in the teardown") }' }, "ERROR", "after green tests"],
    [a("no test left", "enabled = true", "enabled = false"), "ERROR", "no test ran"],
    [a("no test left and an error", "enabled = true", 'enabled = false\nvoid Promise.reject(new Error("nobody waits"))'), "ERROR", "no test ran: an error outside the tests: nobody waits"],
    [a("does not load", 'nobodyAsks = "a"', 'nobodyAsks = "a"\nthrow new Error("at the top")'), "ERROR", "a test file does not load"],
    [later("process gone", 'process.kill(process.pid, "SIGKILL")'), "ERROR", "the test process died: SIGKILL"],
    [later("disk full", 'throw Object.assign(new Error("no space"), { code: "ENOSPC" })'), "ERROR", "the machine refused: "],
  ]],
  ["a module that a test imports", [
    [{ id: "gone", file: "src/loaded.ts", old: "./one.ts", new: "./gone.ts", tests: ["test/dynamic.test.ts"] }, "ERROR", "a module does not load: "],
    [{ id: "no package", file: "src/loaded.ts", old: "./one.ts", new: "nobody", tests: ["test/dynamic.test.ts"] }, "ERROR", "a module does not load: "],
    [{ id: "throws", file: "src/loaded.ts", old: "\n", new: '\nthrow new Error("at the top")\n', tests: ["test/dynamic.test.ts"] }, "KILLED", "loads: at the top"],
  ]],
  ["a timeout", [
    [waits("always late", never), "ERROR", "not answered, the tests timed out: "],
    [waits("late once", `if (!existsSync("late.scratch")) { writeFileSync("late.scratch", ""); ${never} }`), "SURVIVED", "3 tests passed"],
    [{ ...waits("late beside a failure", never, "test/pair.test.ts"), old: SOURCE.slice(SOURCE.indexOf("a < b"), SOURCE.indexOf("export const nobodyAsks")), new: SOURCE.slice(SOURCE.indexOf("a < b"), SOURCE.indexOf("export const nobodyAsks")).replace("a < b", "a > b").replace("Promise<void> => {}", `Promise<void> => { ${never} }`) }, "KILLED", "compares: expected false to be true"],
  ]],
]

describe.concurrent("hand-mutants: the answers", { timeout: 120_000 }, () => {
  it.each(TABLES)("%s", async (_, rows) => {
    const root = repository()
    symlinkSync(path.join(repository(), "src/twice.ts"), path.join(root, "src/link.ts"))
    writeFileSync(path.join(root, "node_modules/own.js"), "export default 1\n")
    writeFileSync(path.join(root, "src/latin.ts"), Buffer.from("// \xe9\nexport default 1\n", "latin1"))
    await answers(root, rows)
  })

})
