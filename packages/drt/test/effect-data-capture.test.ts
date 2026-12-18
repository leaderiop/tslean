import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

import { TslValueError, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { openTsRunner } from "../src/tsrunner.ts"
import { EFFECT_OPTION_MODEL, EFFECT_RESULT_MODEL, encodeEffectChannel } from "../src/effect.ts"
import type { EffectCall, EffectOutcome } from "../src/effect.ts"

/* T-P5-18: an Effect `Option`/`Result` inside an Effect outcome (EL-COMP-009 §7.6, EL-COMP-011 §4, §6).
 *
 * In effect 4.0.0-rc.117 an `Option`/`Result` keeps its `_tag` on the prototype: a structured clone keeps only the
 * own key (`value`, `success`, `failure`), so `Option.some(undefined)` and `Option.none()` would capture almost alike
 * and `Result.succeed(x)` would lose its tag. The runner reads each as its tagged record, the tag first, and
 * `encodeEffectChannel` encodes that record at the channel's declared type: the wire form the Lean oracle answers. The
 * edge cases use a module written under the OS temp dir, never the repository (T-P5-20); it links the repository's
 * `effect` as `node_modules/effect`, so it loads the one runtime the runner and the corpus fixture load. */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..")
const EFFECT_PACKAGE = path.dirname(createRequire(path.join(root, "package.json")).resolve("effect/package.json"))
const dir = mkdtempSync(path.join(os.tmpdir(), "drt-effect-data-"))
mkdirSync(path.join(dir, "node_modules"))
symlinkSync(EFFECT_PACKAGE, path.join(dir, "node_modules", "effect"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const file = path.join(dir, "data.ts")
writeFileSync(
  file,
  `import { Data, Effect, Option, Result } from "effect"
export class NotFound extends Data.TaggedError("NotFound")<{ readonly id: string }> {}
export class Plain { readonly v: number; constructor(v: number) { this.v = v } }
export const some = (n: number) => Effect.succeed(Option.some(n))
export const none = Effect.succeed(Option.none())
export const someUndefined = Effect.succeed(Option.some(undefined))
export const success = (n: number) => Effect.succeed(Result.succeed(n))
export const failure = (id: string) => Effect.succeed(Result.fail(new NotFound({ id })))
export const nested = Effect.succeed(Option.some(Result.succeed(Option.none())))
export const inArray = Effect.succeed([Option.some(1), Option.none()])
export const failsWith = Effect.fail(Option.some("e"))
export const diesWith = Effect.die(Option.none())
export const somePlain = Effect.succeed(Option.some(new Plain(3)))
export const viaOption = (key: number) => Effect.option(key > 0 ? Effect.succeed(key) : Effect.fail("missing"))
export const viaResult = (key: number) => Effect.result(key > 0 ? Effect.succeed(key) : Effect.fail("missing"))
`,
)

const opened: { close(): void }[] = []
afterAll(() => opened.forEach((r) => r.close()))
const runner = (f: string) => {
  const r = openTsRunner(f, { timeoutMs: 20000, isolation: "per-module", loadTimeoutMs: 120000 })
  opened.push(r)
  return r
}
const fn = (exportName: string, args: readonly unknown[] = []): EffectCall => ({ exportName, kind: "function", args, services: { layers: [], stubs: [] } })
const constant = (exportName: string): EffectCall => ({ exportName, kind: "constant", args: [], services: { layers: [], stubs: [] } })
const exitOf = (o: EffectOutcome | undefined): Extract<EffectOutcome, { k: "exit" }> => {
  if (o?.k !== "exit") throw new Error(`expected an exit, got ${JSON.stringify(o)}`)
  return o
}
const successOf = (o: EffectOutcome | undefined): unknown => {
  const x = exitOf(o).exit
  if (x.k !== "success") throw new Error(`expected a success, got ${JSON.stringify(x)}`)
  return x.value
}

describe("Effect DRT: the runner reads an Effect Option/Result as its tagged record (T-P5-18)", () => {
  const r = runner(file)

  it("Some, None and Some(undefined) are three distinct records, the tag first; no erased fact", async () => {
    const [s, n, u] = await r.runEffect([fn("some", [2]), constant("none"), constant("someUndefined")])
    expect(successOf(s)).toStrictEqual({ _tag: "Some", value: 2 })
    expect(successOf(n)).toStrictEqual({ _tag: "None" })
    // The pitfall: Some(undefined) keeps its `value` key and its tag, so it never captures as None.
    expect(successOf(u)).toStrictEqual({ _tag: "Some", value: undefined })
    expect(Object.keys(successOf(u) as object)).toEqual(["_tag", "value"])
    expect(Object.keys(successOf(n) as object)).toEqual(["_tag"])
    for (const o of [s, n, u]) expect(exitOf(o).erased).toEqual([])
  })

  it("Success and Failure are tagged records; a tagged error inside a Failure is the record of its fields", async () => {
    const [ok, ko] = await r.runEffect([fn("success", [4]), fn("failure", ["k"])])
    expect(successOf(ok)).toStrictEqual({ _tag: "Success", success: 4 })
    expect(successOf(ko)).toStrictEqual({ _tag: "Failure", failure: { id: "k", _tag: "NotFound" } })
    expect(exitOf(ko).erased).toEqual([])
  })

  it("nested in one another, inside an array, on the failure channel and as a defect value", async () => {
    const [nested, arr, fails, dies] = await r.runEffect([constant("nested"), constant("inArray"), constant("failsWith"), constant("diesWith")])
    expect(successOf(nested)).toStrictEqual({ _tag: "Some", value: { _tag: "Success", success: { _tag: "None" } } })
    expect(successOf(arr)).toStrictEqual([{ _tag: "Some", value: 1 }, { _tag: "None" }])
    expect(exitOf(fails).exit).toStrictEqual({ k: "failure", error: { _tag: "Some", value: "e" } })
    expect(exitOf(dies).exit).toStrictEqual({ k: "defect", defect: { k: "value", value: { _tag: "None" } } })
  })

  it("a class instance inside an Option is still an instance fact, at its path", async () => {
    const [o] = await r.runEffect([constant("somePlain")])
    expect(exitOf(o).erased).toEqual([{ path: "$.value", what: "instance", detail: "Plain" }])
  })

  it("Effect.option and Effect.result on both paths, and the corpus rows optionRow / resultRow", async () => {
    const [o1, o0, r1, r0] = await r.runEffect([fn("viaOption", [1]), fn("viaOption", [0]), fn("viaResult", [1]), fn("viaResult", [0])])
    expect([o1, o0, r1, r0].map(successOf)).toStrictEqual([{ _tag: "Some", value: 1 }, { _tag: "None" }, { _tag: "Success", success: 1 }, { _tag: "Failure", failure: "missing" }])
    const corpus = runner(path.join(root, "fixtures/apps/workflow-effect-rows.ts"))
    const [some, none, ok, ko] = await corpus.runEffect([fn("optionRow", [5]), fn("optionRow", [0]), fn("resultRow", [5]), fn("resultRow", [0])])
    expect([some, none, ok, ko].map(successOf)).toStrictEqual([
      { _tag: "Some", value: 50 },
      { _tag: "None" },
      { _tag: "Success", success: 50 },
      { _tag: "Failure", failure: { _tag: "NotFound", key: 0 } },
    ])
  })
})

describe("encodeEffectChannel: the wire form at the channel's declared type (T-P5-18)", () => {
  const NUM = { k: "num" } as TsirType
  const STR = { k: "str" } as TsirType
  const UNDEF = { k: "undef" } as TsirType
  const option = (a: TsirType): TsirType => ({ k: "lib", model: EFFECT_OPTION_MODEL, args: [a] }) as unknown as TsirType
  const result = (a: TsirType, e: TsirType): TsirType => ({ k: "lib", model: EFFECT_RESULT_MODEL, args: [a, e] }) as unknown as TsirType
  const alias = { k: "alias", id: "t:m.ts#MaybeNum", name: "MaybeNum", target: option(NUM) } as unknown as TsirTypeDecl
  const codec = valueCodec(typeTable([alias]))
  const enc = (x: unknown, ty: TsirType) => toJson(encodeEffectChannel(codec, x, ty))

  it("Option and Result: the tag first, the payload at its own type (through an alias, nested)", () => {
    expect(enc({ _tag: "Some", value: 2 }, option(NUM))).toEqual({ rec: [["_tag", "Some"], ["value", { int: "2" }]] })
    expect(enc({ _tag: "None" }, option(NUM))).toEqual({ rec: [["_tag", "None"]] })
    expect(enc({ _tag: "Some", value: 2 }, { k: "ref", decl: "t:m.ts#MaybeNum" } as TsirType)).toEqual({ rec: [["_tag", "Some"], ["value", { int: "2" }]] })
    expect(enc({ _tag: "Success", success: 1 }, result(NUM, STR))).toEqual({ rec: [["_tag", "Success"], ["success", { int: "1" }]] })
    expect(enc({ _tag: "Failure", failure: "x" }, result(NUM, STR))).toEqual({ rec: [["_tag", "Failure"], ["failure", "x"]] })
    expect(enc({ _tag: "Some", value: { _tag: "Failure", failure: "x" } }, option(result(NUM, STR)))).toEqual({ rec: [["_tag", "Some"], ["value", { rec: [["_tag", "Failure"], ["failure", "x"]] }]] })
    // Some(undefined) and None never encode alike.
    expect(enc({ _tag: "Some", value: undefined }, option(UNDEF))).toEqual({ rec: [["_tag", "Some"], ["value", { undef: true }]] })
    // Any other type is the codec's own.
    expect(enc(3, NUM)).toEqual({ int: "3" })
  })

  it("a value that is not the tagged record the type needs is a TslValueError naming where", () => {
    const bad = (x: unknown, ty: TsirType) => () => encodeEffectChannel(codec, x, ty)
    expect(bad({ value: 1 }, option(NUM))).toThrow(TslValueError)
    expect(bad({ _tag: "Success", success: 1 }, option(NUM))).toThrow(/not the tagged record of an Effect Option \(at \$\)/)
    expect(bad({ _tag: "Some", value: 1 }, result(NUM, STR))).toThrow(/not the tagged record of an Effect Result/)
    expect(bad({ _tag: "None", value: 1 }, option(NUM))).toThrow(/an Effect Option None has exactly the keys _tag \(at \$\)/)
    expect(bad({ _tag: "Some" }, option(NUM))).toThrow(/an Effect Option Some has exactly the keys _tag, value/)
    // Through an alias: the alias is read as the Option it names (else the codec would pass the record through raw).
    expect(bad({ _tag: "Some" }, { k: "ref", decl: "t:m.ts#MaybeNum" } as TsirType)).toThrow(/an Effect Option Some has exactly the keys _tag, value/)
    expect(bad({ _tag: "Failure", success: 1 }, result(NUM, STR))).toThrow(/an Effect Result Failure has exactly the keys _tag, failure/)
    expect(bad({ _tag: "Success", success: 1, failure: 2 }, result(NUM, STR))).toThrow(/exactly the keys _tag, success/)
    expect(bad(null, option(NUM))).toThrow(TslValueError)
    expect(bad([], option(NUM))).toThrow(TslValueError)
    expect(bad(new (class Some { _tag = "Some"; value = 1 })(), option(NUM))).toThrow(TslValueError)
    expect(bad({ _tag: "Some", value: "s" }, option(NUM))).toThrow(TslValueError)
    expect(bad({ _tag: "Some", value: { _tag: "None", x: 1 } }, option(option(NUM)))).toThrow(/\(at \$\.value\)/)
    expect(bad({ _tag: "toString" }, option(NUM))).toThrow(/not the tagged record/)
  })
})
