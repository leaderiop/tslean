import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-BLT-25 (C03.25, C03.24). `new Map<K, V>()` and `new Map(new Map<K, V>())` read as a receiver emitted a bare
 * `TsLean.JsMap.empty`, whose value type Lean cannot synthesize: the empty constructor now carries the Lean type of the
 * call's result (`(TsLean.JsMap.empty : (TsLean.JsMap V))`). The Set analogues (`JsSet` has no parameter) elaborate as
 * they are and are pinned with them. Enum and literal-union Map keys are a deliberate limit, refused by kind. The
 * expected values are what Node computes, by running the fixture itself. */

const DIR = "packages/translate/test/fixtures/collection-constructors-annotated"
const REL = `${DIR}/input.ts`
const BAD = `${DIR}/refusals.ts`

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly { decl: string; status: string }[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

type Fn = (...args: unknown[]) => unknown
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

describe("the empty Map/Set constructors elaborate in Lean (T-BLT-25, C03.25)", () => {
  it("every function of the fixture is extracted", async () => {
    const { outcomes } = await fixture()
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).length).toBe(5)
  })

  it("the empty Map carries the Lean type of the call's result, alone and under the copy constructor", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    expect(body).toContain("return (TsLean.JsMap.empty : (TsLean.JsMap TsLean.JsNum)).size")
    expect(body).toContain("return (TsLean.JsMap.copy (TsLean.JsMap.empty : (TsLean.JsMap Bool))).size")
    expect(body).not.toMatch(/TsLean\.JsMap\.empty(?! :)/)
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const leanNum = (v: number): string => `(TsLean.JsNum.int ${v})`
    const ok = (call: string, expected: string): string => `#guard (match (${call}).run with | some (.ok v) => v == ${expected} | _ => false)`
    const strs = (xs: readonly string[]): string => `[${xs.map((x) => `TsLean.JsString.ofUtf16 "${x}"`).join(", ")}]`
    const guards = [
      ok("emptySize (ε := Empty)", leanNum(js.emptySize!() as number)),
      ok("copyEmptySize (ε := Empty)", leanNum(js.copyEmptySize!() as number)),
      ok("setEmptySize (ε := Empty)", leanNum(js.setEmptySize!() as number)),
      ok("setCopyEmptySize (ε := Empty)", leanNum(js.setCopyEmptySize!() as number)),
      ...([[], ["up"], ["up", "down", "up"]] as string[][]).map((xs) => ok(`literalSetSize (ε := Empty) ${strs(xs)}`, leanNum(js.literalSetSize!(xs) as number))),
    ]
    expect([js.emptySize!(), js.copyEmptySize!(), js.setEmptySize!(), js.setCopyEmptySize!(), js.literalSetSize!(["up", "down", "up"])]).toEqual([0, 0, 0, 0, 2])
    const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
    const text = [header, moduleText(mod).join("\n"), `open ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node fails (the empty map has no entry)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
    const wrong = `#guard (emptySize (ε := Empty)).run = some (.ok (TsLean.JsNum.int 1))`
    const result = await lean(`${header}\n${moduleText(mod).join("\n")}\nopen ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}\n${wrong}`)
    expect(result.status).not.toBe(0)
  })
})

describe("enum and literal-union Map keys are a deliberate limit, refused by kind (T-BLT-25, C03.24; EL-COMP-016)", async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.refusals.json`, { repoRoot: REPO })
  const refusal = (name: string) => {
    const span = outcomes.find((o) => o.decl === `v:${BAD}#${name}`)?.span
    const found = program.diagnostics.filter((d) => d.span.file === BAD && span !== undefined && d.span.start >= span.start && d.span.end <= span.end)
    return { status: outcomes.find((o) => o.decl === `v:${BAD}#${name}`)?.status, codes: found.map((d) => d.code), messages: found.map((d) => d.message) }
  }

  for (const name of ["enumEntries", "literalEntries"]) {
    it(`\`new Map(entries)\` keyed by ${name === "enumEntries" ? "a string enum" : "a literal union"} is refused TSL-E205: its result maps to no TSIR type`, () => {
      const r = refusal(name)
      expect(r.status).toBe("refused")
      expect(r.codes).toEqual(["TSL-E205"])
      expect(r.messages[0]).toContain("new Map: a mismatched element type: the constructed Map's key or value type is not one the model represents")
    })
  }

  it("a Map type keyed by an enum is refused TSL-E113 where it is mapped (the TSIR map keys by a primitive)", () => {
    const r = refusal("enumEmpty")
    expect(r.status).toBe("refused")
    expect(r.codes).toEqual(["TSL-E113"])
    expect(r.messages[0]).toContain("map key type Color")
  })
})
