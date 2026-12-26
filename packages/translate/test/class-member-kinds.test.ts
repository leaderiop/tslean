import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P6-09: the translator's half of class member kinds. A constructor, a get accessor and a static method are ordinary
 * functions over the class's record (`Class.constructor` returns it; `Class.key` takes it as `self` or not at all), so every
 * extracted declaration of the front end's fixture is emitted. Real Lean against FRESH Node runs: each function that
 * builds an instance with `new`, reads an accessor of it or calls a static method returns (or throws) what Node does.
 * The DRT half is packages/cli/test/drt-class-member-kinds.test.ts. */

const ADMITTED = "packages/front/test/fixtures/class-member-kinds/admitted.ts"

const codec = valueCodec(typeTable([]))
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`

const ROWS: readonly { readonly fn: string; readonly args: readonly number[] }[] = [
  ...[[3, 4], [-3, 4], [0, 7]].flatMap(([w, h]) => ["rectWidth", "rectArea", "rectPerimeter"].map((fn) => ({ fn, args: [w!, h!] }))),
  ...[0, 5, -2].map((side) => ({ fn: "squareSide", args: [side] })),
  { fn: "defaultsCount", args: [] },
  ...[-1, 0, 3].map((n) => ({ fn: "positiveDoubled", args: [n] })),
]

async function admitted(): Promise<{ readonly module: TsirModule; readonly extracted: ReadonlySet<string> }> {
  const { program, outcomes } = await recorded(`packages/front/test/fixtures/class-member-kinds/tsconfig.json`)
  const module = program.modules.find((m) => m.path === ADMITTED) as TsirModule
  return { module, extracted: new Set(outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)) }
}

describe("class member kinds through the translator (T-P6-09)", () => {
  it("every extracted function, the constructors, accessors and static method included, is emitted", { timeout: 120000 }, async () => {
    const { module, extracted } = await admitted()
    const translation = translate([module])
    expect(translation.projectRefusals).toEqual([])
    expect(module.functions.map((f) => f.name)).toEqual(expect.arrayContaining(["Rect.constructor", "Rect.area", "Rect.perimeter", "Rect.square", "Rect.scaledArea", "Defaults.constructor", "Positive.constructor", "Positive.doubled"]))
    for (const fn of module.functions) {
      expect(extracted.has(fn.id as string), fn.name).toBe(true)
      expect(translation.declarations.get(fn.id as string)?.status, fn.name).toBe("emitted")
    }
  })

  it("every value and every throw agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { module } = await admitted()
    const translation = translate([module])
    const generic = new Set(
      module.functions
        .filter((f) => {
          const o = translation.declarations.get(f.id as string)
          return o?.status === "emitted" && o.errorType === "generic"
        })
        .map((f) => f.name),
    )
    const exports = (await import(pathToFileURL(join(REPO, ADMITTED)).href)) as Record<string, (...xs: number[]) => number>
    const guards: string[] = []
    let threw = 0
    for (const row of ROWS) {
      const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(num).join(" ")})`
      const shown = `${row.fn}(${row.args.join(", ")})`
      try {
        const value = exports[row.fn]!(...row.args)
        guards.push(`-- ${shown}: Node returns ${value}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${num(value)}) | _ => false)`)
      } catch (error) {
        threw += 1
        const caught = { name: (error as Error).name, message: (error as Error).message }
        const json = JSON.stringify(toJson(codec.encodeUntyped(caught)))
        guards.push(`-- ${shown}: Node throws ${json}\n#guard (match ${call}.run with | some (.error (.thrown v)) => (TsLean.TslValue.toJson v).compress == ${JSON.stringify(json)} | _ => false)`)
      }
    }
    // The throwing constructor is exercised on both outcomes.
    expect(threw).toBe(2)
    const emitted = moduleText(module).join("\n")
    const result = await lean(`${HEADER([module])}\n${emitted}\nopen ${translation.modules.get(module.path)!.lean}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
