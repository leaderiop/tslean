import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { fieldValueType, type TsirModule, type TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

/** T-P6-296: programs that were extracted and emitted, and whose module Lean then rejected. A field write on a `let` of a union
 * was the structure update of a value that is no structure (`{ s with r := 4 }`): it is now the rebuild of the one record the
 * checker knows the local holds, or `TSL-E314` where it knows none. Every accepted function is evaluated in the real compiler
 * against a fresh Node run (this process imports the fixture). What the front end makes of each write, and each refusal, is in
 * `packages/front/test/receiver-mutation.test.ts`. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/accepted-then-rejected"
const REL = `${DIR}/input.ts`

/** The arguments of the functions that take one; every other is called with none. */
const ARGS: Readonly<Record<string, readonly unknown[]>> = {
  fromSpread: [{ n: 8 }],
  narrowedIf: [true, false],
  narrowedReturn: [true, false],
  narrowedSwitch: [true, false],
  sameVariant: [true, false],
  inLoop: [0, 1, 4],
  inTry: [true, false],
  listField: [[], [4, 5]],
  inLambda: [[], [1, 2, 3]],
}

interface Emitted {
  readonly mod: TsirModule
  readonly text: string
  readonly names: LeanNames
}

/** The Lean term of a value at a TSIR type. */
function term(v: unknown, type: TsirType, e: Emitted): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int (${v as number}))`
    case "bool":
      return String(v)
    case "str":
      return `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`
    case "array":
      return `[${(v as unknown[]).map((x) => term(x, type.elem, e)).join(", ")}]`
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some, e)})`
    case "ref": {
      const decl = e.mod.types.find((t) => t.id === type.decl)
      if (decl?.k === "alias") return term(v, decl.target, e)
      if (decl?.k === "record") return `{ ${decl.fields.map((f) => `${f.name} := ${term((v as Record<string, unknown>)[f.name], fieldValueType(f), e)}`).join(", ")} }`
      if (decl?.k === "union") {
        const tag = (v as Record<string, string | boolean>)[decl.tagField]!
        return `(${ctorName(e.names, decl, tag)} ${term(v, { k: "ref", decl: decl.variants.find((x) => x.tag === tag)!.record } as TsirType, e)})`
      }
    }
  }
  throw new Error(`no Lean term at ${JSON.stringify(type)}`)
}

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === REL) as TsirModule
  return { mod, text: moduleText(mod).join("\n"), names: leanNames(indexProgram([mod]), DEFAULT_LEAN_ROOT) }
}

function guardFor(name: string, args: readonly unknown[], node: unknown, e: Emitted): string {
  const fn = e.mod.functions.find((f) => f.name === name)!
  const err = e.text.includes(`def ${name} {ε : Type}`) ? " (ε := Empty)" : ""
  const call = `(${name}${err}${fn.params.map((p, i) => ` ${term(args[i], p.type, e)}`).join("")})`
  return `-- ${name}(${args.map((a) => JSON.stringify(a)).join(", ")}) Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => v == ${term(node, fn.result, e)} | _ => false)`
}

/** The unions the functions return derive no `BEq`: the guards compare them with one derived here. */
const probe = (e: Emitted, guards: readonly string[]): string => {
  const compared = e.mod.types.flatMap((t) => (t.k === "union" && ["Sh", "Two"].includes(t.name) ? [e.names.ref(t.id, t.k)] : []))
  return `${HEADER([e.mod])}\n${e.text}\nopen ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}\n${derivingInstance("BEq", compared, e.text)}\n${guards.join("\n")}\n`
}

describe("a field write on a `let` of a union (T-P6-296)", () => {
  it("the module elaborates in the real compiler, and every function answers as in Node", { timeout: 900000 }, async () => {
    const e = await fixture()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...args: readonly unknown[]) => unknown>
    const fns = e.mod.functions.map((f) => f.name).filter((name) => name in exports)
    expect(fns.length).toBe(Object.values(exports).filter((x) => typeof x === "function").length)
    expect(fns).toEqual(expect.arrayContaining(Object.keys(ARGS)))
    // The headline rows are real in Node.
    expect([exports["own"]!(), exports["keepsTheRest"]!(), exports["narrowedSwitch"]!(false)]).toEqual([4, { kind: "sq", side: 7, n: 9 }, { kind: "sq", side: 2, n: 11 }])
    const guards = fns.flatMap((name) => (ARGS[name]?.map((arg) => [arg]) ?? [[]]).map((args) => guardFor(name, args, exports[name]!(...args), e)))
    const outcome = await lean(probe(e, guards), { name: "AcceptedThenRejectedProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: the value from before the write, and another variant, are rejected by the same probe", { timeout: 900000 }, async () => {
    const e = await fixture()
    for (const guard of [guardFor("own", [], 1, e), guardFor("smallMember", [], { kind: "c", r: 0, n: 4 }, e)]) {
      const outcome = await lean(probe(e, [guard]), { name: "AcceptedThenRejectedControl" })
      expectRejected(outcome, FALSE_GUARD)
      expect(outcome.output).toContain("did not evaluate to `true`")
    }
  })
})
