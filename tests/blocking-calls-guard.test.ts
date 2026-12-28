import * as childProcess from "node:child_process"
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { parseAst } from "vitest/node"
import { findViolations } from "../scripts/check-lean-seam.mjs"
import { BLOCKING as BLOCKING_NAMES, loadsStarter, NODE_STARTERS, STARTERS, TEST_STARTERS } from "../scripts/lib/command-starters.mjs"
import * as helper from "./support/run-command.mjs"

/**
 * T-P6-483: no test starts a command with a blocking call that has no limit. The limit of a row is a timer of the process that such a call blocks,
 * so a command that hangs would hold the run for good. `runCommand` of tests/support/run-command.mjs always has a limit, and ends all that the command
 * had started; a call with a `timeout` and `killSignal: "SIGKILL"` of its own is left alone. The signal belongs to it: without it Node sends SIGTERM and
 * goes on waiting, for good when the program does not listen to that.
 *
 * The files are parsed, so a program inside a string is not meant, and another name for the function (`import { spawnSync as start }`) is.
 */

/** What is left from before the guard: how many such calls each file has. This list only gets shorter; T-P6-495 ends when it is empty. */
const LEFT: Readonly<Record<string, number>> = {
  "features/step-definitions/DrtSteps.ts": 2,
  "packages/cli/test/analyze-lean-replay.test.ts": 3,
  "packages/cli/test/cross-module-ref.test.ts": 1,
  "packages/cli/test/lean-toolchain.test.ts": 4,
  "packages/cli/test/oracle-build.test.ts": 4,
  "packages/cli/test/pipeline.test.ts": 1,
  "packages/cli/test/schema-domain-report.test.ts": 1,
  "packages/cli/test/support/verify-run.ts": 1,
  "packages/front/test/computed-key-of-a-class.test.ts": 1,
  "packages/front/test/overloaded-declaration.test.ts": 1,
  "packages/smt/test/solver-memory.test.ts": 1,
  "packages/translate/test/clock-reads.test.ts": 1,
  "packages/translate/test/constant-calls-function.test.ts": 1,
  "packages/translate/test/constant-initialiser-16.test.ts": 1,
  "packages/translate/test/container-reads.test.ts": 1,
  "packages/translate/test/date-local-time.test.ts": 1,
  "packages/translate/test/date-string-parse.test.ts": 1,
  "packages/translate/test/lean-reserved-names.test.ts": 2,
  "packages/translate/test/unsound-programs.test.ts": 1,
  "tests/gate.test.ts": 1,
  "tests/gate-main-moved.test.ts": 1,
  "tests/gate-merge.test.ts": 2,
  "tests/gate-table.test.ts": 2,
  "tests/heavy-queue.test.ts": 9,
  "tests/mutation-guard-census.test.ts": 2,
  "tests/mutation-scope.test.ts": 1,
  "tests/pipe-11-lean-run.test.ts": 1,
  "tests/pipe-12-lean-scripts.test.ts": 2,
  "tests/record-tsir.test.ts": 1,
  "tests/recorded-tsir-faults.test.ts": 5,
  "tests/run-check.test.ts": 4,
  "tests/spec-changes.test.ts": 2,
  "tests/step-record.test.ts": 3,
  "tests/stryker-lean-skip.test.ts": 2,
  "tests/suite-record.test.ts": 2,
  "tests/support/gate-world.ts": 3,
  "tests/support/reuse-repository.ts": 2,
  "tests/test-record.test.ts": 10,
  "tests/test-reuse-commands.test.ts": 2,
  "tests/test-reuse-during.test.ts": 1,
  "tests/test-reuse.test.ts": 2,
  "tests/with-main-lock.test.ts": 6,
  "tests/worker-result.test.ts": 3,
}

const BLOCKING = new Set<string>(BLOCKING_NAMES)
const HELPER = "tests/support/run-command.mjs"
const TESTS = ["tests/**/*.{ts,mts,mjs,js}", "packages/*/test/**/*.{ts,mts,mjs,js}", "features/**/*.{ts,mts,mjs,js}"]

type Node = { readonly type: string; readonly start: number } & Readonly<Record<string, unknown>>
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string"
const nameOf = (node: unknown): string | undefined => (isNode(node) ? ((node["name"] ?? node["value"]) as string | undefined) : undefined)

