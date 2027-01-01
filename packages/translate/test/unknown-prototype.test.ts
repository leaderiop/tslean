import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-421 (EL-COMP-007 §10): the model holds a plain object as one whose prototype is `Object.prototype`. A value from outside can
 * have another one, and then Node contradicts what Lean proves of `k in v`: the report has an entry that says so, where the value comes
 * in. Each object below that breaks a statement breaks an entry too, and each program without an entry has none that breaks it. */
const DIR = "packages/translate/test/fixtures/unknown-prototype"
const REL = `${DIR}/input.ts`
const PREFIX = "a:prototype."
type Fn = (...args: unknown[]) => unknown

let mod: TsirModule
let js: Record<string, Fn>
beforeAll(async () => {
  const extracted = await recorded(`${DIR}/tsconfig.json`)
  mod = extracted.program.modules.find((m) => m.path === REL) as TsirModule
  js = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
}, 120_000)

/** An object the model holds as the empty one, by its prototype. */
const plain = (): object => ({})
const others: readonly (readonly [string, () => object])[] = [
  ["Object.create(null)", () => Object.create(null) as object],
  ["Object.create({ x: 1 })", () => Object.create({ x: 1 }) as object],
]
const NONE = others[0]![1]
const FROM = others[1]![1]

interface Case {
  /** What Lean proves, and the entries of the declaration. */
  readonly term: string
  readonly proved: boolean
  readonly entry: RegExp
  readonly call: (o: object) => unknown
  /** The object that breaks it. */
  readonly breaks: () => object
  /** The line of the read by key, when that is all the value gets to. */
  readonly key?: number
}
const OBJ = "(TsLean.Unknown.obj [])"
const CASES: Readonly<Record<string, Case>> = {
  hasText: { term: `hasText ${OBJ}`, proved: true, entry: /^the parameter `v` can/, call: (o) => js["hasText"]!(o), breaks: NONE },
  hasX: { term: `hasX ${OBJ}`, proved: false, entry: /^the parameter `v` can/, call: (o) => js["hasX"]!(o), breaks: FROM },
  ofDictionary: { term: "ofDictionary TsLean.JsMap.empty", proved: true, entry: /^the parameter `d` can/, call: (o) => js["ofDictionary"]!(o), breaks: NONE },
  ofNumbers: { term: "ofNumbers TsLean.JsMap.empty", proved: true, entry: /^the parameter `d` can/, call: (o) => js["ofNumbers"]!(o), breaks: NONE },
  ofField: { term: `ofField { v := ${OBJ} }`, proved: true, entry: /^the parameter `r` can/, call: (o) => js["ofField"]!({ v: o }), breaks: NONE },
  ofElements: { term: `ofElements [${OBJ}]`, proved: true, entry: /^the parameter `xs` can/, call: (o) => js["ofElements"]!([o]), breaks: NONE },
  ofFunction: { term: `ofFunction (fun _ => pure ${OBJ})`, proved: true, entry: /^what a function that the program does not show answers can/, call: (o) => js["ofFunction"]!(() => o), breaks: NONE },
  closure: { term: `(closure (TsLean.JsNum.int 1) >>= fun f => f ${OBJ})`, proved: true, entry: /^the parameter `v` can/, call: (o) => (js["closure"]!(1) as Fn)(o), breaks: NONE },
  lacksKey: { term: "lacksKey TsLean.JsMap.empty", proved: true, entry: /^the parameter `d` can/, call: (o) => js["lacksKey"]!(o), breaks: FROM, key: 13 },
  lacksName: { term: "lacksName TsLean.JsMap.empty", proved: true, entry: /^the parameter `d` can/, call: (o) => js["lacksName"]!(o), breaks: FROM, key: 14 },
  lacksGiven: { term: 'lacksGiven TsLean.JsMap.empty (TsLean.JsString.ofString "x")', proved: true, entry: /^the parameter `d` can/, call: (o) => js["lacksGiven"]!(o, "x"), breaks: FROM, key: 15 },
  both: { term: "both TsLean.JsMap.empty", proved: true, entry: /^the parameter `d` can/, call: (o) => js["both"]!(o), breaks: NONE },
  ofHelper: { term: `ofHelper ${OBJ}`, proved: true, entry: /^the parameter `v` can/, call: (o) => js["ofHelper"]!(o), breaks: NONE },
}

