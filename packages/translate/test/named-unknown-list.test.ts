import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-202: a `const` bound to an `unknown` element a nil test left at `{}`, narrowed by `Array.isArray`, is read at the list of
 * `unknown` values, as the element in place and a local declared `unknown` are. Every constant of the fixture is judged against real
 * Lean and Node. */

const DIR = "packages/translate/test/fixtures/named-unknown-list"
const REL = `${DIR}/input.ts`

/** The functions of `refused.ts` the front end refuses: a list of typed elements, and a stored `unknown` value (T-P6-215). */
const FRONT_REFUSED = ["mutable", "strings", "symbols"]

async function fixture(rel = REL): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused").map((o) => [...String(o.decl).split("/").slice(-1), ...o.codes]).sort()).toEqual(FRONT_REFUSED.map((name) => [`refused.ts#${name}`, "TSL-E101"]))
  return program.modules.find((m) => m.path === rel) as TsirModule
}

const term = (v: unknown): string => (typeof v === "number" ? `TsLean.JsNum.int (${v})` : `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`)

describe("a name of an `unknown` element that is a list (T-P6-202)", () => {
  it("has an emission everywhere: the name holds the carrier, and its read is the carrier's list", async () => {
    const mod = await fixture()
    const { declarations } = translate([mod])
    const names = new Map([...mod.functions, ...mod.constants].map(({ id, name }) => [id as string, name]))
    expect([...declarations].flatMap(([id, o]) => (o.status === "refused" ? [[names.get(id), o.code, o.detail]] : []))).toEqual([])
    expect(moduleText(mod).join("\n")).toMatch(/def named [^]*?let x := [^\n]*TsLean\.Unknown\.undef\)\n[^]*?\| \.arr x_kind_\d+ =>/)
  })

  it("every constant holds Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const node = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    expect([node["NAMED"], node["NAMED_EMPTY"], node["NAMED_STR"], node["MEMBER"], node["FIRST"], node["WHOLE"]]).toEqual([2, 0, -1, 2, "a", "object"])
    const guards = mod.constants.map(({ name }) => `#guard decide (${name} = ${term(node[name])})`)
    expect(guards.length).toBe(42)
    const outcome = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name: "NamedUnknownList" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("every other name is read at the type it was, and refused", async () => {
    const mod = await fixture(`${DIR}/refused.ts`)
    const { declarations } = translate([mod])
    const exported = mod.functions.filter(({ name }) => !name.startsWith("is") && name !== "make")
    expect(exported.map(({ name }) => name).sort()).toEqual(["elementOfOther", "parameter", "result"])
    for (const fn of exported) {
      expect(declarations.get(fn.id as string), fn.name).toMatchObject({
        status: "refused",
        code: "TSL-E500",
        detail: expect.stringMatching(/the type test `isArray` on a `lib` value is not decided by its static type/),
      })
      // The receiver of each `.length` is no list.
      const receivers: string[] = []
      JSON.stringify(fn, (_, node: { k?: string; name?: string; obj?: { type: { k: string; elem?: { k: string } } } } | null) => {
        if (node?.k === "field" && node.name === "length") receivers.push(`${node.obj!.type.k} ${node.obj!.type.elem?.k ?? ""}`.trim())
        return node
      })
      expect(receivers, fn.name).toEqual([expect.stringMatching(/^(ref|lib)$/)])
    }
  })
})