/** `f as T`, `f!` and `(f)` are `f`. */
const bare = (node: Node): Node =>
  ["TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression", "TSTypeAssertion", "ParenthesizedExpression"].includes(node.type) ? bare(node["expression"] as Node) : node

/** An options object with a limit written in it, and the signal that nothing survives. `0`, `null` and `undefined` are no limit for Node, and a spread
 * that follows can take back what stands before it. */
function hasLimit(call: Node): boolean {
  return (call["arguments"] as readonly Node[]).map(bare).some((argument) => {
    if (argument.type !== "ObjectExpression") return false
    const properties = argument["properties"] as readonly Node[]
    const written = properties.slice(properties.findLastIndex((property) => property.type === "SpreadElement") + 1)
    const valueOf = (name: string): Node | undefined => {
      const property = written.find((one) => nameOf(one["key"]) === name && one["computed"] !== true)
      return property && bare(property["value"] as Node)
    }
    const [limit, signal] = [valueOf("timeout"), valueOf("killSignal")]
    return limit !== undefined && limit["value"] !== 0 && limit["value"] !== null && limit["name"] !== "undefined" && signal?.["value"] === "SIGKILL"
  })
}

/** The lines of `source` that name a blocking function and do not call it with a limit. */
function unlimited(source: string, lang: "ts" | "js" = "ts"): readonly number[] {
  const names = new Set(BLOCKING)
  const lines: number[] = []
  const at = (node: Node): number => source.slice(0, node.start).split("\n").length
  const isBlocking = (node: Node): boolean =>
    (node.type === "Identifier" && names.has(node["name"] as string)) || (node.type === "MemberExpression" && BLOCKING.has(nameOf(node["property"]) ?? ""))

  const visit = (node: Node, parent: Node | null, key: string): void => {
    if (/^Export/.test(node.type) && isNode(node["source"])) {
      // Handed on to a file that calls it under any name.
      const all = node.type === "ExportAllDeclaration" && /^(?:node:)?child_process$/.test(nameOf(node["source"]) ?? "")
      if (all || ((node["specifiers"] ?? []) as readonly Node[]).some((specifier) => BLOCKING.has(nameOf(specifier["local"]) ?? ""))) lines.push(at(node))
      return
    }
    if (node.type === "ImportDeclaration") {
      for (const specifier of (node["specifiers"] ?? []) as readonly Node[]) if (BLOCKING.has(nameOf(specifier["imported"]) ?? "")) names.add(nameOf(specifier["local"]) as string)
      return
    }
    // `const { spawnSync: start } = require("node:child_process")`: the pattern gives a name, and does not use the function.
    if (node.type === "ObjectPattern") {
      for (const property of node["properties"] as readonly Node[]) {
        const value = property["value"]
        if (!isNode(value)) continue
        const target = value.type === "AssignmentPattern" ? (value["left"] as Node) : value
        if (BLOCKING.has(nameOf(property["key"]) ?? "") && target.type === "Identifier") names.add(target["name"] as string)
        if (value.type === "AssignmentPattern") visit(value["right"] as Node, value, "right")
      }
      return
    }
    if (node.type === "CallExpression" && isBlocking(bare(node["callee"] as Node))) {
      if (!hasLimit(node)) lines.push(at(node))
      for (const argument of node["arguments"] as readonly Node[]) visit(argument, node, "arguments")
      return
    }
    // Handed on, or kept under another name: whoever calls it then is not seen here.
    const isKey = parent !== null && ((parent.type === "MemberExpression" && key === "property") || (key === "key" && parent["shorthand"] !== true)) && parent["computed"] !== true
    if (isBlocking(node) && !isKey) {
      lines.push(at(node))
      return
    }
    for (const [name, value] of Object.entries(node)) {
      if (name === "typeAnnotation" || name === "typeArguments" || name === "returnType") continue
      if (name === "key" && node["shorthand"] === true) continue
      for (const child of Array.isArray(value) ? value : [value]) if (isNode(child)) visit(child, node, name)
    }
  }
  visit(parseAst(source, { lang, sourceType: "module" }) as unknown as Node, null, "")
  return lines
}

