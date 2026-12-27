import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-36: a module-level declarator that binds no single name (a destructuring `const [a, b] = e` or `const { x } = o`,
 * refused TSL-E230 until T-P6-19) took the outcome id `v:<rel>#anonymous`. Two of them in one module gave two outcome rows
 * with one id, and the id was also the id of a real declaration named `anonymous` (qadi's `AuthSubject.ts` has one), so a
 * report, the census or the digest keyed by id could hide or overwrite a row. Such a row is now named by the names it
 * binds and its position, `v:<rel>#{a,b}@<line>:<column>`: a brace never occurs in an identifier, so it is no user
 * declaration's id, and the position separates two patterns that bind the same names (`var [r]` twice) or none. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/anonymous-outcome-id"
const id = (name: string): string => `v:${DIR}/input.ts#${name}`

async function extracted() {
  return extractCached(`${DIR}/tsconfig.json`, repositoryRoot())
}

describe("every outcome row has a distinct declaration id (T-P6-36)", () => {
  it("two destructuring declarations of one module have two outcome rows with distinct ids", async () => {
    const { outcomes } = await extracted()
    const decls = outcomes.map((o) => o.decl as string)
    expect(decls.length).toBe(new Set(decls).size)
  })

  it("a destructuring row is named by its bound names and the position of its pattern, and stays refused TSL-E230", async () => {
    const { outcomes } = await extracted()
    const refused = outcomes.filter((o) => o.codes.includes("TSL-E230" as never)).map((o) => o.decl as string)
    expect(refused).toEqual([
      id("{a,b}@4:14"),
      id("{x,z,rest}@5:14"),
      id("{r}@7:5"),
      id("{r}@8:5"),
      id("{}@9:7"),
      id("{}@10:7"),
    ])
    for (const decl of refused) expect(outcomes.find((o) => o.decl === decl)?.status).toBe("refused")
  })

  it("an ambient destructuring declaration (refused TSL-E243) is named the same way", async () => {
    const { outcomes } = await extracted()
    const ambient = outcomes.filter((o) => (o.decl as string).startsWith(`v:${DIR}/ambient.ts#`))
    expect(ambient.map((o) => [o.decl, o.status, o.codes])).toEqual([
      [`v:${DIR}/ambient.ts#{p,q}@2:15`, "refused", ["TSL-E243"]],
      [`v:${DIR}/ambient.ts#{s}@3:15`, "refused", ["TSL-E243"]],
      [`v:${DIR}/ambient.ts#t`, "extracted", []],
    ])
  })

  it("the constant named `anonymous` keeps the only row with its id, and that row is extracted", async () => {
    const { outcomes } = await extracted()
    const rows = outcomes.filter((o) => o.decl === id("anonymous"))
    expect(rows.map((o) => o.status)).toEqual(["extracted"])
    expect(outcomes.find((o) => o.decl === id("readAnonymous"))?.status).toBe("extracted")
  })

  it("the ids are the same on a second extraction", async () => {
    const first = (await extracted()).outcomes.map((o) => o.decl)
    const second = (await extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })).outcomes.map((o) => o.decl)
    expect(second).toEqual(first)
  })
})
