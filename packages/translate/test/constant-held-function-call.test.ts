import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import type { DeclarationOutcome } from "../src/translation.ts"
import { C, FN, NUM, REL, SPAN, STR, TYPES, assign, at, call, cn, e, field, fn, lambda, let_, lit, local, num, object, rec, record, ret, sub, thr } from "./support/backward-module.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"
import { moduleOf } from "./support/translate-one.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-259: a function that a module constant holds is a value, as one that a local holds is: a call with no argument applies it to
 * `()`. Whether the call can throw, and at which error type, is read from the constant too: in a function that writes its parameter
 * back it is lifted with the post-state, in an Effect computation to the defect channel. Node and the real Lean compiler agree on
 * every export of the fixtures. */

const DIR = "packages/translate/test/fixtures/constant-held-function-call"

const fixture = async (name: string): Promise<{ readonly mod: TsirModule; readonly elsewhere: TsirModule }> => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  const named = (file: string): TsirModule => program.modules.find((m) => m.path === `${DIR}/${file}`) as TsirModule
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/${name}#`) && o.status !== "extracted")).toEqual([])
  return { mod: named(name), elsewhere: named("elsewhere.ts") }
}

const exportsOf = async (name: string): Promise<Readonly<Record<string, unknown>>> => (await import(pathToFileURL(join(REPO, DIR, name)).href)) as Record<string, unknown>

const int = (v: unknown): string => `(TsLean.JsNum.int (${v as number}))`

/** The modules as one program, in one file, and the guards in the last one's namespace: Lean accepts them all. */
const probe = async (modules: readonly TsirModule[], guards: readonly string[], name: string): Promise<void> => {
  const { files, modules: emitted } = translate(modules)
  const blocks = modules.map((m) => files[emitted.get(m.path)!.file]!).map((file) => file.slice(file.indexOf("\nnamespace ")))
  const text = [HEADER(modules), ...blocks, `open ${namespacePrefix(modules.at(-1)!.path, DEFAULT_LEAN_ROOT)}`, ...guards]
  const outcome = await lean(text.join("\n") + "\n", { name })
  expect(outcome.output).not.toContain("error")
  expect(outcome.status).toBe(0)
}

describe("a call of a function that a module constant holds (T-P6-259)", () => {
  it("is Node's value in Lean, in a constant and in every place of a function, whatever the constant's type and module", { timeout: 900000 }, async () => {
    const { mod, elsewhere } = await fixture("input.ts")
    const node = await exportsOf("input.ts")
    for (const [id, d] of translate([elsewhere, mod]).declarations) expect(d, id).toMatchObject({ status: "emitted" })
    const names = Object.keys(node)
    const functions = names.filter((n) => typeof node[n] === "function")
    expect([functions.length, names.length - functions.length]).toEqual([21, 13])
    expect([node.zero, node.opt, node.cNone, (node.inTry as () => unknown)(), (node.inTryOne as () => unknown)()]).toEqual([6, 6, 0, 30, 5])
    const guards = names.map((n) => {
      if (typeof node[n] !== "function") return `#guard ${n} == ${int(node[n])}`
      return `#guard (match (${n} : TsLean.JsResult TsLean.TslValue TsLean.JsNum).run with | some (.ok v) => v == ${int((node[n] as () => unknown)())} | _ => false)`
    })
    await probe([elsewhere, mod], guards, "ConstantHeldCall")
  })

  it("inside an Effect computation is applied as it is, or lifted to a defect where the function throws, and refused in a `sync` thunk then", { timeout: 900000 }, async () => {
    const { mod, elsewhere } = await fixture("effects.ts")
    const node = await exportsOf("effects.ts")
    const declarations = translate([elsewhere, mod]).declarations
    expect(declarations.get(`v:${mod.path}#refusedSync`)).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringMatching(/^the thunk of `Effect\.sync` may fail \(it calls a function that throws\)/) })
    const names = Object.keys(node).filter((n) => n !== "refusedSync")
    for (const n of names) expect(declarations.get(`v:${mod.path}#${n}`), n).toMatchObject({ status: "emitted" })
    const { Effect } = (await import("effect")) as unknown as { Effect: { runSyncExit: (effect: unknown) => { _tag: string; value?: unknown; cause?: { reasons: readonly { _tag: string; defect?: unknown }[] } } } }
    const defects: string[] = []
    const guards = names.flatMap((n) => [2, -3].map((k) => {
      const exit = Effect.runSyncExit((node[n] as (x: number) => unknown)(k))
      const reason = exit.cause?.reasons[0]
      if (exit._tag !== "Success") {
        expect(reason?._tag, n).toBe("Die")
        defects.push(`${n} ${k}`)
      }
      const holds = exit._tag === "Success" ? `some (.ok v) => v == ${int(exit.value)}` : `some (.error (.thrown (.die (.str d)))) => d == TsLean.JsString.ofUtf16 ${JSON.stringify(reason?.defect)}`
      return `#guard (match (${n} ${int(k)} : TsLean.JsResult TsLean.TslValue _).run with | some (.ok eff) => (match (eff ()).run with | ${holds} | _ => false) | _ => false)`
    }))
    expect(defects).toEqual(["defect 2", "defect -3", "defectNarrowed 2", "defectNarrowed -3", "defectWithArgument -3"])
    await probe([elsewhere, mod], guards, "ConstantHeldCallEffect")
  })
})