const files = (): readonly string[] => globSync(TESTS, { exclude: (name) => name === "node_modules" || name === "fixtures" }).filter((file) => file !== HELPER && !/\.d\.m?ts$/.test(file)).sort()
const found = (): Readonly<Record<string, readonly number[]>> =>
  Object.fromEntries(files().flatMap((file) => {
    const source = readFileSync(file, "utf8")
    if (![...BLOCKING].some((name) => source.includes(name))) return []
    const lines = unlimited(source, /ts$/.test(file) ? "ts" : "js")
    return lines.length > 0 ? [[file, lines]] : []
  }))

/** What `now` has more than `left` allows, and where `left` could be shorter. */
const compare = (now: Readonly<Record<string, readonly number[]>>, left: Readonly<Record<string, number>>): { readonly more: readonly string[]; readonly fewer: readonly string[] } => ({
  more: Object.entries(now).filter(([file, lines]) => lines.length > (left[file] ?? 0)).map(([file, lines]) => `${file}:${lines.join(",")} (${left[file] ?? 0} allowed)`),
  fewer: Object.entries(left).filter(([file, count]) => (now[file]?.length ?? 0) < count).map(([file]) => `"${file}": ${now[file]?.length ?? 0}`),
})

describe("a command that a test starts has a limit (T-P6-483)", () => {
  it("no file has a blocking call without one, but for those that are left", () => {
    const { more, fewer } = compare(found(), LEFT)
    expect(more, `use runCommand of ${HELPER}: these calls have no limit, and a command that hangs in one holds the run for good`).toEqual([])
    expect(fewer, "the list LEFT of this file is longer than what is left: write these numbers there, and take out what has 0").toEqual([])
  })

  it("a new call is named, also in a file of the list, and so is a list that is too long", () => {
    expect(compare({ "a.ts": [3], "b.ts": [4, 9] }, { "b.ts": 1 })).toEqual({ more: ["a.ts:3 (0 allowed)", "b.ts:4,9 (1 allowed)"], fewer: [] })
    expect(compare({ "b.ts": [4] }, { "b.ts": 2, "c.ts": 1 })).toEqual({ more: [], fewer: [`"b.ts": 1`, `"c.ts": 0`] })
  })

  it("the scan reads the tests of the root and of each package, their helpers and the step definitions", () => {
    expect(files()).toEqual(expect.arrayContaining(["tests/run-command.test.ts", "tests/support/gate-world.ts", "packages/cli/test/analyze.test.ts", "packages/drt/test/support/children.ts", "features/step-definitions/VerifySteps.ts"]))
    expect(files()).not.toContain(HELPER)
  })

  it.each([...BLOCKING])("%s without a limit is found, and with one it is not", (name) => {
    const source = (options: string): string => `import { ${name} } from "node:child_process"\n\nconst out = ${name}("node", ["-e", ""]${options})\n`
    expect(unlimited(source(""))).toEqual([3])
    expect(unlimited(source(`, { encoding: "utf8" }`))).toEqual([3])
    expect(unlimited(source(`, { encoding: "utf8", timeout: 5000 }`))).toEqual([3])
    expect(unlimited(source(`, { encoding: "utf8", timeout: 5000, killSignal: "SIGTERM" }`))).toEqual([3])
    expect(unlimited(source(`, { encoding: "utf8", timeout: 5000, killSignal: "SIGKILL" }`))).toEqual([])
    expect(unlimited(source(`, { ...options, timeout: 5000, killSignal: "SIGKILL" }`))).toEqual([])
  })

  it.each([
    ["another name", `import { spawnSync as start } from "node:child_process"\nstart("a")`],
    ["the whole module", `import * as cp from "node:child_process"\ncp.spawnSync("a", [])`],
    ["a name from require", `const { execSync: run } = require("node:child_process")\nrun("a")`],
    ["another type", `import { execFileSync } from "node:child_process"\n;(execFileSync as unknown as (command: string) => string)("a")`],
    ["options from elsewhere", `import { spawnSync } from "node:child_process"\nspawnSync("a", [], options)`],
    ["a limit of 0", `import { spawnSync } from "node:child_process"\nspawnSync("a", [], { timeout: 0, killSignal: "SIGKILL" })`],
    ["a limit of null", `import { spawnSync } from "node:child_process"\nspawnSync("a", [], { timeout: null, killSignal: "SIGKILL" })`],
    ["a limit that a spread can take back", `import { spawnSync } from "node:child_process"\nspawnSync("a", [], { timeout: 5, killSignal: "SIGKILL", ...options })`],
    ["the function given to other files", `const a = 1\nexport { spawnSync as start } from "node:child_process"`],
    ["the whole module given to other files", `const a = 1\nexport * from "node:child_process"`],
    ["the function as a default", `import { spawnSync } from "node:child_process"\nexport const go = ({ run = spawnSync }) => run("a")`],
    ["a name with a default", `const { spawnSync: start = other } = cp\nstart("a")`],
    ["a limit that is undefined", `import { spawnSync } from "node:child_process"\nspawnSync("a", [], { timeout: undefined, killSignal: "SIGKILL" })`],
    ["a limit of something else", `import { spawnSync } from "node:child_process"\nspawnSync("a", ["timeout: 5"], { env: { timeout: "5", killSignal: "SIGKILL" } })`],
    ["the function handed on", `import { spawnSync } from "node:child_process"\nretry(spawnSync)`],
    ["the function in an object", `import { spawnSync } from "node:child_process"\nretry({ spawnSync })`],
    ["one call inside another", `import { spawnSync, execSync } from "node:child_process"\nspawnSync("a", [String(execSync("b"))], { timeout: 5, killSignal: "SIGKILL" })`],
  ])("found: %s", (_, source) => expect(unlimited(source)).toEqual([2]))

  it.each([
    ["a program in a string", "const program = `import { spawnSync } from \"node:child_process\"; spawnSync(\"a\")`"],
    ["a comment", `// spawnSync("a")\nexport {}`],
    ["a key of that name", `const fake = { spawnSync: () => 1 }\nexport { fake }`],
    ["a call that does not block", `import { spawn } from "node:child_process"\nspawn("a", [])`],
  ])("not meant: %s", (_, source) => expect(unlimited(source)).toEqual([]))
})

