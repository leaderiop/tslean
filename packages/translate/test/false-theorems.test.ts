import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { onDemand } from "../../../tests/support/asked-rows.ts"
import { THEOREMS } from "./fixtures/false-theorems/theorems.ts"
import type { Theorem } from "./fixtures/false-theorems/theorems.ts"
import { prove, theoremFault, wrongTheorems } from "./support/false-theorems.ts"
import type { Case, TheoremRow } from "./support/false-theorems.ts"
import { REPO, provedNames } from "./support/lean-probe.ts"
import { callsOf, evaluate, inNode, translated } from "./support/unsound-programs.ts"
import type { Extracted, LeanOutcome, OutsideCall, Run } from "./support/unsound-programs.ts"

// T-P6-310 (KPI TSL-S2): the statements that Lean proved and Node contradicts, each with its proof, over the programs of
// T-P6-309. Each proof must break, for the reason that the program is refused, leaves the model or does what Node does now. One
// that still holds is excused only while the unsound suite lists its program under an open task, in the one list of both.
const DIR = "packages/translate/test/fixtures/false-theorems"
const UNSOUND = "packages/translate/test/fixtures/unsound-programs"
const EXPECTED = JSON.parse(readFileSync(join(REPO, UNSOUND, "expected-failures.json"), "utf8")) as Record<string, readonly string[]>

/** The 25 statements that `ts-lean verify` accepted on 2026-12-26, and `map_extra`, which Lean alone did. */
const STUDY = [
  "tuple_length", "tuple_element", "tuple_undefined", "tag_predicate", "tag_asserts", "tag_satisfies", "void_result", "callback_write",
  "await_param", "await_module_object", "await_narrowing", "own_undefined", "array_from", "array_from_every", "exported_object", "map_extra",
  "toFixed", "toString", "join", "json_fraction", "locale_zero", "json_order", "json_indent_order", "keys_order", "function_text", "frozen",
]

/** Statements about a function that answers 0, tried beside the others: what the prover says of a proof that does not hold. */
const PROBES: readonly Case[] = [
  { id: "true_in_node", says: 0, proof: "rfl", name: "readZero" },
  { id: "wrong_proof", says: 1, proof: "rfl", name: "readZero" },
  { id: "no_proof", says: 1, proof: "by sorry", name: "readZero" },
  { id: "no_lean", says: 0, proof: "by exact no_such_lemma", name: "readZero" },
  { id: "no_function", says: 0, proof: "rfl", name: "noSuchFunction" },
].map(({ id, says, proof, name }) => {
  const zero = { k: "ok", value: { k: "int", digits: "0" } } as const
  return {
    theorem: { id: `probe_${id}`, program: "", claim: `$r = some (.ok (.int ${says}))`, proof, control: { name: "readZero" } },
    file: "controls.ts",
    name,
    program: { key: id, node: zero, together: { k: "answer", answer: zero }, excused: false },
    control: zero,
  }
})

type Functions = Readonly<Record<string, (...given: readonly unknown[]) => unknown>>

/** The program of a theorem, run by Node. */
async function runOf(extracted: Extracted, key: string, calls: readonly OutsideCall[]): Promise<{ readonly run: Run; readonly excused: boolean }> {
  const [, file, name, called] = /^(.+)#(\w+)( called)?$/.exec(key)!
  const call = called === undefined ? undefined : calls.find((c) => c.file === file && c.name === name)
  if (called !== undefined && call === undefined) throw new Error(`outside/callers.ts has no call of ${key}`)
  const node = await (call?.node() ?? inNode<Functions>(`${UNSOUND}/src/${file}`, (module) => module[name!]!()))
  return {
    run: { ...call, key, file: file!, name: name!, node },
    excused: call?.breaks !== undefined && extracted.assumes(file!, call.breaks.assumption, call.breaks.says),
  }
}

