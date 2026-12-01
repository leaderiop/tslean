import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"

/** T-P0-68: a property of a function value. A TypeScript expando assignment (`f.v = 5` at module level) gives a
 * function properties the model does not hold, and the ES properties of a function (`length`, `name`) are not
 * modelled either: the translator emitted the read as a Lean projection that does not elaborate (`Invalid field 'v':
 * The environment does not contain 'Function.v'`), and a model of the read would read the first value only. A read of
 * a property of a function value is refused, located (`TSL-E214`, or `TSL-E230` where the receiver's type is a
 * callable object type), and a function whose symbol has expando properties holds module state for EL-COMP-005 §2.1
 * (T-P2-56): refused `TSL-E244` when unmodelled code writes it, every reader `TSL-E217`. */

const DIR = "packages/front/test/fixtures/function-expando-properties"
const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

interface Outcome {
  readonly decl: string
  readonly status: string
  readonly codes: readonly string[]
  readonly span?: { readonly line: number }
}

async function outcomes(): Promise<{ readonly byName: ReadonlyMap<string, Outcome>; readonly diagnostics: readonly { readonly code: string; readonly message: string; readonly span?: { readonly file: string; readonly line: number; readonly column: number } }[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const byName = new Map<string, Outcome>()
  for (const o of outcomes as readonly Outcome[]) byName.set(o.decl.slice(o.decl.indexOf("#") + 1), o)
  return { byName, diagnostics: program.diagnostics as never }
}

describe("a property of a function value (T-P0-68)", () => {
  it("refuses a read of a built-in property of a function value (`length`, `name`, by key, through `?.`), located TSL-E214", async () => {
    const { byName, diagnostics } = await outcomes()
    for (const [name, line] of [["plainLen", 30], ["plainName", 31], ["plainElem", 32], ["arrowLen", 34], ["maybeLen", 35]] as const) {
      expect(byName.get(name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      const located = diagnostics.find((d) => d.code === "TSL-E214" && d.span?.line === line)
      expect(located, name).toBeDefined()
      expect(located!.message, name).toContain("property of a function value")
    }
  })

  it("refuses a read of an expando property, located at the read", async () => {
    const { byName, diagnostics } = await outcomes()
    for (const [name, line] of [["fVal", 7], ["hVal", 12], ["hElem", 16], ["self", 19]] as const) {
      const o = byName.get(name)
      expect(o?.status, name).toBe("refused")
      const code = o!.codes[0]!
      expect(["TSL-E214", "TSL-E230"], name).toContain(code)
      expect(diagnostics.some((d) => d.code === code && d.span?.line === line), name).toBe(true)
    }
  })

  it("a function (declaration or const) with expando properties holds module state: TSL-E244, its callers TSL-E217", async () => {
    const { byName, diagnostics } = await outcomes()
    for (const name of ["f", "h", "k"]) {
      expect(byName.get(name), name).toMatchObject({ status: "refused", codes: ["TSL-E244"] })
      expect(diagnostics.find((d) => d.code === "TSL-E244" && d.message.includes(`: ${name} holds module state`)), name).toBeDefined()
    }
    for (const name of ["callH", "kCall"]) {
      expect(byName.get(name), name).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
    }
  })

  it("a function without expando properties holds no state: it and its callers stay extracted", async () => {
    const { byName } = await outcomes()
    for (const name of ["plain", "arrow", "callPlain", "callArrow"]) expect(byName.get(name), name).toMatchObject({ status: "extracted" })
    // The control is live: the module-level `calls.push(plain(1, 2), arrow(3))` is unmodelled code that writes, and it
    // reaches `plain` and `arrow`; only `calls` holds state.
    expect(byName.get("calls"), "calls").toMatchObject({ status: "refused", codes: ["TSL-E244"] })
  })
})