const BY_IN = "every plain object in it, however deep, is assumed to have exactly `Object.prototype` as its prototype, and `Object.prototype` to have its standard members only"
const BY_KEY = "every plain object in it, however deep, is assumed to get no key from its prototype"
const notes = (name: string): readonly string[] => mod.assumptions.filter((a) => a.id.startsWith(`${PREFIX}${name}.`)).map((a) => a.note.replace("prototype of a value from outside (EL-COMP-007 §10, ASSUMED): ", ""))

describe("the prototype of a value from outside (T-P6-421)", () => {
  it("Lean proves each statement of the program as it is", { timeout: 900_000 }, async () => {
    const statements = Object.values(CASES).map(({ term, proved }) => `example : (${term} : JsResult TslValue Bool) = pure ${proved} := rfl`)
    const outcome = await lean([HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...statements, ""].join("\n"), { name: "UnknownPrototype" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it.each(Object.entries(CASES))("%s: Node agrees for `{}`, not for an object with another prototype, and one entry says so", (name, { proved, entry, call, breaks, key }) => {
    expect(call(plain())).toBe(proved)
    expect(call(breaks())).toBe(!proved)
    expect(notes(name)).toHaveLength(1)
    expect(notes(name)[0]).toMatch(entry)
    if (key !== undefined) {
      expect(call(NONE())).toBe(proved)
      expect(notes(name)[0]).toContain(`can get to the read by key at ${REL}:${key}; ${BY_KEY}`)
      expect(notes(name)[0]).not.toContain(BY_IN)
      return
    }
    expect(notes(name)[0]).toMatch(new RegExp(`can get to the \`in\` at ${REL}:${name === "hasX" ? 3 : 2}(;| and to the read by key at ${REL}:16;)`))
    expect(notes(name)[0]).toContain(BY_IN)
    expect(notes(name)[0]!.includes(BY_KEY)).toBe(name === "both")
  })

  it("a value that gets to both questions has one entry, which each prototype breaks for its own reason", () => {
    expect(js["both"]!(FROM())).toBe(false)
    expect(notes("both")).toHaveLength(1)
    expect(notes("both")[0]).toContain(`can get to the \`in\` at ${REL}:2 and to the read by key at ${REL}:16; ${BY_IN}`)
  })

  it("no other declaration has an entry but `helper`, which nobody outside reaches and a theorem can be about (T-P6-839), and each is of its declaration", () => {
    const ids = mod.assumptions.filter((a) => a.id.startsWith(PREFIX))
    expect(ids.map((a) => a.id).sort()).toEqual([...Object.keys(CASES), "helper"].map((name) => `${PREFIX}${name}.1`).sort())
    expect(new Set(ids.map((a) => a.k))).toEqual(new Set(["external"]))
  })

  it.each(["owns", "keysOf", "valuesOf", "isList", "kindOf"])("%s asks nothing that the prototype decides: Node answers the same for each", (name) => {
    expect(notes(name)).toEqual([])
    for (const [, make] of others) expect(js[name]!(make())).toBe(js[name]!(plain()))
  })

  it.each(["ofInstance", "ofInstanceParameter", "ofFunctionValue", "ofDate", "ofMap", "ofError", "ofRecord"])("%s: an object that is no plain one never becomes `Unknown.obj`: refused TSL-E512", (name) => {
    expect(translate([mod]).declarations.get(`v:${REL}#${name}`)).toMatchObject({ status: "refused", code: "TSL-E512" })
  })
})