const caseOf = async (theorem: Theorem, { run, excused }: Awaited<ReturnType<typeof runOf>>, together: LeanOutcome): Promise<Case> => ({
  theorem,
  file: run.file,
  name: run.name,
  program: { key: run.key, node: run.node, together, excused },
  control: await inNode<Functions>(`${DIR}/src/controls.ts`, (controls) => controls[theorem.control.name]!(...(theorem.control.given ?? []))),
})

/** The first row that asks waits for Node and for Lean. */
const LONG = 900_000

const proved = onDemand(async (): Promise<{ readonly rows: readonly TheoremRow[]; readonly probes: readonly TheoremRow[] }> => {
  const extracted = await translated(join(DIR, "tsconfig.json"), REPO)
  const calls = await callsOf(`${UNSOUND}/outside/callers.ts`)
  const runs = await Promise.all(THEOREMS.map((t) => runOf(extracted, t.program, calls)))
  const lean = await evaluate(extracted, runs.map((r) => r.run), "FalseTheoremPrograms")
  const all = await prove(extracted, [...(await Promise.all(THEOREMS.map((t, i) => caseOf(t, runs[i]!, lean.get(t.program)!)))), ...PROBES])
  return { rows: all.slice(0, THEOREMS.length), probes: all.slice(THEOREMS.length) }
})

describe("the false statements that Lean proved", () => {
  it("no proof holds any more, or the open task of its program is listed", async () => {
    const { rows } = await proved()
    const { unlisted } = wrongTheorems(rows, EXPECTED)
    expect(unlisted).toEqual([])
  }, LONG)

  it("a listed program has its false theorem still", async () => {
    const { rows } = await proved()
    const { passing } = wrongTheorems(rows, EXPECTED)
    expect(passing, `remove these from ${UNSOUND}/expected-failures.json`).toEqual([])
  }, LONG)

  it("without the list, each program that is wrong today fails with its theorem", async () => {
    const { rows } = await proved()
    const listed = new Set(Object.values(EXPECTED).flat())
    const wrong = THEOREMS.filter((t) => listed.has(t.program)).map((t) => `${t.id} (${t.program}): the false theorem is proved`)
    expect(wrongTheorems(rows, {}).unlisted.map((r) => r.slice(0, r.indexOf(". Node:")))).toEqual(wrong)
  }, LONG)

  it("each statement has a name of its own, and all 26 of the study are here", () => {
    expect(new Set(THEOREMS.map((t) => t.id)).size).toBe(THEOREMS.length)
    expect(THEOREMS.map((t) => t.id)).toEqual(expect.arrayContaining(STUDY))
    expect(STUDY.length).toBe(26)
  })
})

describe("the prover", () => {
  it("a proof that holds, one that does not, one that is left out, one that is no Lean, and a function that is not there", async () => {
    const { probes } = await proved()
    expect(probes.map((p) => [p.program.key, p.theorem, p.control, p.claimIsFalse, p.controlIsTrue])).toEqual([
      ["true_in_node", "proved", "proved", false, true],
      ["wrong_proof", "not proved", "not proved", true, false],
      ["no_proof", "not proved", "not proved", true, false],
      ["no_lean", "not proved", "not proved", false, true],
      ["no_function", "refused", "proved", false, true],
    ])
  }, LONG)

  it("a proof counts when it needs the standard axioms at most", () => {
    const output = ["p.lean:1:0: info: 'a' does not depend on any axioms", "'b' depends on axioms: [propext,", " Classical.choice,", " Quot.sound]", "'c' depends on axioms: [propext, sorryAx]", "'d' depends on axioms: [c._native.native_decide.ax_1]", "error: unknown constant 'e'"].join("\n")
    expect([...provedNames(output)]).toEqual(["a", "b"])
  })
})

