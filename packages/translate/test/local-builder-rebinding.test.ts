import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { REBINDING_NAMES, rebindingRow, REBINDINGS, TAKEN_ELEMENTS, takenElementFn } from "../src/builders.ts"
import { collectExternalSignatures } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-31: a receiver-mutating built-in on an OWNED, NON-ESCAPING local builder is emitted as a rebinding of the
 * local (`out := TsLean.Array.concat out [x]`, `groups := TsLean.JsMap.set groups k v`), so the declaration extracts
 * and means what the TypeScript means; every other receiver stays `TSL-E313`. The get-then-push idiom
 * (`const e = m.get(k); … e.push(r)`) writes the array stored in the map, and reaches the map
 * (`groups := JsMap.set groups k (e ++ [r])`). The expected values are what Node computes, by running the fixture. */

const DIR = "packages/translate/test/fixtures/local-builder-rebinding"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

const EXTRACTED = ["groupByHead", "groupByParity", "doubled", "reversed", "trimmed", "upTo", "countWords", "lastIndexByValue", "distinct", "distinctNums", "cleared", "spliced"]
// A builder of a lambda's own frame (`insideLambda`) extracts since T-P2-140: `lambda-builders.test.ts`.
const REFUSED_E313 = ["aliased", "captured", "keptResult", "onParameter", "stored", "pushedInFinally", "liveIteration", "pushedTwice", "pushedAfterSet", "pushedShared", "handedToCallback", "pushedWithoutSet", "fromParameter", "readByClosure", "viewThenPush", "keyReassigned", "pushedInLoop", "entryReadAfter", "savedByGet", "savedByGetLen", "savedByIteration2", "savedByForEach"]

type Outcome = { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }

