import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { programConfig } from "./support/program-config.ts"
import { programsInNode } from "./support/programs-in-node.ts"
import type { WrittenProgram } from "./support/programs-in-node.ts"

/** T-P6-870: programs that are compiled and run together do not see each other. Each of the first ones would change its neighbours, if anything were
 * shared; the last ones look for a change. */

const made: string[] = []
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })))

interface One {
  readonly name: string
  /** The text of `m.ts`, a CommonJS file. */
  readonly text: string
  readonly runs?: readonly (readonly string[])[]
  readonly processorMs?: number
  readonly stillMs?: number
}

const RUN = `const m = await import("./m.js")\nprocess.stdout.write(String(m.default.read()))\n`
const write = ({ text, runs = [[]], processorMs, stillMs }: One): WrittenProgram => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-programs-in-node-test-"))
  made.push(dir)
  mkdirSync(join(dir, "out"))
  writeFileSync(join(dir, "m.ts"), text)
  writeFileSync(join(dir, "package.json"), "{}")
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { module: "nodenext", outDir: "out", types: [] }, files: ["m.ts"] }))
  return { dir, runs, out: { "run.mjs": RUN, "package.json": "{}" }, ...(processorMs === undefined ? {} : { processorMs }), ...(stillMs === undefined ? {} : { stillMs }) }
}

/** It says everything that another program could have left. */
const LOOKS = `
declare const globalThis: { left?: string }
declare const process: { argv: string[]; env: Record<string, string | undefined>; exitCode?: number; getBuiltinModule(name: string): { _cache: object } }
export const read = (): string => [
  [1, 2].map((n) => n + 1).join(), String(globalThis.left), String(process.env["TSL_LEFT"]), String(process.exitCode), process.argv.slice(2).join(),
  Object.keys(process.getBuiltinModule("node:module")._cache).length,
].join(" ")
`
const CHANGES: One = {
  name: "changes what is there for everybody",
  text: `
declare const globalThis: { left?: string }
declare const process: { argv: string[]; env: Record<string, string | undefined>; exitCode?: number }
Array.prototype.map = () => { throw new Error("changed") }
globalThis.left = "left"
process.env["TSL_LEFT"] = "left"
process.argv.push("left")
export const read = (): string => "changed"
`,
}
const ENDS: One = { name: "ends its process", text: `declare const process: { exit(code: number): never }\nexport const read = (): string => process.exit(3)\n` }
const THROWS: One = { name: "throws", text: `export const read = (): string => { throw new RangeError("its own") }\n` }
const WRONG: One = { name: "does not compile", text: `export const read = (): string => 1\n` }
const WRONG_TOO: One = { name: "does not compile either", text: `\nexport const read = (): number => "1"\n` }
const SPINS: One = { name: "works for ever", text: `export const read = (): string => { for (;;); }\n`, processorMs: 500 }
const WAITS: One = { name: "waits for ever", text: `declare const setInterval: (run: () => void, ms: number) => void\nsetInterval(() => {}, 1000)\nexport const read = (): string => "waits"\n`, stillMs: 2_000 }
const FIRST: One = { name: "looks, with no argument", text: LOOKS }
const LAST: One = { name: "looks, in two runs", text: LOOKS, runs: [["a"], ["b", "c"]] }

describe("the programs of a test file, compiled by one compiler and run by one Node (T-P6-870)", () => {
  const inNode = programsInNode([FIRST, CHANGES, ENDS, THROWS, WRONG, WRONG_TOO, SPINS, WAITS, LAST], write)

  it("runs each one in its own state, with its own arguments", () => {
    // One file is in the cache of CommonJS: its own.
    expect(inNode(FIRST).outputs()).toEqual(["2,3 undefined undefined undefined  1"])
    expect(inNode(LAST).outputs()).toEqual(["2,3 undefined undefined undefined a 1", "2,3 undefined undefined undefined b,c 1"])
    expect(inNode(CHANGES).outputs()).toEqual(["changed"])
  })

  it("says of a program that failed how it failed, and of no other one", () => {
    expect(() => inNode(ENDS).outputs()).toThrow("it ended with exit code 3")
    expect(() => inNode(THROWS).outputs()).toThrow("RangeError: its own")
    expect(() => inNode(SPINS).outputs()).toThrow("it did not end within 500 ms of processor time")
    expect(() => inNode(WAITS).outputs()).toThrow("it did not end, and stood still for 2000 ms")
  })

  it("says what the compiler says of a program, and only that", () => {
    const said = (one: One): string => {
      try {
        return inNode(one).outputs().join()
      } catch (error) {
        return String(error)
      }
    }
    expect(said(WRONG).match(/m\.ts\(.*/g)).toEqual(["m.ts(1,35): error TS2322: Type 'number' is not assignable to type 'string'."])
    expect(said(WRONG_TOO).match(/m\.ts\(.*/g)).toEqual(["m.ts(2,35): error TS2322: Type 'string' is not assignable to type 'number'."])
  })

  it("has no answer for a program that it was not given", () => {
    expect(() => inNode({ name: "", text: "" })).toThrow("this program is not among those")
  })
})