/** `backward.ts` in TSIR: the front end does not admit a function that writes its parameter (`support/backward-module.ts`). */
const MAYBE_FN = { k: "option", some: FN, none: "undef" } as TsirType
const HOLDER = rec("Holder")
const named = (name: string, type: TsirType): TsirExpr => e("var", type, { ref: `v:${REL}#${name}` })
const constant = (name: string, type: TsirType, value: string): TsirConst => ({ id: `v:${REL}#${name}`, name, exported: false, type, value: named(value, FN), span: SPAN }) as unknown as TsirConst
const called = (name: string): TsirExpr => call(name, [], NUM)
const narrowed = (name: string): TsirExpr => {
  const absent = e("libConst", { k: "undef" }, { model: "lib:es/undefined#value" })
  return e("cond", NUM, { test: e("eq", { k: "bool" }, { strict: true, negate: false, l: named(name, MAYBE_FN), r: absent }), then: lit(0), else: called(name) })
}
const addFive = assign(sub(at("c"), "n"), num("add", cn("c"), lit(5)))
const writes = { mutates: ["c"] }
const late = (name: string, callee: string) => fn(name, C, NUM, [let_("f", FN, lambda([], [ret(called(callee))], [])), addFive, ret(call("f", [], NUM, "l:"))], writes)

const BACKWARD = moduleOf(REL, {
  types: [...TYPES, record("Holder", [["g", FN]])],
  constants: [constant("held", FN, "five"), constant("maybe", MAYBE_FN, "five"), constant("heldFail", FN, "fail"), constant("maybeFail", MAYBE_FN, "fail")],
  functions: [
    fn("five", [], NUM, [ret(lit(5))]),
    fn("fail", [], NUM, [thr(lit("y"))], { throws: STR }),
    fn("ask", [], NUM, [let_("h", HOLDER, object("Holder", [["g", lambda([], [ret(lit(4))], [])]])), let_("g", FN, field(local("h", HOLDER), "g", FN)), ret(call("g", [], NUM, "l:"))]),
    fn("setHeld", C, NUM, [assign(sub(at("c"), "n"), called("held")), ret(num("add", cn("c"), lit(1)))], writes),
    fn("setNarrowed", C, NUM, [assign(sub(at("c"), "n"), narrowed("maybe")), ret(num("add", cn("c"), lit(1)))], writes),
    fn("setThenFail", C, NUM, [addFive, ret(called("heldFail"))], writes),
    fn("setThenFailNarrowed", C, NUM, [addFive, ret(narrowed("maybeFail"))], writes),
    fn("setThenAsk", C, NUM, [addFive, ret(called("ask"))], writes),
    late("lateWrite", "heldFail"),
    late("lateWriteAsk", "ask"),
    late("lateWriteHeld", "held"),
  ],
})

describe("the same call in a function that writes its parameter back", () => {
  const outcome = (name: string): DeclarationOutcome | undefined => translate([BACKWARD]).declarations.get(`v:${REL}#${name}`)

  it("throws with the post-state, and the values and the parameter are Node's", { timeout: 900000 }, async () => {
    const node = (await exportsOf("backward.ts")) as Readonly<Record<string, (c: { n: number }) => number>>
    const names = ["setHeld", "setNarrowed", "setThenFail", "setThenFailNarrowed", "setThenAsk", "lateWriteHeld"]
    const thrown: string[] = []
    const guards = names.map((n) => {
      expect(outcome(n), n).toMatchObject({ status: "emitted", backward: { mutated: ["l:c"] } })
      const c = { n: 1 }
      let holds: string
      try {
        const v = node[n]!(c)
        holds = `some (.ok (v, p)) => v == ${int(v)} && p.n == ${int(c.n)}`
      } catch (error) {
        thrown.push(n)
        holds = `some (.error (.thrown (.str t, p))) => t == TsLean.JsString.ofUtf16 ${JSON.stringify(error)} && p.n == ${int(c.n)}`
      }
      return `#guard (match (${n} { n := ${int(1)} } : TsLean.JsResult (TsLean.TslValue × Record_Counter) _).run with | ${holds} | _ => false)`
    })
    expect(thrown).toEqual(["setThenFail", "setThenFailNarrowed"])
    await probe([BACKWARD], guards, "ConstantHeldCallBackward")
  })

  it("is refused in a lambda built before a write where the function may throw: the throw would carry the state before the write", async () => {
    for (const n of ["lateWrite", "lateWriteAsk"]) {
      expect(outcome(n), n).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringMatching(/^a lambda that can throw is built inside a backward function before a write to its mutated parameter `c`/) })
    }
    // What the refusal protects: JavaScript keeps the write that follows the lambda.
    const c = { n: 1 }
    const { lateWrite } = (await exportsOf("backward.ts")) as { readonly lateWrite: (c: { n: number }) => number }
    expect(() => lateWrite(c)).toThrow()
    expect(c.n).toBe(6)
  })
})