async function fixture(keepReceiverMutation = false): Promise<{ mod: TsirModule; outcomes: readonly Outcome[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`, keepReceiverMutation ? { keepReceiverMutation } : {})
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

type Fn = (...args: unknown[]) => unknown
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

const s = (x: string): string => `(s ${JSON.stringify(x)})`
const n = (k: number): string => `(n (${Object.is(k, -0) ? 0 : k}))`
const strs = (xs: readonly string[]): string => `[${xs.map(s).join(", ")}]`
const nums = (xs: readonly number[]): string => `[${xs.map(n).join(", ")}]`
const strMap = <V>(m: ReadonlyMap<string, V>, value: (v: V) => string): string => `(⟨[${[...m].map(([k, v]) => `(sk ${JSON.stringify(k)}, ${value(v)})`).join(", ")}]⟩ : JsMap _)`
const numMap = <V>(m: ReadonlyMap<number, V>, value: (v: V) => string): string => `(⟨[${[...m].map(([k, v]) => `(JsKey.num ${n(k)}, ${value(v)})`).join(", ")}]⟩ : JsMap _)`
const ok = (call: string, expected: string): string => `#guard (match (${call}).run with | some (.ok v) => v == ${expected} | _ => false)`

function program(mod: TsirModule, guards: readonly string[]): string {
  return [
    HEADER([mod]),
    moduleText(mod).join("\n"),
    `open ${namespacePrefix(REL)}`,
    "def s (x : String) : JsString := JsString.ofUtf16 x",
    "def n (k : Int) : JsNum := JsNum.int k",
    "def sk (x : String) : JsKey := JsKey.str (s x)",
    ...guards,
  ].join("\n")
}

describe("local builders are rebindings (T-P2-31)", () => {
  it("the owned, non-escaping builders extract; every other receiver stays TSL-E313", async () => {
    const { outcomes } = await fixture()
    const mine = new Map(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.slice(`v:${REL}#`.length), o]))
    expect(EXTRACTED.filter((name) => mine.get(name)?.status !== "extracted")).toEqual([])
    for (const name of REFUSED_E313) expect([name, mine.get(name)?.status, mine.get(name)?.codes]).toEqual([name, "refused", ["TSL-E313"]])
    expect(mine.size).toBe(EXTRACTED.length + REFUSED_E313.length)
  })

  it("each update is a rebinding of a `let mut` local, never a library call whose result is dropped", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    expect(body).toContain("let mut out := (TsLean.List.ofArray [] : (List TsLean.JsNum))")
    expect(body).toContain("out := (TsLean.Array.concat out (TsLean.List.ofArray [mul_")
    expect(body).toContain("out := (TsLean.Array.concat (TsLean.List.ofArray [x]) out)")
    expect(body).toContain("out := (_root_.List.dropLast out)")
    expect(body).toContain("out := (_root_.List.tail out)")
    expect(body).toMatch(/groups := \(TsLean\.JsMap\.set groups \(TsLean\.JsKey\.str head_some_\d+\) \(TsLean\.List\.ofArray \[rest\]\)\)/)
    // The get-then-push idiom: the push reaches the map, as a `set` of the array rebuilt from the one the get read.
    expect(body).toMatch(/groups := \(TsLean\.JsMap\.set groups \(TsLean\.JsKey\.str head_some_\d+\) \(existing_some_\d+ \+\+ \(TsLean\.List\.ofArray \[rest\]\)\)\)/)
    expect(body).toMatch(/← TsLean\.JsMap\.setM groups \(TsLean\.JsKey\.num key\) \(\(TsLean\.List\.ofArray \[x\]\) \+\+ seen_some_\d+\)/)
    expect(body).toMatch(/← TsLean\.JsMap\.deleteM «at» \(TsLean\.JsKey\.num \(TsLean\.JsNum\.int 0\)\)/)
    expect(body).toContain("counts := (TsLean.JsMap.delete counts (TsLean.JsKey.str drop))")
    expect(body).toContain("seen := (TsLean.JsSet.add seen (TsLean.JsKey.str x))")
    expect(body).toMatch(/← TsLean\.JsSet\.addM seen \(TsLean\.JsKey\.num x\)/)
    expect(body).toContain("seen := (TsLean.JsSet.delete seen (TsLean.JsKey.str drop))")
    expect(body).toContain("m := (TsLean.JsMap.empty : (TsLean.JsMap TsLean.JsNum))")
    expect(body).toContain("s := TsLean.JsSet.empty")
    // A `while` loop carries the builder in its state.
    expect(body).toContain("let mut out := loop_")
    // No update is emitted as the external it names, and none is declared for it.
    expect(body).not.toMatch(/ext_es_(Array|Map|Set)_prototype_(push|unshift|pop|shift|set|delete|clear|add)_/)
    // The `get` the idiom reads is a library row too (T-P2-138): the module calls no external.
    expect(collectExternalSignatures([mod])).toEqual([])
    expect(body).toMatch(/let existing := \(TsLean\.JsMap\.get groups \(TsLean\.JsKey\.str head_some_\d+\)\)/)
    expect(body).toMatch(/let getM_\d+ ← TsLean\.JsMap\.getM groups \(TsLean\.JsKey\.num key\)/)
  })

  // The translator's two tables hold one Lean term for each member the front end lets rebind a local. `tsc` checks the literal
  // rows against the catalogue's table; the `Date` rows are computed from the setter forms, so they are compared here.
  it("the translator has a rebinding term for each member with the `rebinds` fact, and no other", () => {
    const named = (table: object): string[] => Object.entries(table).flatMap(([owner, members]) => Object.keys(members as object).map((member) => `${owner}.${member}`)).sort()
    const rows = catalogueRows().filter((row) => row.facts.rebinds !== null)
    expect(named(REBINDINGS)).toEqual(rows.map((row) => `${row.ref.owner}.${row.ref.member}`).sort())
    expect(named(TAKEN_ELEMENTS)).toEqual(rows.filter((row) => row.facts.rebinds === "take").map((row) => `${row.ref.owner}.${row.ref.member}`).sort())
  })

  it("a name every object inherits is no row, as an owner or as a member", () => {
    expect(rebindingRow("Array", "push")).toBe(REBINDINGS.Array.push)
    expect(takenElementFn("Array", "pop")).toBe("_root_.List.getLast?")
    expect([rebindingRow("Array", "toString"), rebindingRow("constructor", "name"), takenElementFn("Array", "toString"), takenElementFn("Array", "push")]).toEqual([undefined, undefined, undefined, undefined])
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const guards: string[] = []
    const tails: readonly (readonly string[])[][] = [
      [["a", "x"], ["b", "y"], ["a", "z"]],
      [],
      [[]],
      [["a"], [], ["a", "q"]],
      [["a", "x", "y"], ["b"], ["a"], ["c", "d"]],
    ]
    const tailsTerm = (ts: readonly (readonly string[])[]): string => `[${ts.map(strs).join(", ")}]`
    for (const ts of tails) {
      const grouped = js.groupByHead!(ts) as ReadonlyMap<string, readonly (readonly string[])[]>
      guards.push(ok(`groupByHead (ε := Empty) ${tailsTerm(ts)}`, strMap(grouped, (v) => tailsTerm(v))))
    }
    // The task's witness, pinned to Node's value.
    expect([...(js.groupByHead!([["a", "x"], ["b", "y"], ["a", "z"]]) as Map<string, string[][]>)]).toEqual([["a", [["x"], ["z"]]], ["b", [["y"]]]])
    for (const xs of [[], [1, 2, 3, 4, 5], [-1, -2, 0, 7]]) {
      guards.push(ok(`groupByParity (ε := Empty) ${nums(xs)}`, numMap(js.groupByParity!(xs) as Map<number, number[]>, nums)))
      guards.push(ok(`doubled (ε := Empty) ${nums(xs)}`, nums(js.doubled!(xs) as number[])))
      guards.push(ok(`trimmed (ε := Empty) ${nums(xs)}`, nums(js.trimmed!(xs) as number[])))
      guards.push(ok(`lastIndexByValue (ε := Empty) ${nums(xs)}`, numMap(js.lastIndexByValue!(xs) as Map<number, number>, n)))
      guards.push(ok(`distinctNums (ε := Empty) ${nums(xs)}`, n(js.distinctNums!(xs) as number)))
    }
    guards.push(ok(`lastIndexByValue (ε := Empty) ${nums([3, 0, 3, 5])}`, numMap(js.lastIndexByValue!([3, 0, 3, 5]) as Map<number, number>, n)))
    for (const k of [0, 1, 4]) guards.push(ok(`upTo (ε := Empty) ${n(k)}`, nums(js.upTo!(k) as number[])))
    for (const ws of [[], ["a", "b", "a", "c"], ["x", "x"]]) {
      guards.push(ok(`reversed (ε := Empty) ${strs(ws)}`, strs(js.reversed!(ws) as string[])))
      guards.push(ok(`cleared (ε := Empty) ${strs(ws)}`, n(js.cleared!(ws) as number)))
      for (const drop of ["a", "zz"]) {
        guards.push(ok(`countWords (ε := Empty) ${strs(ws)} ${s(drop)}`, n(js.countWords!(ws, drop) as number)))
        guards.push(ok(`distinct (ε := Empty) ${strs(ws)} ${s(drop)}`, strs(js.distinct!(ws, drop) as string[])))
      }
    }
    // Node's values for the shapes the guards pin: insertion order kept on overwrite, unshift reverses, pop/shift trim.
    expect([...(js.groupByParity!([1, 2, 3, 4, 5]) as Map<number, number[]>)]).toEqual([[1, [5, 3, 1]], [0, [4, 2]]])
    expect(js.trimmed!([1, 2, 3])).toEqual([2, 1, -1])
    expect([...(js.lastIndexByValue!([3, 0, 3, 5]) as Map<number, number>)]).toEqual([[3, 2], [5, 3]])
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBeGreaterThan(40)
  })

  it("control: a guard that contradicts Node fails (a dropped push would leave the first group with one tail)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const dropped = ok(`groupByHead (ε := Empty) [[(s "a"), (s "x")], [(s "b"), (s "y")], [(s "a"), (s "z")]]`, `(⟨[(sk "a", [[(s "x")]]), (sk "b", [[(s "y")]])]⟩ : JsMap _)`)
    const result = await lean(program(mod, [dropped]))
    expectRejected(result, FALSE_GUARD)
  })

  it("every Lean name a rebinding row emits exists", { timeout: 600000 }, async () => {
    const result = await lean(["import TsLean", ...REBINDING_NAMES.map((name) => `#check @${name}`)].join("\n"), { name: "RebindingNames" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("a receiver-mutating call on a local the front end did not admit is refused by the translator, never dropped", async () => {
    // The lowering's TSL-E313 off (test-only): `keptResult` keeps its `out.push(1)` whose result is used, and reaches the
    // translator, which has no rebinding for it.
    const { mod, outcomes } = await fixture(true)
    expect(outcomes.find((o) => o.decl === `v:${REL}#keptResult`)?.status).toBe("extracted")
    const outcome = translate([mod]).declarations.get(`v:${REL}#keptResult`)
    expect(outcome?.status).toBe("refused")
    expect(outcome?.status === "refused" ? [outcome.code, outcome.detail] : []).toEqual(["TSL-E500", expect.stringContaining("`Array#push` updates the local `out` in place")])
  })
})