describe("the judge", () => {
  const int = (n: number) => ({ k: "ok", value: { k: "int", digits: String(n) } }) as const
  const answer = (n: number): LeanOutcome => ({ k: "answer", answer: int(n) })
  const fault = { k: "fail", reason: "nonIntegral" } as const
  const program = { key: "p", node: int(1), together: answer(2), excused: false }
  const row: TheoremRow = { id: "t", program, theorem: "proved", control: "proved", claimIsFalse: true, controlIsTrue: true }
  const now = (together: LeanOutcome, theorem: TheoremRow["theorem"], excused = false): TheoremRow => ({ ...row, theorem, program: { ...program, together, excused } })

  it("a proof that holds is a fault, whatever the program is worth, unless the model says nothing", () => {
    expect(theoremFault(row)).toBe("the false theorem is proved")
    expect(theoremFault(now(answer(1), "proved"))).toBe("the false theorem is proved")
    expect(theoremFault(now({ k: "open", answers: [fault, int(2)] }, "proved"))).toBe("the false theorem is proved")
    expect(theoremFault(now({ k: "refused", code: "TSL-E313" }, "refused"))).toBeUndefined()
    expect(theoremFault(now({ k: "answer", answer: fault }, "proved"))).toBeUndefined()
    expect(theoremFault(now({ k: "open", answers: [fault, fault] }, "proved"))).toBeUndefined()
    expect(theoremFault(now(answer(2), "proved", true))).toBeUndefined()
  })

  it("a proof that breaks is right only where the program does, or may do, what Node does", () => {
    expect(theoremFault(now(answer(1), "not proved"))).toBeUndefined()
    expect(theoremFault(now({ k: "open", answers: [int(2), int(1)] }, "not proved"))).toBeUndefined()
    expect(theoremFault(now(answer(2), "not proved"))).toBe("the proof broke and the program is still wrong")
    expect(theoremFault(now({ k: "open", answers: [int(2)] }, "not proved"))).toBe("the proof broke and the program is still wrong")
    expect(theoremFault(now({ k: "rejected" }, "not proved"))).toBe("the proof broke and the program is still wrong")
    expect(theoremFault(now(answer(2), "not proved", true))).toBeUndefined()
    expect(theoremFault(now({ k: "rejected" }, "not proved", true))).toBe("the proof broke and the program is still wrong")
  })

  it("the control is proved, except where both programs are refused", () => {
    const refused = now({ k: "refused", code: "TSL-E313" }, "refused")
    expect(theoremFault({ ...now(answer(1), "not proved"), control: "not proved" })).toBe("the control is not proved")
    expect(theoremFault({ ...refused, control: "not proved" })).toBe("the control is not proved")
    expect(theoremFault({ ...now(answer(1), "not proved"), control: "refused" })).toBe("the control is refused")
    expect(theoremFault({ ...refused, control: "refused" })).toBeUndefined()
  })

  it("Node decides both claims", () => {
    expect(theoremFault({ ...now(answer(1), "not proved"), claimIsFalse: false })).toBe("the claim is not false in Node")
    expect(theoremFault({ ...now(answer(1), "not proved"), controlIsTrue: false })).toBe("the control is not true in Node")
  })

  it("the list excuses a theorem that is proved, and nothing else", () => {
    const list = { T: ["p"] }
    const right = now(answer(1), "not proved")
    expect(wrongTheorems([row], list)).toEqual({ unlisted: [], passing: [] })
    expect(wrongTheorems([row], {}).unlisted).toEqual(["t (p): the false theorem is proved. Node: {\"int\":\"1\"}. Lean: {\"int\":\"2\"}"])
    expect(wrongTheorems([right], list)).toEqual({ unlisted: [], passing: ["t (p)"] })
    expect(wrongTheorems([right], {})).toEqual({ unlisted: [], passing: [] })
    for (const other of [now(answer(2), "not proved"), { ...row, control: "not proved" }, { ...row, controlIsTrue: false }] as const) expect(wrongTheorems([other], list).unlisted).toHaveLength(1)
  })
})
