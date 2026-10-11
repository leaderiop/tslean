import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../../front/src/extract.ts"
import { buildSourceMap, translate, verifySourceMap } from "../src/index.ts"
const REPO = resolve(import.meta.dirname, "../../..")

/** T-OUT-12: `DeclarationOutcome.leanLine` is the line of the declaration's `def` whatever precedes it. A module
 * constant whose initialiser needs a `do` block is ONE element of the emission holding several physical lines; the
 * assembler counts every physical line, so the declarations after it (and the source map built from the outcomes)
 * are exact. */

const DIR = "packages/translate/test/fixtures/constant-line-sites"

async function run() {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
  const translation = translate(program.modules)
  const mod = program.modules[0]!
  const identity = translation.modules.get(mod.path)!
  const text = translation.files[identity.file]!
  return { translation, mod, identity, text, lines: text.split("\n") }
}

describe("leanLine after a multi-line constant (T-OUT-12)", () => {
  it("the fixture has multi-line constants (the shape under test)", async () => {
    const { text } = await run()
    const constant = text.split("\n").findIndex((l) => l.startsWith("def MAYBE"))
    const next = text.split("\n").findIndex((l) => l.startsWith("def PLAIN"))
    expect(constant).toBeGreaterThan(-1)
    expect(next - constant).toBeGreaterThan(2)
  })

  it("every declaration's leanLine is the line of its own def", async () => {
    const { translation, mod, lines } = await run()
    const outcomes = [...translation.declarations.values()].filter((d) => d.module === mod.path)
    expect(outcomes.map((o) => o.status)).not.toContain("refused")
    expect(outcomes.filter((o) => o.kind !== "type").length).toBe(9)
    for (const o of outcomes) {
      if (o.kind === "type") continue
      const name = o.id.slice(o.id.indexOf("#") + 1)
      expect(lines[o.leanLine - 1], `${name} at line ${o.leanLine}`).toMatch(new RegExp(`^\\s*def ${name}(?![\\w'])`))
    }
  })

  it("the source map round-trips: each entry's line declares it, and the spans name the declaration", async () => {
    const { translation, mod, identity, text } = await run()
    const map = buildSourceMap(translation, mod.path, { refused: [], typeSpans: [] })
    expect(map.entries.length).toBe(9)
    const source = readFileSync(join(REPO, DIR, "input.ts"), "utf8")
    const readSource = (file: string) => (file === mod.path ? source : undefined)
    expect(verifySourceMap(map, { prefix: identity.lean, leanFile: text, readSource })).toEqual([])
    const lines = text.split("\n")
    for (const e of map.entries) expect(lines[e.leanLine - 1]).toContain(`def ${e.lean.slice(identity.lean.length + 1)}`)
  })

  it("the declarations after the multi-line constants are in order and exact (after, control, isEven, isOdd, LAST)", async () => {
    const { translation, lines } = await run()
    const at = (name: string): number => {
      const o = [...translation.declarations.values()].find((d) => d.id.endsWith(`#${name}`))!
      return o.leanLine
    }
    for (const name of ["after", "control", "isEven", "isOdd"]) expect(lines[at(name) - 1]).toMatch(new RegExp(`def ${name}\\b`))
    // The mutual block is untouched by the fix: `mutual` opens right before the first member, `end` closes the block.
    expect(lines[at("isEven") - 2]).toBe("mutual")
    expect(lines[at("isOdd") - 1]).toMatch(/^ {2}def isOdd/)
    expect(lines.slice(at("isOdd")).find((l) => l !== "" && !l.startsWith(" "))).toBe("end")
    expect(at("LAST")).toBeLessThan(at("after"))
    expect(at("after")).toBeLessThan(at("control"))
    expect(at("control")).toBeLessThan(at("isEven"))
  })
})
