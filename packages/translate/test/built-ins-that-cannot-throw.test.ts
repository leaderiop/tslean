import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-322: an update of an owned local beside a `throw`, and inside a `try` with a `catch` or only a `finally`. Every row
 * runs the fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through
 * the real compiler. What stays refused, and the built-ins without a model, are in
 * packages/front/test/built-ins-that-cannot-throw.test.ts. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/built-ins-that-cannot-throw"
const REL = `${DIR}/input.ts`
const FRONT_DIR = "packages/front/test/fixtures/built-ins-that-cannot-throw"

type Row = readonly [fn: string, ...args: readonly unknown[]]
const LISTS: readonly (readonly number[])[] = [[], [1], [1, 2, 3], [1, 2, 3, 4], [-1], [1, -1, 2], [3, 1], [0, 5, -2]]
const TEXTS: readonly (readonly string[])[] = [[], ["a"], ["b", "a"], ["a", "a", "b"], ["b", "", "a"], [""]]
const over = (fns: readonly string[], values: readonly unknown[]): Row[] => fns.flatMap((fn) => values.map((v) => [fn, v] as const))

const ROWS: readonly Row[] = [
  ...over(["collect", "collectFront", "lastOf", "firstOf", "collectOrText", "collectChecked", "sizeOfCollected", "untilNegative", "pushesInTry", "onlyFinally", "finallyInTry", "catchesCallee"], LISTS),
  ...LISTS.flatMap((xs) => [-1, 0, 1, 9].map((at) => ["spliced", xs, at] as const)),
  ...over(["distinct", "counted", "sorted", "setsInTry"], TEXTS),
  ...TEXTS.flatMap((xs) => [true, false].map((fail) => ["cleared", xs, fail] as const)),
  ...over(["dayAfter"], [0, 951782400000, 1704067199999, -1]),
  ...over(["inCallback"], [[], [[1], [], [2, 3]], [[1], [2, -1]]]),
]
/** Functions that only serve another. */
const HELPERS = ["checked"]

function term(v: unknown, type: TsirType): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUnits #[${(v as string).split("").map((c) => c.charCodeAt(0)).join(", ")}])`
    case "array":
      return `[${(v as readonly unknown[]).map((x) => term(x, type.elem)).join(", ")}]`
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

function nodeRun(exports: Record<string, unknown>, [fn, ...args]: Row): { readonly value: unknown } | "throws" {
  try {
    return { value: (exports[fn] as (...args: readonly unknown[]) => unknown)(...args) }
  } catch {
    return "throws"
  }
}

const errorsOf = (output: string): string => output.split("\n").filter((l) => l.includes("error")).join("\n")

describe("an update of an owned local beside a throw and inside a try (T-P6-322)", () => {
  it("every function extracts, has a row, and gives Node's value or throws where Node does in the real Lean compiler", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
    const mod = program.modules.find((m) => m.path === REL) as TsirModule
    expect(new Set([...ROWS.map(([fn]) => fn), ...HELPERS])).toEqual(new Set(mod.functions.map((f) => f.name)))
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const text = moduleText(mod).join("\n")
    expect(text).not.toMatch(/-- TSL-E/)
    const seen = new Set<string>()
    const guards = ROWS.map((row) => {
      const [name, ...args] = row
      const node = nodeRun(exports, row)
      seen.add(node === "throws" ? node : "value")
      const fn = mod.functions.find((f) => f.name === name)!
      const err = new RegExp(`^def ${name} \\{ε : Type\\}`, "m").test(text) ? "(ε := Empty) " : ""
      const expected = node === "throws" ? "| some (.error (.thrown _)) => true" : `| some (.ok v) => v == ${term(node.value, fn.result)}`
      return `-- ${name}(${args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${node === "throws" ? node : JSON.stringify(node.value)}\n#guard (match (${name} ${err}${fn.params.map((p, i) => term(args[i], p.type)).join(" ")}).run with ${expected} | _ => false)`
    })
    expect(seen).toEqual(new Set(["value", "throws"]))
    const outcome = await lean([HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n"), { name: "BuiltInsThatCannotThrowProbe" })
    expect(errorsOf(outcome.output)).toBe("")
    expect(outcome.status).toBe(0)
  })

  it("the calls of built-ins without a model elaborate, beside a throw, in a try and through a finally", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${FRONT_DIR}/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === `${FRONT_DIR}/input.ts`) as TsirModule
    expect(mod.functions.map((f) => f.name)).toEqual(expect.arrayContaining(["fixedBesideThrow", "fixedInTry", "fixedInFinally", "fixedTooLong", "reducedInTry", "twoOwnErrorsInTry", "callbackInTry", "localeInFinally"]))
    const text = moduleText(mod).join("\n")
    expect(text).not.toMatch(/-- TSL-E/)
    // The externals this module calls, in the place of those of the corpus.
    const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:"))
    const externals = collectExternalSignatures([mod]).map((sig) => sig.decl)
    const outcome = await lean([...header, "namespace TsLeanCorpus.External", ...externals, "end TsLeanCorpus.External", text].join("\n"), { name: "BuiltInsWithoutModelProbe" })
    expect(errorsOf(outcome.output)).toBe("")
    expect(outcome.status).toBe(0)
  })
})
