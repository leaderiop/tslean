import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { assertTypeValid, extractTypeValid } from "../../front/src/extract.ts"
import { extractProgram as extractKeeping } from "../../front/src/lower/module.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { docCommentText, isWellFormedUtf16, jsStringTerm, lineCommentText } from "../src/print.ts"
import { mangleIdent } from "../src/names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { numberTerm as num } from "./support/value-printer.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-50: an object-literal key is the key JavaScript uses. A computed key
 * `[e]` is `e`'s VALUE (its literal type's, through `exactStringLiteralOf`),
 * never its text — the review probe `{ [p]: n, [q]: n + 1 }` with `p = "q"`,
 * `q = "p"` swapped the fields and elaborated. A quoted key, an Effect tag and
 * a service key are the literal's exact value, never the API's `text` (which
 * drops a leading U+FEFF). An element access `o[e]` on a record reads the
 * field `e` denotes (it emitted an array index, which did not elaborate).
 * Every row runs in the real Lean compiler against FRESH Node; what the key's
 * type does not fix, or what could run code, is refused, located. */

const DIR = "packages/front/test/fixtures/literal-node-text"
const INPUT = `${DIR}/input.ts`
const EFFECT = `${DIR}/effect.ts`
const CLASSES = `${DIR}/classes.ts`

const term = (v: unknown): string => (typeof v === "string" ? jsStringTerm(v) : typeof v === "boolean" ? (v ? "true" : "false") : num(v as number))

/** The functions of input.ts, each run at n = 0, 1, 2. */
const NUMERIC = [
  "swapP", "swapQ", "keyA", "litKey", "tplKey", "enumKey", "asConstKey", "memberKey", "satisfiesKey",
  "numKey", "negKey", "bomComputed", "shorthandKey", "spreadKey", "escKey", "objBomA", "objBomB",
  "elemLit", "elemComputed", "elemOptional", "knobs", "bigNumKey",
  "importKey", "nsKey", "chainKey", "numForms", "protoComputed", "protoShorthand",
  // T-P6-45: `({ p: a }: PQ) => a`, a destructuring lambda parameter (it was TSL-E230).
  "lamDestr",
] as const

async function fixture(keepEffectComputations = false) {
  const { program, outcomes } = keepEffectComputations
    ? await extractKeeping(`${DIR}/tsconfig.json`, { repoRoot: REPO, keepEffectComputations, onLoaded: assertTypeValid })
    : await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  const moduleOf = (path: string): TsirModule => program.modules.find((m) => m.path === path) as TsirModule
  const status = new Map(outcomes.filter((o) => o.decl.includes(DIR)).map((o) => [o.decl.split(":").slice(1).join(":"), { status: o.status, codes: o.codes }]))
  const located = (program.diagnostics as readonly { readonly code: string; readonly span: { readonly file: string; readonly line: number; readonly column: number } }[])
    .filter((d) => d.span.file.startsWith(DIR))
    .map((d) => [d.span.file.slice(DIR.length + 1), d.code, d.span.line, d.span.column] as const)
  return { program, moduleOf, status, located }
}

