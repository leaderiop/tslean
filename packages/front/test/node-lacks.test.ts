import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { NODE_22_LACKS } from "@ts-lean/tsir/builtins"
import { extractTypeValid } from "../src/index.ts"
import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-830: ts-lean supports Node 22, so a built-in that only Node 26 has is refused. No second Node is needed here: the list is recorded by `scripts/node-lacks.mjs`. */

const ROOT = fileURLToPath(new URL("fixtures/node-lacks", import.meta.url))
const { program, outcomes } = await extractTypeValid("tsconfig.json", { repoRoot: ROOT })
const saidOf = (id: string): string | undefined => program.diagnostics.find(({ code, message }) => code === "TSL-E255" && message.startsWith(`A built-in that Node 22 does not have: ${id} uses `))?.message
const codesOf = (file: string, name: string): readonly string[] => {
  const outcome = outcomes.find(({ decl }) => decl.endsWith(`:${file}#${name}`))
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

  it.each([...PROGRAMS])("%s is refused by its name", (entry, name) => {
    // A key that is a symbol is refused before anybody asks what it is.
    if (entry === "Iterator.prototype.@@dispose") expect(codesOf("entries.ts", name)).toEqual(["TSL-E102"])
    else {
      expect(codesOf("entries.ts", name)).toContain("TSL-E255")
      expect(saidOf(name)).toContain(` uses \`${entry}\` in line `)
    }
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
  ])("%s is refused, and the message names the built-in, Node 22 and what to write instead", (name) => {
    expect(outcomes.find(({ decl }) => decl.endsWith(`:ways.ts#${name}`))).toMatchObject({ status: "refused", codes: expect.arrayContaining(["TSL-E255"]) })
    expect(saidOf(name)).toMatch(/^A built-in that Node 22 does not have: .* uses `(?:Math\.f16round|RegExp\.escape)` in line \d+\. Instead, \S/)
  })

  it.each([["ofOtherFile", "TSL-E217"], ["ofPatternElsewhere", "TSL-E213"], ["ofNamespace", "TSL-E213"], ["usesCaller", "TSL-E217"]])("%s goes with what it uses (%s)", (name, code) => {
    expect(codesOf("ways.ts", name)).toEqual([code])
  })
  it("so does the constant that holds it", () => {
    expect([codesOf("held.ts", "round"), codesOf("held.ts", "table")]).toEqual([["TSL-E213", "TSL-E255"], ["TSL-E255"]])
  })

  it.each([
    ["inAny", "TSL-E213"], ["inHeld", "TSL-E213"], ["inParameter", "TSL-E100"], ["inGlobal", "TSL-E213"], ["inOwnType", "TSL-E213"], ["inText", "TSL-E213"], ["inTypeof", "TSL-E213"], ["inMap", "TSL-E213"],
    ["inInterface", "TSL-E217"], ["inAssigned", "TSL-E213"], ["inReturned", "TSL-E305"], ["inArgument", "TSL-E213"],
  ])("%s, where the type does not say which built-in it is, is refused by another rule (%s)", (name, code) => {
    expect(codesOf("hidden.ts", name)).toEqual([code])
  })

  it("a name of the program, a type alone and a built-in beside it are none", () => {
    for (const name of ["own", "typeAlone", "escape", "ownFunction", "float"]) expect(codesOf("ways.ts", name), name).not.toContain("TSL-E255")
    expect(["escape", "ownFunction", "float"].map((name) => codesOf("ways.ts", name))).toEqual([[], [], []])
  })
})
