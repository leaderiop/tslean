import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-802: a constant that only carries a schema is refused where it reads a name of another file before that one has a value, as any constant is. */

const REPO = join(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/schema-cycles"

/** Whether Node loads the program that begins with this file. */
const loads = (file: string): boolean => {
  const code = `import(${JSON.stringify(join(REPO, DIR, `${file}.ts`))}).then(() => console.log("loads"), (e) => console.log(e instanceof ReferenceError ? "fails" : String(e)))`
  const said = outputOf(process.execPath, ["--no-warnings", "--input-type=module", "-e", code]).trim()
  expect(said, file).toMatch(/^(loads|fails)$/)
  return said === "loads"
}

describe("schema constants on an import cycle (T-P6-802)", () => {
  it.each(["named", "module"])("are refused where Node fails to load them, and are wiring where it does not: %s", async (how) => {
    const { outcomes } = await extractCached(`${DIR}/tsconfig.json`, REPO)
    const of = (file: string): Readonly<Record<string, string>> =>
      Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${how}-${file}.ts#`)).map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status]))
    expect([loads(`${how}-early-a`), loads(`${how}-early-b`)]).toEqual([false, false])
    expect({ ...of("early-a"), ...of("early-b") }).toEqual({ baseA: "typeOnly", x: "TSL-E249", reader: "TSL-E217", seven: "extracted", fromB: "TSL-E249" })

    expect([loads(`${how}-late-a`), loads(`${how}-late-b`)]).toEqual([true, true])
    const { getB: _, ...late } = { ...of("late-a"), ...of("late-b") }
    expect(late).toEqual({ lateA: "typeOnly", suspended: "typeOnly", byName: "typeOnly", inFilter: "typeOnly", lateB: "typeOnly" })

    expect([loads(`${how}-run-a`), loads(`${how}-run-b`)]).toEqual([true, false])
    expect({ ...of("run-a"), ...of("run-b") }).toEqual({ runA: "typeOnly", mapped: "TSL-E249", runB: "typeOnly" })

    expect([loads(`${how}-piped-a`), loads(`${how}-piped-b`)]).toEqual([true, false])
    expect({ ...of("piped-a"), ...of("piped-b") }).toEqual({ pipedA: "typeOnly", piped: "TSL-E249", pipedB: "typeOnly" })

    expect(loads(`${how}-never`)).toBe(false)
    expect(of("never")).toMatchObject({ never: "TSL-E242" })

    expect([loads(`${how}-both-a`), loads(`${how}-both-b`)]).toEqual([true, false])
    expect({ ...of("both-a"), ...of("both-b") }).toEqual({ bothA: "typeOnly", both: "TSL-E249", bothB: "typeOnly" })
  })
})
