import { existsSync, globSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { parseAst } from "vitest/node"
import { testWorkers } from "../scripts/lib/check-slots.mjs"
import { DECLARED } from "../scripts/lib/declared-inputs.mjs"
import { STRESS_TESTS } from "../scripts/lib/stress-lane.mjs"
import config, { GHERKIN_INCLUDE, PROJECT_DEFINITIONS, SPAWNING_TESTS, TEST_INCLUDE, TIMEOUTS } from "../vitest.config.ts"
import { outputOf } from "./support/run-command.mjs"

/**
 * Keeps the vitest project split (vitest.config.ts) honest:
 *  (a) every file in the spawning list exists;
 *  (b) no test file is in two projects;
 *  (c) every test file under the include globs is in a project;
 *  (d) a test file outside the list that reaches a child-process API, directly or
 *      through a relative import (a CLI/Lean runner helper such as
 *      packages/translate/test/support/lean-probe.ts), must be added to the list.
 *      Only RELATIVE imports are followed: a spawner reached through a package alias is not
 *      detected (README of scripts/check-steps says so). The front end itself asks Node about each project (T-P6-860): that child is as
 *      the checker, which each of its tests starts too, and makes no test a spawning one.
 * Gherkin step files are their own serial project and exempt from (d).
 *  (e) every project of the RESOLVED config has an explicit testTimeout and hookTimeout, none of them
 *      vitest's 5000 ms default, and the TIMEOUTS table has exactly one entry per project (T-TRK-06);
 *  (f) every stress test exists, and it runs exactly as a unit file does: the project only names it (T-P6-376). With (b)+(c), a
 *      run that names no project has every test file once, and so do the two parts of a suite together;
 *  (g) no project runs on threads: the workers would share the memory of one process, and each child that a test starts would hold
 *      them all up (T-P6-564). That holds for `unit` too: the checker of the front end is a child, which (d) does not see.
 *  (h) a test file that starts the tracer has a list of what it reads (`reads` in scripts/lib/declared-inputs.mjs). A file that runs alone is
 *      traced, and a traced process cannot trace: without the list it is red alone in every check, and runs again in vitest (T-P6-691).
 *  (i) a test that replaces a module takes it back. The files of a worker share its modules (`isolate: false`), and vitest does not empty them
 *      between two files: what was loaded with a replacement keeps it for every later file of the worker (T-P6-650, T-P6-894).
 */

// Built from pieces so that this file does not match its own rule. The module counts where it is taken: the front end has its name in a list (T-P6-522).
const TAKES_THE_MODULE = new RegExp(`(?:\\bfrom|\\bimport|\\brequire|\\bgetBuiltinModule)\\s*\\(?\\s*["'\`](?:node:)?${["child", "process"].join("_")}`)
const NAMES_A_CALL = new RegExp(["\\bsp" + "awn(Sync)?\\b", "\\bexec" + "File(Sync)?\\b", "\\bexec" + "Sync\\b", "\\bex" + "eca\\b"].join("|"))
/** The names count where they are code. A text of nothing but names is a list: the front end holds some (T-P6-521). A call through such a text,
 * `api["name"](…)`, needs `api`, which the first rule finds. */
const usesChildProcess = (text: string): boolean => TAKES_THE_MODULE.test(text) || NAMES_A_CALL.test(text.replace(/(["'`])[\w$ ]*\1/g, '""'))

const allTestFiles = (): string[] => TEST_INCLUDE.flatMap((glob) => globSync(glob)).filter((file) => !file.split(path.sep).includes("node_modules")).sort()

/** Whether one of `globs` matches a file. Nearly all of them are plain names; each through `matchesGlob` for each file took most of the 30 s. */
function matcher(globs: readonly string[]): (file: string) => boolean {
  const isPattern = (glob: string): boolean => /[^\w./@-]/.test(glob)
  const names = new Set(globs.filter((glob) => !isPattern(glob)))
  const patterns = globs.filter(isPattern)
  return (file) => names.has(file) || patterns.some((glob) => path.matchesGlob(file, glob))
}
const PROJECTS = PROJECT_DEFINITIONS.map(({ name, include, exclude }) => ({ name, includes: matcher(include), excludes: matcher(exclude) }))
const projectsOf = (file: string): string[] => PROJECTS.filter(({ includes, excludes }) => includes(file) && !excludes(file)).map(({ name }) => name)

function resolveRelative(from: string, specifier: string): string | undefined {
  const base = path.join(path.dirname(from), specifier)
  const candidates = [base, base.replace(/\.js$/, ".ts"), `${base}.ts`, `${base}.mjs`, path.join(base, "index.ts"), `${base.replace(/\.(js|mjs)$/, "")}.ts`]
  return candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile())
}

/** What the front end starts beside its checker, for each project that it opens. */
const ASKS_NODE = path.join("packages", "front", "src", "node-reads.ts")

/** Whether a file names a child-process API, and the files that its relative imports lead to. Many tests import the same ones. */
const read = new Map<string, { readonly calls: boolean; readonly imports: readonly string[] }>()
function contentOf(file: string): { readonly calls: boolean; readonly imports: readonly string[] } {
  const known = read.get(file)
  if (known !== undefined) return known
  const text = readFileSync(file, "utf8")
  const calls = file !== ASKS_NODE && usesChildProcess(text)
  const imports = calls ? [] : [...text.matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*["'](\.[^"']+)["']/g)].flatMap((match) => resolveRelative(file, match[1] as string) ?? [])
  read.set(file, { calls, imports })
  return { calls, imports }
}

/** First file reachable through relative imports (including the file itself) that references a child-process API. */
export function reachesChildProcess(file: string, seen = new Set<string>()): string | undefined {
  if (seen.has(file)) return undefined
  seen.add(file)
  const { calls, imports } = contentOf(file)
  if (calls) return file
  for (const next of imports) {
    const hit = reachesChildProcess(next, seen)
    if (hit !== undefined) return hit
  }
  return undefined
}

// Built so too.
const STARTS_TRACER = new RegExp(["\\bbuild" + "Tracer\\(", "\\bstart" + "Reuse\\("].join("|"))
/** Many tests load the tools that hold the tracer for something else: only a test, or a helper of tests that it imports, that calls it counts. */
function startsTracer(file: string, seen = new Set<string>()): boolean {
  if (seen.has(file) || !/(?:^|\/)tests?\//.test(file)) return false
  seen.add(file)
  const text = readFileSync(file, "utf8")
  return STARTS_TRACER.test(text) || [...text.matchAll(/\bfrom\s*["'](\.[^"']+)["']/g)].some((match) => startsTracer(resolveRelative(file, match[1] as string) ?? "", seen))
}

interface Syntax {
  readonly type: string
  readonly start: number
  readonly [key: string]: unknown
}
const isSyntax = (value: unknown): value is Syntax => typeof (value as Syntax | null)?.type === "string"
const CALLS = ["mock", "doMock", "doUnmock", "resetModules"]
/** A text that is written out: a literal, or a template without a place to fill. */
function written(node: unknown): string | undefined {
  if (!isSyntax(node)) return undefined
  if (node.type === "TemplateLiteral") return (node.quasis as { readonly value: { readonly cooked: string } }[]).length === 1 ? (node.quasis as { readonly value: { readonly cooked: string } }[])[0]!.value.cooked : undefined
  return typeof node.value === "string" ? node.value : undefined
}
/** The calls of vitest that replace a module, take it back or empty the modules, as the file has them from top to bottom, whatever they are called on: `vi` has a
 * second name, and a file can give it a third. `module` is missing where its name is not written there. */
function replacing(text: string): readonly { readonly call: string; readonly module?: string | undefined }[] {
  if (!CALLS.some((name) => text.includes(name))) return []
  const calls: { readonly call: string; readonly module: string | undefined; readonly at: number }[] = []
  const visit = (node: Syntax): void => {
    if (node.type === "CallExpression") {
      const { type, property, computed } = node.callee as Syntax
      const call = type !== "MemberExpression" ? undefined : computed === true ? written(property) : (property as Syntax).name
      const [first] = node.arguments as Syntax[]
      if (CALLS.includes(call as string)) calls.push({ call: call as string, module: written(first?.type === "ImportExpression" ? first.source : first), at: (property as Syntax).start })
    }
    for (const value of Object.values(node)) for (const child of Array.isArray(value) ? value : [value]) if (isSyntax(child)) visit(child)
  }
  visit(parseAst(text, { lang: "ts", sourceType: "module" }) as unknown as Syntax)
  return calls.sort((a, b) => a.at - b.at)
}
/** What a test file leaves replaced for the next one of its worker. `vi.mock` cannot be right there: it runs ahead of every line of the file, so nothing
 * can be emptied before it. `vi.doMock` needs the `vi.doUnmock` of its module, and `vi.resetModules` after that. */
function leftReplaced(text: string): string[] {
  const calls = replacing(text)
  return calls.flatMap(({ call, module }) => {
    if (call === "mock") return [`vi.mock of ${module}: use vi.doMock`]
    if (call !== "doMock") return []
    const back = module === undefined ? -1 : calls.findLastIndex((each) => each.call === "doUnmock" && each.module === module)
    return back < 0 ? [`${module}: no vi.doUnmock of it`] : calls.slice(back).some((each) => each.call === "resetModules") ? [] : [`${module}: no vi.resetModules after its vi.doUnmock`]
  })
}

describe("vitest project classification", () => {
  it("(a) every file in the spawning list exists, once, and matches an include glob", () => {
    expect(new Set(SPAWNING_TESTS).size).toBe(SPAWNING_TESTS.length)
    for (const file of SPAWNING_TESTS) {
      expect(existsSync(file), `${file} is in SPAWNING_TESTS but does not exist`).toBe(true)
      expect(
        TEST_INCLUDE.some((glob) => path.matchesGlob(file, glob)),
        `${file} is in SPAWNING_TESTS but matches no include glob`,
      ).toBe(true)
    }
  })

  it("(b)+(c) every test file is in exactly one project", () => {
    const files = allTestFiles()
    expect(files.length).toBeGreaterThan(150)
    const bad = files.map((file) => ({ file, projects: projectsOf(file) })).filter(({ projects }) => projects.length !== 1)
    expect(bad, "files in no project or in several projects").toEqual([])
  })

  it("the four projects exist and the gherkin files form their own project", () => {
    expect(PROJECT_DEFINITIONS.map((p) => p.name).sort()).toEqual(["gherkin", "spawning", "stress", "unit"])
    for (const file of allTestFiles().filter((f) => GHERKIN_INCLUDE.some((glob) => path.matchesGlob(f, glob)))) {
      expect(projectsOf(file)).toEqual(["gherkin"])
    }
  })

  it("(d) a test file outside the list must not reach a child-process API (classify it as spawning)", () => {
    const listed = new Set(SPAWNING_TESTS)
    const unclassified = allTestFiles()
      .filter((file) => !listed.has(file) && !GHERKIN_INCLUDE.some((glob) => path.matchesGlob(file, glob)))
      .map((file) => ({ file, via: reachesChildProcess(file) }))
      .filter(({ via }) => via !== undefined)
      .map(({ file, via }) => `${file} (reaches a child-process API via ${via}): add it to SPAWNING_TESTS in vitest.config.ts`)
    expect(unclassified).toEqual([])
  })

  it("rule (d) takes the module for an API where a file takes it, and not where a list has its name", () => {
    const name = ["child", "process"].join("_")
    for (const text of [`import * as c from "node:${name}"`, `import "${name}"`, `await import('${name}')`, `require("node:${name}")`, `process.getBuiltinModule("${name}")`]) expect(usesChildProcess(text), text).toBe(true)
    expect(usesChildProcess(`const WHOLLY = new Set(["${name}", "vm"])`)).toBe(false)
    const [start, file, sync] = ["sp" + "awn", "exec" + "File", "exec" + "Sync"]
    for (const text of [`["${start}", "fork", '${file}', \`${sync}\`].includes(member)`, `names("ChildProcess exec ${file} ${start}")`]) expect(usesChildProcess(text), text).toBe(false)
    for (const text of [`${start}("lean")`, `child.${file}("a", "b")`, `import { ${sync} } from "./own.ts"`, `const run = ${start}Sync`, `write("${start}(1)")`, `write(\`${sync}("a")\`)`]) expect(usesChildProcess(text), text).toBe(true)
  })

  it("rule (d) detects a direct call, an indirect one through a relative import, and ignores a pure file", () => {
    // Exercise the detector on this repo's own files: lean-probe.ts spawns, its users reach it, a pure test does not.
    expect(reachesChildProcess("packages/translate/test/support/lean-probe.ts")).toBe("packages/translate/test/support/lean-probe.ts")
    expect(reachesChildProcess("packages/translate/test/loops.test.ts")).toBe("packages/translate/test/support/lean-probe.ts")
    expect(reachesChildProcess("tests/group-by-head.test.ts")).toBeUndefined()
    // The front end's own question to Node is none, and its file is there and asks.
    expect(reachesChildProcess(ASKS_NODE)).toBeUndefined()
    expect(usesChildProcess(readFileSync(ASKS_NODE, "utf8"))).toBe(true)
  })

  it("(e) every project of the resolved config has an explicit testTimeout and hookTimeout, none the 5000 ms default", () => {
    const resolved = (config.test?.projects ?? []) as ReadonlyArray<{ test?: { name?: string; testTimeout?: number; hookTimeout?: number } }>
    expect(resolved.map((project) => project.test?.name).sort(), "the resolved projects are exactly PROJECT_DEFINITIONS").toEqual(PROJECT_DEFINITIONS.map((p) => p.name).sort())
    for (const project of resolved) {
      for (const key of ["testTimeout", "hookTimeout"] as const) {
        const value = project.test?.[key]
        expect(value, `project ${project.test?.name} has no explicit ${key} (vitest falls back to 5000 ms)`).toBeTypeOf("number")
        expect(value, `project ${project.test?.name} ${key} is the 5000 ms default`).not.toBe(5000)
        expect(value as number, `project ${project.test?.name} ${key} is not a bound above the default`).toBeGreaterThan(5000)
      }
    }
  })

  it("each project but the scenarios fails a test that compares nothing (T-P6-608)", () => {
    const resolved = (config.test?.projects ?? []) as ReadonlyArray<{ test?: { name?: string; expect?: { requireAssertions?: boolean } } }>
    expect(resolved.filter((project) => project.test?.expect?.requireAssertions !== true).map((project) => project.test?.name), "their steps ask node:assert").toEqual(["gherkin"])
  })

  it("(f) every stress test exists, and runs with the settings of a unit file", () => {
    expect(STRESS_TESTS.length).toBeGreaterThan(0)
    for (const file of STRESS_TESTS) {
      expect(existsSync(file), `${file} is in STRESS_TESTS but does not exist`).toBe(true)
      expect(projectsOf(file)).toEqual(["stress"])
    }
    const settings = (name: string) => {
      const { name: _name, include: _include, exclude: _exclude, ...rest } = (config.test!.projects as { readonly test: Record<string, unknown> }[]).map((project) => project.test).find((test) => test.name === name)!
      return rest
    }
    expect(Object.keys(settings("unit"))).toContain("maxWorkers")
    expect(settings("stress")).toEqual(settings("unit"))
  })

  it("(f) a sweep, panic or scale test of a package is a stress test: a new one does not join the first part unseen", () => {
    const named = allTestFiles().filter((file) => /^packages\/.*(?:-sweep|panic|(?:^|\/)scale-)/.test(file))
    // Named so, but they sweep nothing and take seconds: they stay in the part every merge waits for. A new file joins one of the two lists.
    const ordinary = ["packages/front/test/comments-and-checker-panic.test.ts", "packages/translate/test/comments-and-checker-panic.test.ts"]
    expect(named).toEqual([...STRESS_TESTS, ...ordinary].sort())
  })

  it("(g) every project runs its files in processes, not in threads of one process", () => {
    const pools = (config.test!.projects as { readonly test: { readonly name: string; readonly pool?: string } }[]).map(({ test }) => [test.name, test.pool ?? config.test!.pool])
    expect(pools).toEqual(PROJECT_DEFINITIONS.map(({ name }) => [name, "forks"]))
  })

  it("(h) a test file that starts the tracer is declared with what it reads", () => {
    const tracing = allTestFiles().filter((file) => startsTracer(file))
    expect(tracing).toEqual(expect.arrayContaining(["tests/made-record.test.ts", "tests/test-record.test.ts"]))
    const declared = new Set(Object.entries(DECLARED).filter(([, how]) => "reads" in how).map(([file]) => file))
    expect(tracing.filter((file) => !declared.has(file)), "add them to DECLARED").toEqual([])
  })

  it("(i) a test that replaces a module takes it back, for the next file of its worker has the same modules", () => {
    const files = ["tests/**/*.{ts,mts,mjs}", "features/**/*.ts", "packages/*/test/**/*.{ts,mts,mjs}"].flatMap((glob) => globSync(glob, { exclude: (name) => String(name).endsWith("node_modules") })).filter((file) => statSync(file).isFile())
    const texts = files.map((file) => ({ file, text: readFileSync(file, "utf8") }))
    expect(texts.flatMap(({ file, text }) => leftReplaced(text).map((what) => `${file}: ${what}`))).toEqual([])
    expect(texts.filter(({ text }) => replacing(text).some(({ call }) => call === "doMock")).map(({ file }) => file)).toContain("packages/cli/test/verify-shipped-build.test.ts")
  })

  it("rule (i) finds what stays replaced, and takes no text or remark for a call", () => {
    const [set, back, empty, hoisted, unnamed] = ['vi.doMock("./a.ts", f)', 'vi.doUnmock("./a.ts")', "vi.resetModules()", 'vi.mock("./a.ts")', "vi.doMock(name, f)\nvi.doUnmock(name)"]
    for (const text of [`${empty}\n${set}\n${back}\n${empty}`, `it("x", () => { ${set}; ${back}; ${empty} })`, "check('vi.mock(\"x\")')", "// vi.mock('x')\n/* vi.doMock('x')\n */"]) expect(leftReplaced(text), text).toEqual([])
    for (const text of [hoisted, "vi.mock(import('./a.ts'), f)", "describe('x', () => vi.mock('./a.ts'))", `${hoisted}\n${back}\n${empty}`]) expect(leftReplaced(text), text).toEqual(["vi.mock of ./a.ts: use vi.doMock"])
    for (const text of [set, `${set}\n${empty}`, `${set}\n${back.replace("a.ts", "b.ts")}\n${empty}`]) expect(leftReplaced(text), text).toEqual(["./a.ts: no vi.doUnmock of it"])
    for (const text of [`${set}\n${back}`, `${empty}\n${set}\n${empty}\n${back}`, `${set}\n${back}\n// ${empty}`, `${set}\n${back}\n${empty}\n${set}\n${back}`]) expect(leftReplaced(text), text).toContain("./a.ts: no vi.resetModules after its vi.doUnmock")
    // Each form in which a call can stand, and a text or remark before it that has the signs of another one.
    const typed = ['vi.doMock<typeof import("./a.ts")>(import("./a.ts"), f)', 'vi.resetModules().doMock("./a.ts", f)', 'vitest.doMock("./a.ts", f)', 'vi["doMock"]("./a.ts", f)', "vi.doMock(`./a.ts`, f)", 'vi\n  // why\n  .doMock("./a.ts", f)']
    for (const text of [...typed, "const g = `packages/*/src`\n" + set, "const g = `https://x`; " + set, "const g = `it's`; " + set, "const g = /[\"'`]/; " + set, "const g = `${" + set + "}`"]) {
      expect(leftReplaced(text), text).toEqual(["./a.ts: no vi.doUnmock of it"])
      expect(leftReplaced(`${text}\n${back}.resetModules()`), text).toEqual([])
    }
    expect(leftReplaced('vi.mock<typeof import("./a.ts")>(import("./a.ts"), f)')).toEqual(["vi.mock of ./a.ts: use vi.doMock"])
    expect(leftReplaced("const g = `vi.mock('x')`")).toEqual([])
    // A module whose name is not written there: nobody can say that it is taken back.
    expect(leftReplaced(`${unnamed}\n${back}\n${empty}`)).toEqual(["undefined: no vi.doUnmock of it"])
  })

  it("(e) the TIMEOUTS table has a key for each project and no other", () => {
    expect(Object.keys(TIMEOUTS).sort()).toEqual(PROJECT_DEFINITIONS.map((p) => p.name).sort())
    for (const [name, bounds] of Object.entries(TIMEOUTS)) {
      expect(bounds.testTimeout, `${name}.testTimeout`).toBeGreaterThan(5000)
      expect(bounds.hookTimeout, `${name}.hookTimeout`).toBeGreaterThan(5000)
    }
  })
})

describe("the worker counts that scripts/heavy.mjs hands over (T-P6-815: they stood in tests/heavy-queue.test.ts)", () => {
  it("vitest.config.ts runs the count an admitted full check is given", () => {
    const script = `const { default: config } = await import(${JSON.stringify(pathToFileURL(path.resolve("vitest.config.ts")).href)})
      console.log(JSON.stringify(Object.fromEntries(config.test.projects.map(({ test }) => [test.name, test.maxWorkers]))))`
    const workers = testWorkers("full", 32)
    const env = { ...process.env, TSL_VITEST_WORKERS: String(workers), TSL_VITEST_SPAWN_WORKERS: "", TSL_VITEST_SERIAL: "" }
    expect(JSON.parse(outputOf(process.execPath, ["--input-type=module", "-e", script], { env }))).toEqual({ gherkin: 1, spawning: workers, stress: workers, unit: workers })
  })
  it("no two projects of one group have different worker counts, which vitest refuses, also when the spawning files have their own", () => {
    const script = `const { default: config } = await import(${JSON.stringify(pathToFileURL(path.resolve("vitest.config.ts")).href)})
      console.log(JSON.stringify(config.test.projects.map(({ test }) => [test.name, test.sequence.groupOrder, test.maxWorkers])))`
    const env = { ...process.env, TSL_VITEST_WORKERS: "8", TSL_VITEST_SPAWN_WORKERS: "4", TSL_VITEST_SERIAL: "" }
    expect(JSON.parse(outputOf(process.execPath, ["--input-type=module", "-e", script], { env }))).toEqual([["spawning", 0, 4], ["stress", 1, 8], ["unit", 1, 8], ["gherkin", 2, 1]])
  })
})
