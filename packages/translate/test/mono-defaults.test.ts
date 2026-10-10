import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractProgram } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-CHK-14: a type parameter's default binds a parameter nothing else binds. Each accepted row of the front fixture is run in Node
 * (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. A wrong binding (the
 * default read as another type, a dependent default left unsubstituted) is a Lean type mismatch at the wrapper that fixes the
 * call's type, so the rows prove the instance, not just its name. The control swaps each default for another type and must be
 * rejected by the same probe. */

const DIR = "packages/translate/test/fixtures/mono-defaults"
const REL = `${DIR}/input.ts`
const CONTROL = `${DIR}/control/input.ts`

/** How a Node result is read back in Lean (the shape of the wrapper's declared result). */
type Shape = "num" | "str" | "list" | { readonly opt: Shape } | { readonly pair: readonly [Shape, Shape] }

interface Row {
  readonly fn: string
  readonly args?: readonly unknown[]
  readonly shape: Shape
}

const ROWS: readonly Row[] = [
  { fn: "useF", shape: "list" },
  { fn: "useFNumber", shape: "list" },
  { fn: "useG", shape: { opt: "num" } },
  { fn: "useH", shape: "list" },
  { fn: "useK", shape: "list" },
  { fn: "useK2", shape: "list" },
  { fn: "useM", args: [5], shape: { pair: ["num", "list"] } },
  { fn: "useMArr", args: [5], shape: { pair: ["num", "list"] } },
  { fn: "usePre", shape: { pair: ["num", "list"] } },
  { fn: "useDInferred", shape: "str" },
  { fn: "useP", shape: "list" },
  { fn: "useQ", shape: "list" },
]

const num = (n: number): string => `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`
const str = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`

/** The Lean proposition that `lean` (a term of the wrapper's result type) equals the Node value `node`. */
function holds(lean: string, node: unknown, shape: Shape): string {
  if (shape === "num") return `decide (${lean} = ${num(node as number)})`
  if (shape === "str") return `decide (${lean} = ${str(node as string)})`
  if (shape === "list") return `(${lean}).length = ${(node as unknown[]).length}`
  if ("opt" in shape) {
    return node === undefined ? `(${lean}).isNone` : `((${lean}).isSome && ${holds(`(${lean}).get!`, node, shape.opt)})`
  }
  const [a, b] = node as [unknown, unknown]
  return `(${holds(`(${lean}).1`, a, shape.pair[0])} && ${holds(`(${lean}).2`, b, shape.pair[1])})`
}

function guardFor(row: Row, node: unknown): string {
  const call = `(${row.fn} (ε := Empty)${(row.args ?? []).map((a) => ` ${num(a as number)}`).join("")})`
  const head = `-- ${row.fn}(${(row.args ?? []).join(", ")}) — Node: ${JSON.stringify(node) ?? "undefined"}`
  return `${head}\n#guard (match ${call}.run with | some (.ok v) => ${holds("v", node, row.shape)} | _ => false)`
}

async function fixture(tsconfig: string, rel: string): Promise<TsirModule> {
  const { program, outcomes } = await extractProgram(tsconfig, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === rel) as TsirModule
}

describe("type parameter defaults, in the real Lean compiler against fresh Node runs (T-CHK-14)", () => {
  it("every row agrees with Node, and every instance the defaults produce is emitted", { timeout: 600000 }, async () => {
    const mod = await fixture(`${DIR}/tsconfig.json`, REL)
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...a: unknown[]) => unknown>
    const guards = ROWS.map((row) => guardFor(row, exports[row.fn]!(...(row.args ?? []))))
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // the defaulted instances exist as their own declarations (the dependent one keyed by T's binding)
    for (const name of ["f__str", "g__num", "m__num_num", "mArr__num_arr(num)", "pre__num_str", "q__num"]) expect(emitted).toContain(name)
  })

  it("control: each default swapped for another type is a Lean type error at the wrapper, so the probe sees a wrong binding", { timeout: 600000 }, async () => {
    const mod = await fixture(`${DIR}/control/tsconfig.json`, CONTROL)
    const rows: readonly Row[] = [
      { fn: "useF", shape: "list" },
      { fn: "useM", args: [5], shape: { pair: ["num", "list"] } },
    ]
    const emitted = moduleText(mod).join("\n")
    for (const row of rows) {
      const guard = guardFor(row, row.fn === "useF" ? [] : [5, []])
      const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(CONTROL)}\n${guard}\n`)
      expect(result.status, `${row.fn}: Lean must reject the wrong binding`).not.toBe(0)
      expect(result.output, `${row.fn}: rejected as a type mismatch at the wrapper, not for another reason`).toMatch(/mismatch/i)
    }
  })

  it("control: a guard that contradicts Node is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture(`${DIR}/tsconfig.json`, REL)
    const wrong = guardFor({ fn: "useG", shape: { opt: "num" } }, 8)
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`)
    expect(result.status).not.toBe(0)
  })
})
