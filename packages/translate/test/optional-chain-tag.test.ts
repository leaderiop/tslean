import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-81: the tag of an optional discriminated union read through `?.` (`u?._tag`, `s?.success` on `U | undefined`)
 * is the option of the union's tag (`Option.map tsTag`), never a projection on the `Option`, so `===`/`!==` with a tag
 * literal elaborates and is JavaScript's (`undefined === "Ok"` is false). String and boolean tags, the literal on either
 * side, the tag read as a value (absent with `u`), and the variant read in the branch the test narrows, and a receiver that is a call (its bindings kept). Each row runs the fixture function in Node (this process
 * imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/optional-chain-tag"
const REL = `${DIR}/input.ts`
const TSCONFIG = `${DIR}/tsconfig.json`

const R_FNS = ["pb", "ne", "narrowed", "narrowedIf", "absent"] as const
const S_FNS = ["bt", "bf", "bl"] as const

const RS: readonly (Record<string, unknown> | undefined)[] = [undefined, { _tag: "Ok", data: 5 }, { _tag: "Ok", data: -3 }, { _tag: "Err", error: "bad" }, { _tag: "Err", error: "" }]
const SS: readonly (Record<string, unknown> | undefined)[] = [undefined, { success: true, data: 9 }, { success: false, error: "oops" }]

const ROWS: { readonly fn: string; readonly arg: Record<string, unknown> | undefined; readonly union: "R" | "S" }[] = [
  ...RS.flatMap((arg) => R_FNS.map((fn) => ({ fn, arg, union: "R" as const }))),
  ...SS.flatMap((arg) => S_FNS.map((fn) => ({ fn, arg, union: "S" as const }))),
]

/** `viaCall(n)`: the receiver is a call (`mk(n)`), bound before the tag read; `n` picks `undefined`, `true`, `false`. */
const CALL_ARGS = [0, 1, 2] as const

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
/** Code units, so the value is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

function term(union: "R" | "S", v: Record<string, unknown> | undefined): string {
  if (v === undefined) return `(none : Option Union_${union})`
  if (union === "R") {
    return v["_tag"] === "Ok" ? `(some (Union_R.Ok { data := ${num(v["data"] as number)} }))` : `(some (Union_R.Err { error := ${str(v["error"] as string)} }))`
  }
  return v["success"] === true ? `(some (Union_S.true { data := ${num(v["data"] as number)} }))` : `(some (Union_S.false { error := ${str(v["error"] as string)} }))`
}

function guardFor(row: (typeof ROWS)[number], node: number): string {
  const call = `(${row.fn} (ε := Empty) ${term(row.union, row.arg)})`
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${node}\n#guard (match ${call}.run with | some (.ok v) => v == ${num(node)} | _ => false)`
}

async function extracted(): Promise<TsirModule> {
  const { program } = await recorded(TSCONFIG)
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (arg: unknown) => number

describe("the tag of an optional union read through `?.` is the option of the union's tag and agrees with Node in the real Lean compiler (T-P2-81)", () => {
  it("the optional-chain tag read is `Option.map` of the union's `tsTag`, never a projection on the option", async () => {
    const emitted = moduleText(await extracted()).join("\n")
    const body = (fn: string): string => emitted.slice(emitted.indexOf(`def ${fn} `), emitted.indexOf("\ndef ", emitted.indexOf(`def ${fn} `) + 1))
    const rTag = String.raw`\(_root_\.Option\.map [\w.]*Union_R\.tsTag u\)`
    const sTag = String.raw`\(_root_\.Option\.map [\w.]*Union_S\.tsTag s\)`
    // The string tag test (`typeTest tagEq` on the option): the option of the tag against the lifted literal.
    expect(body("pb")).toMatch(new RegExp(`${rTag} == \\(some \\(TsLean\\.JsString\\.ofUtf16 "Ok"\\)\\)`))
    expect(body("ne")).toMatch(new RegExp(`\\(!\\(${rTag} == \\(some \\(TsLean\\.JsString\\.ofUtf16 "Err"\\)\\)\\)\\)`))
    // The boolean tag (`eq` on the field read): the plain side is lifted, whichever side it is on.
    expect(body("bt")).toMatch(new RegExp(`${sTag} == \\(some true\\)`))
    expect(body("bf")).toMatch(new RegExp(`${sTag} != \\(some false\\)`))
    expect(body("bl")).toMatch(new RegExp(`\\(some true\\) == ${sTag}`))
    // The tag as a value is the option itself.
    expect(body("absent")).toMatch(new RegExp(`\\(${rTag}\\)\\.isNone`))
    // No field projected on the option value itself.
    expect(emitted).not.toMatch(/\bu\._tag\b|\bo\._tag\b|\bo\.success\b/)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(row.arg)))
    for (const n of CALL_ARGS) {
      const node = (exports["viaCall"] as Fn)(n)
      guards.push(`-- viaCall(${n}) — Node: ${node}\n#guard (match (viaCall (ε := Empty) ${num(n)}).run with | some (.ok v) => v == ${num(node)} | _ => false)`)
    }
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "OptionalChainTagProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting the present-variant result on `undefined` is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `pb(undefined)` is 0 in Node (`undefined === "Ok"` is false); claiming 1 must fail.
    const wrong = `#guard (match (pb (ε := Empty) ${term("R", undefined)}).run with | some (.ok v) => v == ${num(1)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "OptionalChainTagControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
