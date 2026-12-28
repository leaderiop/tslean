import { describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { UNEXPLAINED, closeOverRefusedDependencies, refuseAfterLowering, type DeclarationOutcome } from "../src/lower/module.ts"
import { callsMade } from "./support/calls-made.ts"

/** T-P0-29, T-P6-102, T-P6-410: what uses a refused declaration is refused, and what uses that, each once and with the cause it met first. */
const span = (line: number) => ({ file: "a.ts", start: line * 10, end: line * 10 + 5, line, column: 1 })
const NUM = { k: "num" }
const calls = (...callees: readonly string[]) => callees.map((callee) => ({ k: "expr", expr: { k: "call", callee, args: [], type: NUM } }))
const ref = (name: string) => ({ k: "ref", decl: `t:a.ts#${name}` })

/** Functions by name, with what each calls; `types`: records with the types of their fields; `uses`: the type a function takes. */
function run(functions: Readonly<Record<string, readonly string[]>>, refused: readonly string[], types: Readonly<Record<string, readonly string[]>> = {}, uses: Readonly<Record<string, string>> = {}, rows: readonly string[] = []) {
  let line = 0
  const program = {
    diagnostics: [],
    modules: [{
      path: "a.ts", externals: [{ id: "x:kept" }, { id: "x:gone" }], assumptions: [], constants: [],
      types: Object.entries(types).map(([name, fields]) => ({ k: "record", id: `t:a.ts#${name}`, name, exact: true, span: span(++line), fields: fields.map((f) => ({ name: f, type: ref(f), optional: false })) })),
      functions: Object.entries(functions).map(([name, callees]) => ({
        id: `v:a.ts#${name}`, name, span: span(++line), params: name in uses ? [{ id: "l:p", name: "p", type: ref(uses[name]!) }] : [], result: NUM,
        body: [...calls(...callees.map((c) => `v:a.ts#${c}`)), { k: "expr", expr: { k: "extCall", ext: name === "free" ? "x:kept" : "x:gone", args: [], type: NUM } }],
      })),
    }],
  } as unknown as TsirProgram
  const outcomes = [
    ...Object.keys(functions).map((name) => ({ decl: `v:a.ts#${name}`, status: "extracted", codes: [] })),
    ...rows.map((name) => ({ decl: `t:a.ts#${name}`, status: name in types ? "extracted" : "refused", codes: name in types ? [] : ["TSL-E241"] })),
  ] as unknown as DeclarationOutcome[]
  refuseAfterLowering(program, outcomes, refused.map((name) => ({ decl: `v:a.ts#${name}`, code: "TSL-E214", message: "no" }) as never))
  const [module] = program.modules
  return {
    said: program.diagnostics.map((d) => `${d.code} ${d.message.replace(/^[^:]*: /, "").replaceAll("a.ts#", "")}`),
    left: [...module!.types, ...module!.functions].map((d) => d.name),
    externals: module!.externals.map((e) => e.id),
    refused: outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl.replace("a.ts#", "")} ${o.codes.join()}`),
  }
}

describe("the closure over refused declarations", () => {
  it("goes over a chain and a ring, round by round, and says each once", () => {
    expect(run({ free: [], self: ["self"], z: ["y"], y: ["x", "bad"], x: ["y"], bad: [], two: ["free", "z", "x"] }, ["bad"])).toEqual({
      said: ["TSL-E214 no", "TSL-E217 y uses v:bad, and it is refused (TSL-E214)", "TSL-E217 x uses v:y, and it is refused (TSL-E217)", "TSL-E217 z uses v:y, and it is refused (TSL-E217)", "TSL-E217 two uses v:z, and it is refused (TSL-E217)"],
      left: ["free", "self"],
      externals: ["x:kept", "x:gone"],
      refused: ["v:z TSL-E217", "v:y TSL-E217", "v:x TSL-E217", "v:bad TSL-E214", "v:two TSL-E217"],
    })
  })

  it("goes over types that no module declares: one without a row goes without a diagnostic", () => {
    expect(run({ free: [], bad: [], takes: [], far: [], calls: ["takes"] }, ["bad"], { Fine: [], Holder: ["Lost"], Outer: ["Holder"] }, { takes: "Holder", far: "Outer", free: "Fine" }, ["Lost", "Outer"])).toEqual({
      said: [
        "TSL-E214 no",
        "TSL-E217 Outer uses t:Holder, and it names t:Lost, which is refused (TSL-E241)", "TSL-E217 takes uses t:Holder, and it names t:Lost, which is refused (TSL-E241)",
        "TSL-E217 calls uses v:takes, and it is refused (TSL-E217)", "TSL-E217 far uses t:Outer, and it names t:Lost, which is refused (TSL-E241)",
      ],
      left: ["Fine", "free"],
      externals: ["x:kept"],
      refused: ["v:bad TSL-E214", "v:takes TSL-E217", "v:far TSL-E217", "v:calls TSL-E217", "t:Lost TSL-E241", "t:Outer TSL-E217"],
    })
  })

  it("costs a step for each use, however long the chain", async () => {
    const chain = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`f${i}`, i === n - 1 ? [] : [`f${i + 1}`]]))
    const steps = async (n: number): Promise<number> => {
      const functions = chain(n)
      return callsMade(() => expect(run(functions, [`f${n - 1}`]).left).toEqual([]))
    }
    expect((await steps(2000)) / (await steps(500))).toBeLessThan(5)
  })

  // The cause of each is the type at the far end of the chain: a loop makes no call that `callsMade` sees, so the
  // reads of a map are counted.
  it("finds the cause of each type of a long chain without going through the chain again", () => {
    const visits = (n: number): number => {
      const types = Object.fromEntries(Array.from({ length: n }, (_, i) => [`T${i}`, [i === n - 1 ? "Lost" : `T${i + 1}`]]))
      const names = Object.keys(types)
      const uses = Object.fromEntries(names.map((name) => [`f${name}`, name]))
      const functions = { bad: [], ...Object.fromEntries(Object.keys(uses).map((name) => [name, []])) }
      let reads = 0
      const { has } = Map.prototype
      // No spy: it would keep every call.
      Map.prototype.has = function (key: unknown): boolean {
        reads++
        return has.call(this, key)
      }
      let result: ReturnType<typeof run>
      try {
        result = run(functions, ["bad"], types, uses, ["Lost", ...names])
      } finally {
        Map.prototype.has = has
      }
      expect(result.left).toEqual([])
      expect(result.said.filter((text) => text.endsWith("it names t:Lost, which is refused (TSL-E241)"))).toHaveLength(2 * n - 1)
      return reads
    }
    expect(visits(1600) / visits(400)).toBeLessThan(5)
  })

  it("ends at a type and an alias that are each gone for the other", () => {
    const record = (name: string, of: string) => ({ k: "record", id: `t:a.ts#${name}`, name, exact: true, span: span(1), fields: [{ name: "f", type: ref(of), optional: false }] })
    const modules = [{ path: "a.ts", externals: [], assumptions: [], constants: [], functions: [], types: [record("T", "Alias"), record("User", "T"), record("Last", "User")] }]
    const outcomes = ["T", "User", "Last", "Alias"].map((name) => ({ decl: `t:a.ts#${name}`, status: "extracted", codes: [], span: span(2) }))
    const said: { readonly message: string }[] = []
    const left = closeOverRefusedDependencies(modules as never, outcomes as never, said as never, "project", new Map(), new Map([["t:a.ts#Alias", { name: "Alias", stands: ref("T") as never }]]))
    expect(left[0]!.types).toEqual([])
    expect(outcomes.map(({ status }) => status)).toEqual(["refused", "refused", "refused", "refused"])
    expect(said.map(({ message }) => message.replace(/^[^:]*: /, "").replaceAll("a.ts#", ""))).toEqual([
      `T uses t:Alias, and it ${UNEXPLAINED}`,
      `Alias uses t:T, and it names t:Alias, which ${UNEXPLAINED}`,
      "User uses t:T, and it names t:Alias, which is refused (TSL-E217)",
      "Last uses t:User, and it names t:T, which is refused (TSL-E217)",
    ])
  })
})
