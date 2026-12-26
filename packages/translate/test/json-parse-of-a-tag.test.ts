import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirTag, TsirType } from "@ts-lean/tsir"
import { declResolver, jsonParseShape } from "@ts-lean/tsir/builtins"
import { JSON_PARSE_ROW, decoderOf } from "../src/adapters/json.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { TranslatorRefusal } from "../src/refusal.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-340: `JSON.parse(s) as A` for a variant `A` was the variant `A` in Lean whatever tag the parsed object has: the Lean record has no
 * field for it, and the decoder read the fields only. The decoder compares each tag a reader takes from the type (`expr.ts#recordTags`)
 * with the own value of its key. Every function of the fixture runs in Node and in the real Lean: Lean gives Node's value where the
 * object has the tag, and the model fails where it has another one or none. */

const DIR = "packages/translate/test/fixtures/json-parse-of-a-tag"
const REL = `${DIR}/input.ts`
const NO_UNION = `${DIR}/no-union.ts`
const REFUSED = `${DIR}/refused.ts`

const extracted = async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { modules: new Map(program.modules.map((m) => [m.path, m])), refused: outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl} ${o.codes.join(",")}`) }
}
type Run = (arg: string) => unknown
const nodeRuns = async (path: string): Promise<Readonly<Record<string, Run>>> => (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, Run>

const term = (v: unknown): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
const linesOf = (mod: TsirModule, guards: readonly string[]): string =>
  [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n") + "\n"
const valueGuard = (fn: string, arg: string, value: unknown): string => `#guard (match (${fn} ${term(arg)}).run with | some (.ok v) => v == ${term(value)} | _ => false) -- ${fn}(${JSON.stringify(arg)})`
const failGuard = (fn: string, arg: string): string => `#guard (match (${fn} ${term(arg)}).run with | some (.error (.model .unsupported)) => true | _ => false) -- ${fn}(${JSON.stringify(arg)})`

/** What each function of a text is given: the texts of a value of its type with the tag, and texts of no such value. */
const TEXTS: Readonly<Record<string, { readonly tagged: readonly string[]; readonly other: readonly string[] }>> = {
  text: {
    tagged: ['{"_tag":"A","v":1}', '{"v":1,"_tag":"A"}', '{"_tag":"Q","v":1,"_tag":"A"}', '{"_tag":"\\u0041","v":1}', '{"_tag":"A","v":1,"w":[]}'],
    other: ['{"_tag":"Q","v":1}', '{"v":1}', '{"_tag":"A","v":1,"_tag":"Q"}', '{"_tag":"B","v":1}', '{"_tag":"a","v":1}', '{"_tag":true,"v":1}', '{"_tag":null,"v":1}', '{"_tag":["A"],"v":1}', '{"_TAG":"A","v":1}', '{"__proto__":{"_tag":"A"},"v":1}'],
  },
  flagText: { tagged: ['{"ok":true,"v":1}'], other: ['{"ok":false,"v":1}', '{"v":1}', '{"ok":null,"v":1}'] },
  madeText: { tagged: ['{"constructor":"A","v":1}'], other: ['{"constructor":"B","v":1}', '{"v":1}'] },
  bareText: { tagged: ['{"_tag":"bare"}'], other: ["{}", '{"_tag":"full"}'] },
}

