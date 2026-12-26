import { pathToFileURL } from "node:url"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { fieldValueType, type TsirModule, type TsirType } from "@ts-lean/tsir"
import { extractProgram, extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, leanNames, namespacePrefix } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { ctorName } from "../src/unions.ts"
import { HEADER, REPO, derivingInstance, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-296: programs that were extracted and emitted, and whose module Lean then rejected. A field write on a `let` of a union
 * was the structure update of a value that is no structure (`{ s with r := 4 }`): it is now the rebuild of the one record the
 * checker knows the local holds, or `TSL-E314` where it knows none. Every accepted function is evaluated in the real compiler
 * against a fresh Node run (this process imports the fixture). */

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

/** What each refusal says, by the name the last test gives it. */
const REASONS = {
  unknown: "no single record with that field is known here",
  aliased: "rebinds only the root name",
  "handed out": "in a finally block after `return` moved it out",
}

const extracted = () => extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })

async function fixture(): Promise<Emitted> {
  const { program, outcomes } = await extracted()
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
      expect(outcome.status).not.toBe(0)
      expect(outcome.output).toContain("did not evaluate to `true`")
    }
  })

  it("a write with no known variant, of no field of the record, or that another name may see is refused at its place", { timeout: 900000 }, async () => {
    const { program, outcomes } = await extracted()
    const answersOf = (rel: string): Record<string, readonly unknown[]> => {
      const lines = readFileSync(join(REPO, rel), "utf8").split("\n")
      const messages = new Map(program.diagnostics.filter((d) => d.span.file === rel).map((d) => [d.span.line, d.message]))
      return Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`)).map((o) => {
        const name = o.decl.slice(o.decl.indexOf("#") + 1)
        const found = messages.get(lines.findIndex((l) => new RegExp(`^export (?:function|const) ${name}\\b`).test(l)) + 1)
        return [name, [o.codes.join(), Object.entries(REASONS).find(([, text]) => found?.includes(text) === true)?.[0] ?? found]]
      }))
    }
    const all = (names: readonly string[], why: string, code = "TSL-E314") => Object.fromEntries(names.map((name) => [name, [code, why]]))
    expect(answersOf(`${DIR}/refused.ts`)).toEqual({
      ...all(["sharedUnknown", "sharedByKey", "sharedByCast", "severalLeft", "sharedInLambda", "SHARED_IN_CONSTANT"], "unknown"),
      ...all(["handedOut", "handedOutRecord"], "handed out", "TSL-E300"),
      ...all(["aliased", "closure", "reassigned", "fixed", "parameter", "nested"], "aliased"),
    })
    expect(answersOf(`${DIR}/no-field.ts`)).toEqual(all(["noField", "noFieldOfVariant"], "unknown"))
    // Every write the emission does not carry is counted, and the first is named.
    expect(program.diagnostics.find((d) => d.message.includes(`\`s.n\` is assigned in place`) && d.message.includes("(and 1 more in this declaration)"))).toBeDefined()
  })

  it("the test-only extraction that keeps what is refused keeps these writes, in place", { timeout: 900000 }, async () => {
    const keep = (file: string) => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: REPO, keepReceiverMutation: true, reportOwnershipOnly: true, onlyModule: `${DIR}/${file}` })
    const writes = async (file: string, name: string) => {
      const { program } = await keep(file)
      return program.modules.flatMap((m) => m.functions).find((f) => f.name === name)?.body.flatMap((s) => (s.k === "assign" ? [s.target.k] : []))
    }
    expect(await writes("input.ts", "own")).toEqual(["field"])
    expect(await writes("refused.ts", "sharedUnknown")).toEqual(["field"])
  })
})
