import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { NODE_22_LACKS } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../src/index.ts"
import { withProject } from "../src/project.ts"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { memoInTests } from "./support/extract-cache.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-830: ts-lean supports Node 22, so a built-in that only Node 26 has is refused. No second Node is needed here: the list is recorded by `scripts/node-lacks.mjs`. */

const ROOT = fileURLToPath(new URL("fixtures/node-lacks", import.meta.url))
const extracted = memoInTests(() => extractTypeValid("tsconfig.json", { repoRoot: ROOT }))
const saidOf = async (id: string): Promise<string | undefined> => (await extracted()).program.diagnostics.find(({ code, message }) => code === "TSL-E255" && message.startsWith(`A built-in that Node 22 does not have: ${id} uses `))?.message
const codesOf = async (file: string, name: string): Promise<readonly string[]> => {
  const outcome = (await extracted()).outcomes.find(({ decl }) => decl.endsWith(`:${file}#${name}`))
  expect(outcome, `${file}#${name}`).toBeDefined()
  return outcome!.status === "refused" ? outcome!.codes : []
}

/** TypeScript 7.0 has no declaration of these. One that a later version declares needs a program, and the last row here says so. */
const UNKNOWN_TO_TYPESCRIPT = ["Intl.Locale.prototype.firstDayOfWeek", "Iterator.concat", "WebAssembly.SuspendError", "WebAssembly.Suspending", "WebAssembly.promising"]
/** Entry by function of `entries.ts`. */
const PROGRAMS = new Map([...readFileSync(`${ROOT}/entries.ts`, "utf8").matchAll(/^\/\* (\S+) \*\/ export const (e\d+)/gm)].map(([, entry, name]) => [entry!, name!]))

describe("each built-in that Node 22 lacks", () => {
  it("has a program, or TypeScript does not know it", () => {
    expect([...PROGRAMS.keys(), ...UNKNOWN_TO_TYPESCRIPT].toSorted()).toEqual(NODE_22_LACKS.toSorted())
  })

  it.each([...PROGRAMS])("%s is refused by its name", async (entry, name) => {
    // A key that is a symbol is refused before anybody asks what it is.
    if (entry === "Iterator.prototype.@@dispose") expect(await codesOf("entries.ts", name)).toEqual(["TSL-E102"])
    else {
      expect(await codesOf("entries.ts", name)).toContain("TSL-E255")
      expect(await saidOf(name)).toContain(` uses \`${entry}\` in line `)
    }
  })

  it("is there in Node 26 and not in Node 22: the one that runs this has all of them or none", () => {
    const { entries, has } = JSON.parse(outputOf(process.execPath, ["scripts/node-lacks.mjs", "--running"])) as { readonly entries: number; readonly has: readonly string[] }
    expect(entries).toBe(NODE_22_LACKS.length)
    // `Promise.try` came with Node 24.
    expect(has).toEqual("try" in Promise ? NODE_22_LACKS : [])
  })

  it("those without a program are still unknown to TypeScript", () => {
    withProject({ repoRoot: ROOT, tsconfig: "tsconfig.json" }, ({ program: project }) => {
      const library = project.getSourceFileNames().filter((name) => /\/lib\.[^/]+\.d\.ts$/.test(name)).map((name) => project.getSourceFile(name)!.text).join("\n")
      expect(library).toMatch(/\bf16round\(/)
      const declared = (entry: string): boolean => {
        const name = entry.split(".").at(-1)!
        if (name === "concat") return /interface IteratorConstructor\b[^}]*\bconcat\b/.test(library)
        return new RegExp(`\\b${name}\\b`).test(library)
      }
      expect(UNKNOWN_TO_TYPESCRIPT.filter(declared)).toEqual([])
    })
  })
})

describe("each way to use one", () => {
  it.each([
    "called", "optional", "byKey", "byConstantKey", "byTemplateKey", "escapedName", "asked", "askedWithIn", "guarded", "held1", "pattern", "renamed", "byKeyInPattern", "aliased", "aliasedElsewhere",
    "ofTable", "parameter", "bound", "picked", "handedOn", "nested", "throughGlobal", "byDefault", "Box",
  ])("%s is refused, and the message names the built-in, Node 22 and what to write instead", async (name) => {
    expect((await extracted()).outcomes.find(({ decl }) => decl.endsWith(`:ways.ts#${name}`))).toMatchObject({ status: "refused", codes: expect.arrayContaining(["TSL-E255"]) })
    expect(await saidOf(name)).toMatch(/^A built-in that Node 22 does not have: .* uses `(?:Math\.f16round|RegExp\.escape)` in line \d+\. Instead, \S/)
  })

  it.each([["ofOtherFile", "TSL-E217"], ["ofPatternElsewhere", "TSL-E213"], ["ofNamespace", "TSL-E213"], ["usesCaller", "TSL-E217"]])("%s goes with what it uses (%s)", async (name, code) => {
    expect(await codesOf("ways.ts", name)).toEqual([code])
  })
  it("so does the constant that holds it", async () => {
    expect([await codesOf("held.ts", "round"), await codesOf("held.ts", "table")]).toEqual([["TSL-E213", "TSL-E255"], ["TSL-E255"]])
  })

  it.each([
    ["inAny", "TSL-E213"], ["inHeld", "TSL-E213"], ["inParameter", "TSL-E100"], ["inGlobal", "TSL-E213"], ["inOwnType", "TSL-E213"], ["inText", "TSL-E213"], ["inTypeof", "TSL-E213"], ["inMap", "TSL-E213"],
    ["inInterface", "TSL-E217"], ["inAssigned", "TSL-E213"], ["inReturned", "TSL-E305"], ["inArgument", "TSL-E213"],
  ])("%s, where the type does not say which built-in it is, is refused by another rule (%s)", async (name, code) => {
    expect(await codesOf("hidden.ts", name)).toEqual([code])
  })

  it("a name of the program, a type alone and a built-in beside it are none", async () => {
    for (const name of ["own", "typeAlone", "escape", "ownFunction", "float"]) expect(await codesOf("ways.ts", name), name).not.toContain("TSL-E255")
    for (const name of ["escape", "ownFunction", "float"]) expect(await codesOf("ways.ts", name), name).toEqual([])
  })
})