describe("the tag of a record `JSON.parse` gives (T-P6-340)", () => {
  it("is Node's value in Lean where the parsed object has the tag, and a model failure where it has another one or none", { timeout: 900000 }, async () => {
    const { modules } = await extracted()
    const node = await nodeRuns(REL)
    const functions = modules.get(REL)!.functions.map((f) => f.name).filter((n) => typeof node[n] === "function")
    expect(functions).toHaveLength(23)
    const guards: string[] = []
    for (const fn of functions) {
      const { tagged, other } = TEXTS[fn] ?? { tagged: ["A"], other: ["Q", "QQ", "", "B", "a"] }
      const value = node[fn]!(tagged[0]!)
      for (const arg of tagged) {
        expect(node[fn]!(arg), `${fn}(${arg})`).toBe(value)
        guards.push(valueGuard(fn, arg, value))
      }
      for (const arg of other) {
        // The claim is false in Node: what is read there is not the tag.
        expect(node[fn]!(arg), `${fn}(${arg})`).not.toBe(value)
        guards.push(failGuard(fn, arg))
      }
    }
    const outcome = await lean(linesOf(modules.get(REL)!, guards), { name: "JsonParseOfATag" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects the tag of the type where Node reads another one, and a failure where it has the tag", { timeout: 900000 }, async () => {
    const mod = (await extracted()).modules.get(REL)!
    const outcome = await lean(linesOf(mod, [valueGuard("whole", "Q", "A"), valueGuard("whole", "Q", "Q"), failGuard("whole", "A")]), { name: "JsonParseOfATagControl" })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("is the value parsed where no union has the record: its Lean record holds the field", { timeout: 900000 }, async () => {
    const mod = (await extracted()).modules.get(NO_UNION)!
    const node = await nodeRuns(NO_UNION)
    const guards = mod.functions.flatMap((f) => ["A", "Q", ""].map((arg) => valueGuard(f.name, arg, node[f.name]!(arg))))
    expect(guards).toHaveLength(6)
    expect(moduleText(mod).join("\n")).not.toContain("dTag")
    const outcome = await lean(linesOf(mod, guards), { name: "JsonParseOfNoTag" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("in a literal field of the record has no decoder: a record of no union, one that lands at a union, a variant of two unions told apart by two fields", async () => {
    expect((await extracted()).refused).toEqual(["alone", "lands", "both", "bothKinds"].map((n) => `v:${REFUSED}#${n} TSL-E100`))
  })

  it("in a module constant is refused, with the tag or another one: no reference run judges a parse", async () => {
    const { declarations } = translate([(await extracted()).modules.get(REFUSED)!])
    for (const n of ["tagged", "lied"]) expect(declarations.get(`v:${REFUSED}#${n}`), n).toMatchObject({ status: "refused", code: "TSL-E502" })
  })

  describe("the row", () => {
    const at: TsirType = { k: "ref", decl: "t:a.ts#A" }
    const decls = declResolver(new Map([["t:a.ts#A", { k: "record", id: "t:a.ts#A", name: "A", exact: true, fields: [{ name: "v", type: { k: "num" }, optional: false }] }]] as never))
    const saying = (...tags: readonly (readonly [string, TsirTag])[]) => ({ ...decls, tags: () => new Map(tags) })
    const names = { type: () => "A", field: (n: string) => n, fresh: (n: string) => n }
    const call = (types: ReturnType<typeof saying> | typeof decls) => JSON_PARSE_ROW.emit({ form: "JSON.parse", receiver: null, args: ["s"], bareArgs: ["s"], receiverType: null, argTypes: [{ k: "str" }], resultType: at, types, lean: names })

    it("compares every tag the resolver says before it reads the fields", () => {
      const fields = "(TsLean.Json.dField fs \"v\" TsLean.Json.dNum).bind (fun v => some ({ v := v } : A))"
      expect(call(saying())).toMatchObject({ args: [`(TsLean.Json.dObject (fun fs => ${fields}))`, "TsLean.Json.syntaxError", "s"] })
      expect(call(saying(["_tag", "A"], ["ok", false]))).toMatchObject({
        args: [`(TsLean.Json.dObject (fun fs => (TsLean.Json.dField fs "_tag" (TsLean.Json.dTag (.str (TsLean.JsString.ofUtf16 "A")))).bind (fun _ => (TsLean.Json.dField fs "ok" (TsLean.Json.dTag (.bool _root_.Bool.false))).bind (fun _ => ${fields}))))`, "TsLean.Json.syntaxError", "s"],
      })
    })

    // Not in the fixture: the text of a tag is in the comment of its record too, where a line break moves the source map (T-P6-359).
    it("writes a tag of two lines as one Lean text, and its name too", () => {
      expect(String((call(saying(["a\n\"b\"", "c\n\"d\" \\ é"])) as { readonly args: readonly string[] }).args[0])).toContain('(TsLean.Json.dField fs "a\\n\\"b\\"" (TsLean.Json.dTag (.str (TsLean.JsString.ofUtf16 "c\\n\\"d\\" \\\\ é"))))')
    })

    it("refuses a record whose tags the resolver does not say, or whose tag no Lean text can name", () => {
      expect(call(decls)).toBeInstanceOf(TranslatorRefusal)
      expect(() => decoderOf(jsonParseShape(at, decls) as Exclude<ReturnType<typeof jsonParseShape>, string>, names)).toThrow(TranslatorRefusal)
      expect(call(saying(["\ud800", "A"]))).toBeInstanceOf(TranslatorRefusal)
      expect(call(saying(["_tag", "\ud800"]))).toMatchObject({ fn: "TsLean.Json.parseAs" })
    })
  })
})
