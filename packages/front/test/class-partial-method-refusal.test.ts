import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { extractCached } from "./support/extract-cache.ts"

/** T-P0-70: when one method of a class is refused, the outcomes and the program agree. The class type keeps its outcome,
 * each method has its own (the methods before AND after the refused one are lowered), every function in the program has an
 * outcome, and every refused outcome has a located diagnostic in `program.diagnostics`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/class-partial-method-refusal"
const TSCONFIG = `${DIR}/tsconfig.json`
const SOURCE = readFileSync(new URL("./fixtures/class-partial-method-refusal/classes.ts", import.meta.url), "utf8")
const LINES = SOURCE.split("\n")

/** The 1-based line of the first line starting with `  <method>(` inside `export class <cls>`. */
function methodLine(cls: string, method: string): number {
  const start = LINES.findIndex((line) => line.startsWith(`export class ${cls} `))
  if (start < 0) throw new Error(`no class ${cls} in the fixture`)
  const offset = LINES.slice(start).findIndex((line) => line.startsWith(`  ${method}(`))
  if (offset < 0) throw new Error(`no method ${cls}.${method} in the fixture`)
  return start + offset + 1
}

async function extraction() {
  const { program, outcomes } = await extractCached(TSCONFIG, repositoryRoot())
  const module = program.modules.find((m) => m.path.endsWith("class-partial-method-refusal/classes.ts"))
  if (module === undefined) throw new Error("the fixture module was not extracted")
  const rel = module.path
  const outcome = (decl: string) => outcomes.find((o) => o.decl === decl)
  const functionNames = module.functions.map((f) => f.name)
  return { program, outcomes, module, rel, outcome, functionNames }
}

describe("a class whose method is refused (T-P0-70)", () => {
  it("every function in the program has an extracted outcome, and every refused outcome a located diagnostic", { timeout: 30000 }, async () => {
    const { program, outcomes } = await extraction()
    const byDecl = new Map(outcomes.map((o) => [o.decl, o]))
    for (const module of program.modules) {
      for (const fn of module.functions) expect(byDecl.get(fn.id)?.status, fn.id).toBe("extracted")
    }
    const fixtureOutcomes = outcomes.filter((o) => o.decl.includes("class-partial-method-refusal/classes.ts#"))
    expect(fixtureOutcomes.length).toBeGreaterThan(0)
    for (const refused of fixtureOutcomes.filter((o) => o.status === "refused")) {
      for (const code of refused.codes) {
        const located = program.diagnostics.some((d) => d.code === code && d.span?.file.endsWith("class-partial-method-refusal/classes.ts"))
        expect(located, `${refused.decl} ${code}`).toBe(true)
      }
    }
  })

  it("the finding's fixture: Acc.m2 refused TSL-E101 at its line; Acc.m1 and the type keep their outcomes", { timeout: 30000 }, async () => {
    const { program, rel, outcome, functionNames } = await extraction()
    expect(outcome(`t:${rel}#Acc`)?.status).toBe("extracted")
    expect(outcome(`v:${rel}#Acc.m1`)?.status).toBe("extracted")
    expect(outcome(`v:${rel}#Acc.m2`)).toMatchObject({ status: "refused", codes: ["TSL-E101"] })
    expect(functionNames).toContain("Acc.m1")
    expect(functionNames).not.toContain("Acc.m2")
    const diagnostic = program.diagnostics.find((d) => d.code === "TSL-E101" && d.span?.file === rel && d.span.line === methodLine("Acc", "m2"))
    expect(diagnostic).toBeDefined()
  })

  for (const [cls, refused] of [["First", "a"], ["Middle", "b"], ["Last", "c"]] as const) {
    it(`${cls}: the refused method ${cls}.${refused} is located; every other method is lowered`, { timeout: 30000 }, async () => {
      const { program, rel, outcome, functionNames } = await extraction()
      expect(outcome(`t:${rel}#${cls}`)?.status).toBe("extracted")
      for (const method of ["a", "b", "c"]) {
        const decl = `v:${rel}#${cls}.${method}`
        if (method === refused) {
          expect(outcome(decl)).toMatchObject({ status: "refused", codes: ["TSL-E101"] })
          expect(functionNames).not.toContain(`${cls}.${method}`)
        } else {
          expect(outcome(decl)?.status, decl).toBe("extracted")
          expect(functionNames).toContain(`${cls}.${method}`)
        }
      }
      const located = program.diagnostics.filter((d) => d.code === "TSL-E101" && d.span?.file === rel && d.span.line === methodLine(cls, refused))
      expect(located).toHaveLength(1)
    })
  }

  it("an overloaded middle method is refused once at its first signature; the method after its implementation is lowered", { timeout: 30000 }, async () => {
    const { program, rel, outcomes, outcome, functionNames } = await extraction()
    expect(outcome(`t:${rel}#Overloaded`)?.status).toBe("extracted")
    expect(outcome(`v:${rel}#Overloaded.a`)?.status).toBe("extracted")
    expect(outcome(`v:${rel}#Overloaded.b`)).toMatchObject({ status: "refused", codes: ["TSL-E230"] })
    expect(outcomes.filter((o) => o.decl === `v:${rel}#Overloaded.b`)).toHaveLength(1)
    expect(outcome(`v:${rel}#Overloaded.c`)?.status).toBe("extracted")
    expect(functionNames).toEqual(expect.arrayContaining(["Overloaded.a", "Overloaded.c"]))
    expect(functionNames).not.toContain("Overloaded.b")
    const located = program.diagnostics.filter((d) => d.code === "TSL-E230" && d.span?.file === rel && d.span.line === methodLine("Overloaded", "b"))
    expect(located).toHaveLength(1)
  })

  it("a method that calls its refused sibling is not in the program; the independent method stays", { timeout: 30000 }, async () => {
    const { rel, outcome, functionNames } = await extraction()
    expect(outcome(`v:${rel}#Caller.a`)).toMatchObject({ status: "refused", codes: ["TSL-E101"] })
    // A call through `this` does not resolve in v0 (TSL-E213), whatever the callee's outcome; the caller is refused, located.
    expect(outcome(`v:${rel}#Caller.b`)?.status).toBe("refused")
    expect(outcome(`v:${rel}#Caller.c`)?.status).toBe("extracted")
    expect(functionNames).not.toContain("Caller.b")
    expect(functionNames).toContain("Caller.c")
  })

  it("a class with no refused method is unchanged", { timeout: 30000 }, async () => {
    const { rel, outcome, functionNames } = await extraction()
    expect(outcome(`t:${rel}#Clean`)?.status).toBe("extracted")
    expect(outcome(`v:${rel}#Clean.a`)?.status).toBe("extracted")
    expect(outcome(`v:${rel}#Clean.b`)?.status).toBe("extracted")
    expect(functionNames).toEqual(expect.arrayContaining(["Clean.a", "Clean.b"]))
  })
})
