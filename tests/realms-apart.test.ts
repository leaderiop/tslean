import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { openRealms, realmsApart } from "./support/realms.mjs"
import { outputOf } from "./support/run-command.mjs"

/* T-P6-880: a program of a test that runs in a realm runs in a thread of its own (support/realms.mjs, which says why). */

const ROOT = path.resolve(import.meta.dirname, "..")
const realms = realmsApart()
const ON_A_PROTOTYPE = "Array.prototype[0] = 1; delete Array.prototype[0]"

/** Test files that make a realm in the thread of the test, and why that slows nothing. */
const HERE: Readonly<Record<string, string>> = {
  "packages/front/test/node-reads.test.ts": "none: a text for a Node of its own, which compiles what it reads and makes no realm",
  "packages/tsir/test/is-date.test.ts": "two realms, which give an object each and change nothing: the test asks about an object of another realm",
}
/** A realm, or a script in this one, that the file itself makes. What stands in a text is a program that the front end reads, or that another Node runs. */
const MAKES_A_REALM = /^import\b.*\bfrom ["'](?:node:)?vm["']|^(?:const|let|var)\b[^"'`]*\b(?:import|require|getBuiltinModule)\(["'](?:node:)?vm["']\)/m

it("no test makes realms in the thread that the next test files have too", () => {
  const files = outputOf("git", ["ls-files", "--cached", "--others", "--exclude-standard", "packages", "tests"], { cwd: ROOT }).split("\n")
    .filter((file) => /^(?:packages\/[^/]+\/test|tests)\/.*\.(?:ts|mts|mjs|js)$/.test(file) && !/^tests\/(?:fixtures\/|support\/realms-thread\.mjs$)|\/fixtures\//.test(file))
  expect(files.length).toBeGreaterThan(1_000)
  expect(files.filter((file) => MAKES_A_REALM.test(readFileSync(path.join(ROOT, file), "utf8")))).toEqual(Object.keys(HERE))
})

it.each([
  'import { createContext } from "node:vm"',
  'import * as vm from "vm"',
  'const { runInNewContext } = require("node:vm")',
  'const vm = await import("node:vm")',
  'const vm = process.getBuiltinModule("vm")',
])("a new one is found: %s", (line) => {
  expect(MAKES_A_REALM.test(`const a = 1\n${line}\n`)).toBe(true)
})

describe("the programs of a thread", () => {
  it("have a realm each, and the scripts of one program have the same", () => {
    expect(realms.answers(["globalThis.a = 1; Array.prototype.b = 2; typeof a", "typeof a + typeof [].b", ["var a = 1", "a + 1"]])).toEqual(["number", "undefinedundefined", 2])
  })
  it("say what they throw, and the next question has its answers", () => {
    expect(() => realms.answers(["1", "throw new Error('mine')", "2"])).toThrow(/mine[^]*in the program:\nthrow new Error/)
    expect(() => realms.answer("() => 1")).toThrow("an answer cannot leave the thread")
    expect(realms.answers(["3", "4"])).toEqual([3, 4])
    expect(realms.answers([])).toEqual([])
  })
  it("have nothing of Node, and a thread that was ended begins anew", async () => {
    const apart = openRealms()
    expect(apart.answer("typeof process + typeof require")).toBe("undefinedundefined")
    await apart.end()
    expect(apart.answer("6")).toBe(6)
    await apart.end()
  })
  it("do not stand still for ever: the error names the program, and the next question has a new thread", async () => {
    const short = openRealms({ stillMs: 3_000 })
    try {
      expect(() => short.answers(["1", "for (;;) { }", "2"])).toThrow("no program ended for 3000 ms. Number 2 of 3 runs:\nfor (;;) { }")
      expect(short.answer("5")).toBe(5)
    } finally {
      await short.end()
    }
  })
})

it("a program that puts an element on a prototype leaves our lists as they were, and one in this thread does not", () => {
  // (What V8 knows is asked of V8 itself, in a Node of its own: no clock says it for sure.)
  const script = `const { openRealms } = await import(${JSON.stringify(new URL("./support/realms.mjs", import.meta.url).href)})
    const { getHeapStatistics } = await import("node:v8"), { createContext, runInContext } = await import("node:vm")
    const knows = new Function("return %NoElementsProtector()"), said = [knows()]
    const realms = openRealms(), program = ${JSON.stringify(ON_A_PROTOTYPE)}
    realms.answers(Array.from({ length: 50 }, () => program))
    said.push(knows(), getHeapStatistics().number_of_native_contexts)
    await realms.end()
    runInContext(program, createContext({}))
    console.log(JSON.stringify([...said, knows()]))`
  expect(JSON.parse(outputOf(process.execPath, ["--allow-natives-syntax", "--input-type=module", "-e", script], { cwd: ROOT }))).toEqual([true, true, 1, false])
})

it("a program that ends the thread, by a promise that nobody takes, is no wait for the next question", () => {
  const script = `const { openRealms } = await import(${JSON.stringify(new URL("./support/realms.mjs", import.meta.url).href)})
    const realms = openRealms(), said = [realms.answer("Promise.reject(new Error('left alone')); 1")]
    process.on("uncaughtException", (error) => { said.push(error.message) })
    const begin = performance.now()
    while (said.length < 2) await new Promise((done) => setTimeout(done, 5))
    try { realms.answer("2") } catch (error) { said.push(error.message) }
    console.log(JSON.stringify([...said, realms.answer("3"), performance.now() - begin < 90_000]))
    await realms.end()`
  expect(JSON.parse(outputOf(process.execPath, ["--input-type=module", "-e", script], { cwd: ROOT }))).toEqual([1, "left alone", "the thread of the realms has ended by itself", 3, true])
})