describe("the functions that start a command are in one list (T-P6-508)", () => {
  /** A class is no function that is called, and a name with `_` is Node's own. */
  const functionsOf = (module: object): readonly string[] =>
    Object.entries(module).filter(([name, value]) => typeof value === "function" && !name.startsWith("_") && !/^class\b/.test(Function.prototype.toString.call(value)) && name !== "ChildProcess").map(([name]) => name).filter((name) => name !== "default").sort()

  it("the list has each function of node:child_process and of the helper of the tests: one that is missing is seen by no check that uses it", () => {
    expect([...NODE_STARTERS].sort()).toEqual(functionsOf(childProcess))
    expect([...TEST_STARTERS].sort()).toEqual(functionsOf(helper))
    expect([...BLOCKING].sort()).toEqual(functionsOf(childProcess).filter((name) => name.endsWith("Sync")))
  })

  it("a file that loads one of the two modules is recognised, and one that only speaks of them is not", () => {
    for (const load of [`import { spawn } from "node:child_process"`, `const { exec } = require('child_process')`, `import { outputOf as run } from "../../../tests/support/run-command.mjs"`]) expect(loadsStarter(load), load).toBe(true)
    for (const text of ["/** Uses node:child_process. */", `import { x } from "./my-run-command.mjs"`]) expect(loadsStarter(text), text).toBe(false)
  })

  it.each([...STARTERS])("the seam check sees a lake that is started with %s", (name) => {
    const dir = mkdtempSync(path.join(tmpdir(), "tsl-starters-"))
    try {
      const at = (source: string): readonly string[] => {
        writeFileSync(path.join(dir, "a.test.ts"), source)
        return findViolations(dir, ["a.test.ts"]).filter((line) => line.startsWith("a.test.ts"))
      }
      expect(at(`${name}("lake", ["build"])\n`)).toEqual([expect.stringMatching(/^a\.test\.ts:1: L1 spawns `lake` by name/)])
      expect(at(`import { ${name} as start } from "x"\nstart(${JSON.stringify("lean")}, [])\n`)).toEqual([expect.stringContaining("through the alias `start`")])
      // `RegExp.exec(lake)` has the name of one of them.
      expect(at(`${name}(lake, ["build"])\n`)).toEqual(name === "exec" ? [] : [expect.stringMatching(/^a\.test\.ts:1: L1 spawns `lake` \(/)])
      expect(at(`${name}("git", ["log"])\n`)).toEqual([])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