describe("object-literal keys, element-access keys and literal node texts are JavaScript's (T-P2-50)", () => {
  it("computed and quoted keys, element access on records and Effect tags agree with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { moduleOf, status } = await fixture()
    for (const fn of NUMERIC) expect(status.get(`${INPUT}#${fn}`), fn).toEqual({ status: "extracted", codes: [] })
    for (const fn of ["boomTag", "isBommed", "boomCode"]) expect(status.get(`${EFFECT}#${fn}`), fn).toEqual({ status: "extracted", codes: [] })
    const input = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (n: number) => number>
    const effect = (await import(pathToFileURL(join(REPO, EFFECT)).href)) as Record<string, unknown> & {
      readonly Plain: new (a: { readonly n: number }) => { readonly _tag: string }
      readonly Bommed: new (a: { readonly n: number }) => { readonly _tag: string }
    }
    const guards: string[] = []
    const guard = (label: string, call: string, node: unknown): void => {
      guards.push(`-- ${lineCommentText(label)} — Node: ${lineCommentText(JSON.stringify(node))}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(node)}) | _ => false)`)
    }
    const inputNs = namespacePrefix(INPUT)
    for (const fn of NUMERIC) {
      for (const n of [0, 1, 2]) guard(`${fn}(${n})`, `(${inputNs}.${fn} (ε := Empty) ${num(n)})`, input[fn]!(n))
    }
    // The data classes: Node on the real classes, Lean on the union's
    // constructors (the tag is the constructor; `mangleIdent` spells it).
    const effectNs = namespacePrefix(EFFECT)
    for (const [cls, tag] of [[effect.Plain, "Boom"], [effect.Bommed, "\uFEFFBoom"]] as const) {
      for (const n of [0, 3]) {
        const instance = new cls({ n })
        expect(instance._tag).toBe(tag)
        for (const fn of ["boomTag", "isBommed", "boomCode"]) {
          guard(`${fn}(new ${tag === "Boom" ? "Plain" : "Bommed"}({ n: ${n} }))`, `(${effectNs}.${fn} (ε := Empty) (.${mangleIdent(tag)} ⟨${num(n)}⟩))`, (effect[fn] as (e: unknown) => unknown)(instance))
        }
      }
    }
    expect(guards.length).toBe(NUMERIC.length * 3 + 12)
    const modules = [moduleOf(INPUT), moduleOf(EFFECT)]
    const emitted = modules.flatMap((m) => moduleText(m)).join("\n")
    // The one translator refusal is `catchBommed` (T-P5-03b): its `catchTag` narrows the error type to `Plain`, which the
    // model's `catchTag` does not (EL-COMP-011 §4); `readClock` (a port read and a port op) is emitted.
    expect(emitted.match(/-- TSL-E5\d\d: function \S+/g)).toEqual(["-- TSL-E500: function catchBommed:"])
    expect(emitted).toContain("-- TSL-E500: function catchBommed: `Effect.catchTag` that narrows the error type")
    expect(emitted).toMatch(/def readClock : /)
    expect(emitted).toContain(`.${mangleIdent("\uFEFFapp/Clock")}`)
    // No emitted line (code or comment) carries U+FFFD for a lone surrogate.
    expect(emitted.split("\n").filter((l) => !isWellFormedUtf16(l))).toEqual([])
    // An element access on a record is a field read, never an array index.
    expect(emitted).not.toContain("TsLean.Array.atIndex")
    const result = await lean(`${HEADER(modules)}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("keeps the exact tag and service key in the Effect encoding", async () => {
    const { moduleOf } = await fixture(true)
    const mod = moduleOf(EFFECT)
    const union = mod.types.find((d) => d.id === `t:${EFFECT}#Booms`)
    expect(union?.k === "union" ? union.variants.map((v) => v.tag) : []).toEqual(["Boom", "\uFEFFBoom"])
    // `Effect.catchTag(eff, "\uFEFFBoom", …)` handles the Bommed variant
    // (the adapter checks the tag against the union's variants).
    const handler = JSON.stringify(mod.functions.find((f) => f.name === "catchBommed"))
    expect(handler).toContain(`"value":${JSON.stringify("\uFEFFBoom")}`)
    expect(handler).toContain(`"params":[{"id":"l:e","name":"e","type":{"k":"ref","decl":"t:${EFFECT}#Bommed"}}]`)
    // The services record has one field per port key: the key's exact value.
    const services = mod.types.filter((d) => d.k === "record" && d.name.startsWith("Services"))
    expect(services.flatMap((d) => (d.k === "record" ? d.fields.map((f) => f.name) : []))).toContain("\uFEFFapp/Clock")
  })

  it("refuses, located, a key whose value its type does not fix or whose evaluation can run code", async () => {
    const { program, moduleOf, status, located } = await fixture()
    const refused = [...status].filter(([, s]) => s.status === "refused").map(([id, s]) => [id.slice(DIR.length + 1), s.codes] as const).sort()
    expect(refused).toEqual([
      ["classes.ts#Computed", ["TSL-E121"]],
      // `o[p] = n` is the interior assignment `o.q = n` (TSL-E314, as `o.q = n` is).
      ["input.ts#anyKey", ["TSL-E214"]],
      ["input.ts#assignElem", ["TSL-E314"]],
      ["input.ts#callKey", ["TSL-E214"]],
      ["input.ts#castKey", ["TSL-E214"]],
      ["input.ts#castUpKey", ["TSL-E214"]],
      // `JSON.parse` is `any`; `declare const kd` has no value in the program (TSL-E243, T-P2-56)
      ["input.ts#ka", ["TSL-E100"]],
      ["input.ts#kd", ["TSL-E243"]],
      // `[k]` with `k` a parameter: its value is the caller's
      ["input.ts#narrowed", ["TSL-E214"]],
      ["input.ts#paramKey", ["TSL-E217"]],
      ["input.ts#protoKey", ["TSL-E214"]],
      ["input.ts#protoQuoted", ["TSL-E214"]],
      ["input.ts#unionKey", ["TSL-E214"]],
    ])
    expect(located.filter(([file, code]) => (file !== "classes.ts" || code !== "TSL-E107"))).toEqual([
      // a method named `[p]`
      ["classes.ts", "TSL-E121", 17, 3],
      // `o[p] = n`: the field write `o.q = n`, refused by the ownership pass
      ["input.ts", "TSL-E314", 128, 10],
      // `[k]` with `k: "p" | "q"`; `[pick()]` (a call)
      ["input.ts", "TSL-E214", 149, 28],
      ["input.ts", "TSL-E214", 154, 20],
      // `[k as "q"]` with `k: string` (the assertion may lie)
      ["input.ts", "TSL-E214", 159, 20],
      // `[kc]` with `const kc = sp as "q"`, `sp = "p"`: the value is "p", the type claims "q"
      ["input.ts", "TSL-E214", 211, 21],
      // `const ka: "q" = JSON.parse(…)` (`any`), and `[ka]`: a call, no constant
      ["input.ts", "TSL-E100", 214, 17],
      ["input.ts", "TSL-E214", 216, 21],
      // `declare const kd: "q"`: ambient, its value is the host's (T-P2-56: TSL-E243)
      ["input.ts", "TSL-E243", 219, 1],
      // `[k]` with `k` a parameter, and its caller
      ["input.ts", "TSL-E214", 221, 50],
      // `__proto__: n` and `"__proto__": n` set the prototype
      ["input.ts", "TSL-E214", 225, 19],
      ["input.ts", "TSL-E214", 229, 19],
      ["input.ts", "TSL-E217", 222, 25],
    ])
    // `o[k]` with `k: "p" | "q"`, and `o[kd]` with an ambient `kd`, in a program of their own: they refuse the module state beside them (T-P6-461).
    const reads = await extractTypeValid(`${DIR}-any-code/tsconfig.json`, { repoRoot: REPO })
    expect(reads.outcomes.filter((o) => o.status === "refused").map((o) => [o.decl.split("#")[1], o.codes]).sort()).toEqual([["ambientElem", ["TSL-E214"]], ["elemUnion", ["TSL-E214"]], ["kd", ["TSL-E243"]]])
    expect(reads.program.diagnostics.filter((d) => d.code === "TSL-E214").map((d) => [d.span.line, d.span.column])).toEqual([[5, 61], [6, 49]])
    // The written place is the FIELD the key denotes (`o[p]` with `p = "q"`).
    const written = (program.diagnostics as readonly { readonly code: string; readonly message: string }[]).find((d) => d.code === "TSL-E314")
    expect(written?.message).toContain("`o.q` is assigned in place")
    // An enum is the values of its members, however their names are spelled (T-P6-194); a class member is named by its key.
    const e = moduleOf(INPUT).types.find((d) => d.id === `t:${INPUT}#E`)
    expect(e?.k === "enum" ? e.members : []).toEqual(["x", "y"])
    expect(moduleOf(CLASSES).functions.map((f) => f.name).sort()).toEqual(["Named.m", "Named.\uFEFFm"])
  })

  it("writes names into comments without ending them or losing a lone surrogate", () => {
    expect(lineCommentText("Record\uD800a\nb\r-/")).toBe("Record\\u{D800}a\\nb\\r-/")
    expect(lineCommentText("😀\uDE00")).toBe("😀\\u{DE00}")
    expect(docCommentText("Record\uDC00-/x")).toBe("Record\\u{DC00}- /x")
  })
})
