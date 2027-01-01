import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { below } from "../../../tests/support/random.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { BOOL, NUM, PATH, STR, add, arrayOf, arrayT, at, call, cond, constOf, eqOf, field, fnOf, global, index, libCall, lit, local, logic, option, ret } from "./fixtures/mutation-model-run/harness.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { scalarTerm } from "./support/scalar-terms.ts"
import { moduleOf } from "./support/translate-one.ts"

/** T-P6-236: a long text is written in pieces of 8 bytes only where the run of a constant reads it. Lean's kernel computes such pieces faster, but Lean has to
 * read the list of them first: for a text of 32000 bytes that is `maximum recursion depth`, and a table of messages takes five times as long. */

const random = below(236)
/** `n` letters in no pattern, which begin with `name`. */
const text = (name: string, n: number): string => `${name} `.padEnd(n, "_").replace(/_/g, () => String.fromCharCode(97 + random(26)))
const TEXTS = arrayT(STR)
const texts = (...items: readonly string[]): TsirExpr => ({ ...arrayOf(...items.map((item) => lit(item))), type: TEXTS }) as TsirExpr
const length = (of: TsirExpr): TsirExpr => add(field(of, "length"), lit(1))
/** `(list[i] ?? "").length + 1`. */
const lengthAt = (list: string, i: number): TsirExpr => length({ ...logic("nullish", index(global(list, TEXTS), lit(i), option(STR)), lit("")), type: STR } as TsirExpr)
const joined = (...parts: readonly TsirExpr[]): TsirExpr => at({ k: "strConcat", parts }, STR)
const refused = (modules: readonly TsirModule[]): readonly string[] => [...translate(modules).declarations.values()].flatMap((o) => (o.status === "refused" ? [`${o.id} ${o.code}`] : []))

describe("a long text that no run reads (T-P6-236)", () => {
  it("is accepted by Lean at any length and in any number, also beside a run that touches it or is refused for it", { timeout: 1_200_000 }, async () => {
    const LARGE = 200_000
    const list = Array.from({ length: 2000 }, (_, i) => text(`m${i}`, 300 + random(60)))
    const mod = moduleOf(PATH, {
      functions: [
        // Near the length at which pieces of 8 begin to fail, and past it.
        ...[28_000, 64_000, LARGE].map((n) => fnOf(`given${n}`, [ret(lit(text("given", n)))], {}, STR)),
        fnOf("same", [ret(eqOf(local("a", STR), lit(text("same", LARGE))))], { a: STR }, BOOL),
      ],
      constants: [
        ...[28_000, 64_000, LARGE].flatMap((n) => [constOf(`plain${n}`, lit(text("plain", n)), STR), constOf(`held${n}`, texts(text("held", n), "b"))]),
        constOf("LIST", texts(...list)),
        constOf("touched", length({ ...arrayOf(global(`plain${LARGE}`, STR), global(`plain${LARGE}`, STR)), type: TEXTS } as TsirExpr)),
        constOf("one", lengthAt("LIST", 1999)),
        constOf("past", length(global(`plain${LARGE}`, STR))),
        constOf("pastJoined", length(joined(lit("-"), global(`plain${LARGE}`, STR)))),
      ],
    })
    expect(refused([mod])).toEqual([`v:${PATH}#past TSL-E502`, `v:${PATH}#pastJoined TSL-E502`])
    const guards = [`#guard touched == ${scalarTerm(3)}`, `#guard one == ${scalarTerm(list[1999]!.length + 1)}`]
    const source = [HEADER([mod]), moduleText(mod).join("\n"), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
    const outcome = await lean(source, { name: "LongTextUnread", limit: true, runTimeoutMs: 900_000 })
    expect(outcome.output.split("\n").filter((line) => line.includes("error")).join("\n").slice(0, 2000)).toBe("")
    expect(outcome.status).toBe(0)
  })

  it("is in pieces of 64 bytes, and in pieces of 8 wherever a run reads it: in another constant, another module, a function that is called, a part of a joined text, a key", () => {
    const of = (name: string): TsirExpr => lit(text(name, 200))
    const set = { ...libCall("Set.new:array", null, { ...arrayOf(of("key"), lit("b")), type: TEXTS } as TsirExpr), type: { k: "set", elem: STR } as TsirType } as TsirExpr
    const elsewhere = (c: TsirConst): TsirConst => ({ ...c, id: `v:b.ts#${c.name}` }) as TsirConst
    const inB = (name: string): TsirExpr => ({ ...global(name, STR), ref: `v:b.ts#${name}` }) as TsirExpr
    const modules = [
      moduleOf(PATH, {
        functions: [
          fnOf("called", [ret(field(of("called"), "length"))]), fnOf("idle", [ret(field(of("idle"), "length"))]),
          fnOf("choice", [ret(cond(local("b", BOOL), of("taken"), of("other")))], { b: BOOL }, STR),
        ],
        constants: [constOf("before", of("before"), STR), constOf("unread", of("unread"), STR), constOf("held", { ...arrayOf(of("first"), of("second")), type: TEXTS } as TsirExpr)],
      }),
      moduleOf("b.ts", {
        constants: [
          constOf("n1", length(global("before", STR))), constOf("n2", add(call("called"), lit(1))), constOf("n3", lengthAt("held", 1)),
          constOf("joined", joined(of("left"), lit("-"), global("before", STR))), constOf("n4", length(inB("joined"))),
          constOf("apart", joined(of("apart"), global("unread", STR))), constOf("n5", length({ ...arrayOf(inB("apart"), global("unread", STR)), type: TEXTS } as TsirExpr)),
          constOf("n6", length({ ...call("choice", lit(true)), type: STR } as TsirExpr)),
          constOf("keyed", cond({ ...libCall("Set.has", set, lit("b")), type: BOOL } as TsirExpr, add(lit(1), lit(1)), lit(0))),
        ].map(elsewhere),
      }),
    ]
    expect(refused(modules)).toEqual([])
    const written = Object.values(translate(modules).files).join("\n")
    const sizes = Object.fromEntries(["before", "unread", "first", "second", "called", "idle", "taken", "other", "left", "apart", "key"].map((name) => [name, new RegExp(`\\["(${name} ?[^"]*)"`).exec(written)?.[1]?.length]))
    expect(sizes).toEqual({ before: 8, unread: 64, first: 64, second: 8, called: 8, idle: 64, taken: 8, other: 64, left: 8, apart: 64, key: 8 })
  })
})
