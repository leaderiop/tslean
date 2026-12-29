import { spawnSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { onDemand } from "../../../tests/support/asked-rows.ts"
import { extractTypeValid } from "../../front/src/extract.ts"
import { REPO } from "./support/lean-probe.ts"
import { probeKey } from "./support/lean-probe-cache.ts"
import { aloneFile, answeredExternals, callsOf, evaluate, exportedFunctions, inNode, judge, leanText, load, reachOf, readSuite, recordAnswers, refusedBeside, sliceOf, statementsOf, translated, verdictOf, wrongRows, writeAlone } from "./support/unsound-programs.ts"
import type { Extracted, LeanOutcome, NodeOutcome, OutsideCall, Row, Run, Suite } from "./support/unsound-programs.ts"

// T-P6-309 (KPI TSL-S2): the programs whose TypeScript type says something false. Each one is refused, leaves the model, or
// gives Node's value, on every commit. `fixtures/README.md` says where they come from. No program is excused here: one whose
// task is open is in `expected-failures.json` under that task, and must fail until the task is done
// (`tests/unsound-programs-open-tasks.test.ts` holds that against the plan, which no test of a package reads).
const DIR = "packages/translate/test/fixtures/unsound-programs"
/** The programs that hand on a member under a key nobody knows. Such a read refuses the module state of the whole program (T-P6-461), so the
 * functions of the others would not be judged beside it. */
const ANY_CODE = `${DIR}-any-code`
/** `t468.ts` writes under such a key, so it can change any built-in (T-P6-490). It is a program of its own: beside it no other would be judged. */
const ANY_KEY = `${DIR}-any-key`
/** Other modules import it, so it is there whole for each function that runs alone. */
const SHARED = "lib.ts"

const EXPECTED = JSON.parse(readFileSync(join(REPO, DIR, "expected-failures.json"), "utf8")) as Record<string, readonly string[]>
/** The programs that are refused beside the refused code that can write their class, and give Node's value alone (T-P6-321). `h18a2` calls a
 * member of an object that it says is a `C2`, and `r20m5` one of what a list holds, so each can run any function of the program on the
 * class; the functions of `t449.ts`, which are refused, write any object they are given. `t468.ts` puts a member on a prototype in two
 * lines, and alone each reader is without them. */
const REFUSED_BESIDE = { "h18.ts#h18b": "function h18a2", "r1.ts#r18b": "function r20m5", "r1.ts#r18k": "function r20m5", "r1.ts#r18s": "function r20m5", "t468.ts#t468listed": "t468.ts:9", "t468.ts#t468own": "t468.ts:5" }
const suite = readSuite(DIR)
/** The suites that are judged apart, each a program. */
const apart = [[readSuite(ANY_CODE), "UnsoundAnyCode"], [readSuite(ANY_KEY), "UnsoundAnyKey"]] as const

/** A run that Node has still to do. */
type Program = Omit<Run, "node"> & Pick<OutsideCall, "breaks" | "node">

/** Every function that an accepted run reaches. */
const run = new Set<string>()
/** What Lean is asked about the programs of each suite together. */
const asked: ReturnType<typeof leanText>[] = []

/** Each exported function that takes nothing. A module that throws while it loads throws at each of its functions. */
async function closedPrograms(suite: Suite): Promise<readonly Program[]> {
  const closed: Program[] = []
  for (const [file, statements] of suite.files) {
    const path = `${suite.dir}/src/${file}`
    const module = await load<Record<string, unknown>>(path).catch(() => undefined)
    for (const name of exportedFunctions(statements)) {
      const f = module === undefined ? () => undefined : module[name]
      if (typeof f !== "function") throw new Error(`${file}#${name} is no function`)
      if (f.length === 0) closed.push({ key: `${file}#${name}`, file, name, node: () => inNode<Record<string, () => unknown>>(path, (m) => m[name]!()) })
    }
  }
  return closed
}

const codeOf = (outcome: LeanOutcome): string | undefined => (outcome.k === "refused" ? outcome.code : undefined)
const ranByNode = (all: readonly Program[]) => Promise.all(all.map(async (p) => ({ ...p, node: await p.node() })))

/** The rows of one suite: its programs together, and each closed one alone. */
async function judged(suite: Suite, extracted: Extracted, closed: readonly Program[], called: readonly Program[], name: string): Promise<readonly Row[]> {
  const runs = await ranByNode([...closed, ...called])
  const accepted = runs.filter((r) => extracted.declaration(r.file, r.name) !== undefined).flatMap((r) => [...reachOf(suite, r.file, r.name)])
  for (const id of accepted) run.add(id)
  asked.push(leanText(extracted, runs.filter((r) => extracted.declaration(r.file, r.name) !== undefined)))
  const together = await evaluate(extracted, runs, `${name}Together`)
  const project = writeAlone(suite, [SHARED])
  let alone: Awaited<ReturnType<typeof evaluate>>
  try {
    const each = await translated(join(project.root, "tsconfig.json"), project.root)
    alone = await evaluate(each, runs.slice(0, closed.length).filter((r) => r.file !== SHARED).map((r) => ({ ...r, file: aloneFile(r.file, r.name) })), `${name}Alone`)
  } finally {
    project.remove()
  }
  return runs.map((r) => ({
    key: r.key,
    node: r.node,
    together: together.get(r.key)!,
    alone: alone.get(r.key),
    writer: [...reachOf(suite, r.file, r.name)].map((id) => extracted.writerOf(...(id.split("#") as [string, string]))).find((w) => w !== undefined && w.code === codeOf(together.get(r.key)!)),
    excused: r.breaks !== undefined && extracted.assumes(r.file, r.breaks.assumption, r.breaks.says),
  }))
}

/** The first row that asks waits for Node and for Lean. */
const LONG = 900_000

const extractedOnce = onDemand(() => translated(join(DIR, "tsconfig.json"), REPO))

const judgedOnce = onDemand(async () => {
  const closed = await closedPrograms(suite)
  const called = await callsOf(`${DIR}/outside/callers.ts`)
  const closedApart = await Promise.all(apart.map(([suite]) => closedPrograms(suite)))
  const programs = [...closed, ...called, ...closedApart.flat()]
  expect(new Set(programs.map((r) => r.key)).size).toBe(programs.length)
  const extracted = await extractedOnce()
  const extractedApart = await Promise.all(apart.map(async ([suite]) => [suite, await translated(join(suite.dir, "tsconfig.json"), REPO)] as const))
  const judgedApart: (readonly Row[])[] = []
  for (const [i, [suite, name]] of apart.entries()) judgedApart.push(await judged(suite, extractedApart[i]![1], closedApart[i]!, [], name))
  const rows: readonly Row[] = [...(await judged(suite, extracted, closed, called, "Unsound")), ...judgedApart.flat()]
  return { programs, extracted, extractedApart, rows }
})

describe("the programs whose type says something false", () => {
  it("each is refused, leaves the model, or gives Node's value, alone and with the others, or its open task is listed", async () => {
    const { rows } = await judgedOnce()
    const { unlisted } = wrongRows(rows, EXPECTED)
    expect(unlisted).toEqual([])
  }, LONG)

  it("a listed program that is right is taken off the list", async () => {
    const { rows } = await judgedOnce()
    const { passing } = wrongRows(rows, EXPECTED)
    expect(passing, `remove these from ${DIR}/expected-failures.json`).toEqual([])
  }, LONG)

  it("a program that is refused beside its writer, and gives Node's value alone, is listed with that writer, and no other is", async () => {
    const { rows } = await judgedOnce()
    const beside = rows.flatMap((r) => (refusedBeside(r) === undefined ? [] : [[r.key, refusedBeside(r)]]))
    expect(Object.fromEntries(beside)).toEqual(REFUSED_BESIDE)
  }, LONG)

  it("the answers of Lean are kept while neither the emitted text nor the library changes (T-P6-531)", async () => {
    await judgedOnce()
    expect(asked.length).toBe(1 + apart.length)
    for (const each of asked) {
      const kept = probeKey({ ...each, workspace: REPO, name: "", buildTargets: ["TsLean"], buildTimeoutMs: 1, runTimeoutMs: 1, version: "Lean (version 0)" }, {})
      expect(kept, "a word in the emitted text gives up the key: Lean would read every program again in each check").toHaveProperty("key")
    }
  }, LONG)

  it("a program that changes a built-in is a project of its own, where every reader of it is refused", async () => {
    const { program, outcomes } = await extractTypeValid(join(ANY_KEY, "tsconfig.json"), { repoRoot: REPO })
    const files = readdirSync(join(REPO, ANY_KEY, "src")).filter((file) => file.endsWith(".ts"))
    const exported = files.flatMap((file) => exportedFunctions(statementsOf(readFileSync(join(REPO, ANY_KEY, "src", file), "utf8"), file)).map((name) => `v:${ANY_KEY}/src/${file}#${name}`))
    expect(exported.length).toBeGreaterThan(0)
    expect(exported.filter((decl) => outcomes.find((o) => o.decl === decl)?.status !== "refused")).toEqual([])
    expect(program.diagnostics.filter((d) => d.code === "TSL-E244" && / changes it$/.test(d.message)).length).toBeGreaterThanOrEqual(exported.length)
  })

  it("each program has a run of its own beside the run with the others", async () => {
    const { rows } = await judgedOnce()
    const closed = rows.filter((r) => !r.key.endsWith(" called") && !r.key.startsWith(`${SHARED}#`))
    expect(closed.length).toBeGreaterThan(400)
    expect(closed.filter((r) => r.alone === undefined || r.alone === r.together).map((r) => r.key)).toEqual([])
  }, LONG)

  it("each program and each caller gives the same answer when all of them run again, in the other order", async () => {
    const { programs, rows } = await judgedOnce()
    const again = await ranByNode([...programs].reverse())
    expect(again.reverse().map((r) => [r.key, r.node])).toEqual(rows.map((r) => [r.key, r.node]))
  }, LONG)

  it("a run does not start from what a direct import of the module left", async () => {
    type Z1 = { readonly leak: () => { v: number } }
    ;(await load<Z1>(`${DIR}/src/z1.ts`)).leak().v = 5
    expect(await inNode<Z1>(`${DIR}/src/z1.ts`, (m) => m.leak().v)).toEqual({ k: "ok", value: { k: "int", digits: "0" } })
  })

  it("each function of a module that throws while it loads is a run that throws", async () => {
    const { rows } = await judgedOnce()
    const names = exportedFunctions(suite.files.get("h15b.ts")!)
    expect(names.length).toBeGreaterThan(0)
    expect(rows.filter((r) => r.key.startsWith("h15b.ts#")).map((r) => [r.key, r.node])).toEqual(names.map((n) => [`h15b.ts#${n}`, expect.objectContaining({ k: "threw", name: "ReferenceError" })]))
  }, LONG)

  it("a run whose outcome is no value of the model is an error, and the runs after it take place", async () => {
    type Z1 = { readonly leak: () => { v: number } }
    const write = (m: Z1): number => ++m.leak().v
    const runs = [inNode<Z1>(`${DIR}/src/z1.ts`, write), inNode<Z1>(`${DIR}/src/z1.ts`, () => { throw write }), inNode<Z1>(`${DIR}/src/z1.ts`, write)]
    const one = { status: "fulfilled", value: { k: "ok", value: { k: "int", digits: "1" } } }
    expect(await Promise.allSettled(runs)).toEqual([one, { status: "rejected", reason: expect.any(Error) }, one])
  })

  it("every exported function that is accepted is run", async () => {
    const { extracted, extractedApart } = await judgedOnce()
    const accepted = (from: Suite, by: Extracted) => [...from.files].flatMap(([file, statements]) => exportedFunctions(statements).filter((name) => by.declaration(file, name) !== undefined).map((name) => `${file}#${name}`))
    const missing = [...accepted(suite, extracted), ...extractedApart.flatMap(([from, by]) => accepted(from, by))].filter((id) => !run.has(id))
    expect(missing, "add a call to outside/callers.ts").toEqual([])
  }, LONG)

  it("the callers outside the project are type-valid", () => {
    const { status, stdout } = spawnSync(join(REPO, "node_modules/.bin/tsc"), ["--noEmit", "-p", join(DIR, "outside")], { cwd: REPO, encoding: "utf8" })
    expect({ status, stdout }).toEqual({ status: 0, stdout: "" })
  })
})

describe("the judge", () => {
  const int = (n: number): NodeOutcome => ({ k: "ok", value: { k: "int", digits: String(n) } })
  const lean = (n: number) => ({ k: "ok", value: { k: "int", digits: String(n) } }) as const
  const threw = (v: string): NodeOutcome => ({ k: "threw", name: "string", value: { k: "str", value: v } })

  it("a wrong value, a throw that Lean does not have, and Lean that does not compile are faults", () => {
    expect(judge(int(1), { k: "answer", answer: lean(1) })).toBeUndefined()
    expect(judge(int(1), { k: "answer", answer: lean(2) })).toBe("wrong value")
    expect(judge(threw("x"), { k: "answer", answer: lean(1) })).toBe("wrong value")
    expect(judge(threw("x"), { k: "answer", answer: { k: "ok", value: { k: "str", value: "x" } } })).toBe("wrong value")
    expect(judge(int(1), { k: "answer", answer: { k: "throw", value: { k: "int", digits: "1" } } })).toBe("wrong value")
    expect(judge(threw("x"), { k: "answer", answer: { k: "throw", value: { k: "str", value: "x" } } })).toBeUndefined()
    expect(judge(int(1), { k: "answer", answer: { k: "fail", reason: "modelIncompleteness" } })).toBeUndefined()
    expect(judge(int(1), { k: "refused", code: "TSL-E313" })).toBeUndefined()
    expect(judge(int(1), { k: "rejected" })).toBe("rejected by Lean")
    expect(() => judge(int(1), { k: "answer", answer: { k: "error", detail: "arity" } as never })).toThrow("did not take place")
  })

  it("a program with an external is right when some answer of the external gives Node's value", () => {
    expect(judge(int(1), { k: "open", answers: [lean(2), lean(1)] })).toBeUndefined()
    expect(judge(int(1), { k: "open", answers: [lean(2), lean(3)] })).toBe("false statement")
    const fault = { k: "fail", reason: "modelIncompleteness" } as const
    expect(judge(int(1), { k: "open", answers: [fault, fault] })).toBeUndefined()
    expect(judge(int(1), { k: "open", answers: [fault, lean(2)] })).toBe("false statement")
  })

  it("a record that an external gives is answered by its fields: one call cannot give two records, so a statement that needs them is false", async () => {
    const extracted = await extractedOnce()
    const row = (name: string, node: NodeOutcome) => ({ key: `h27.ts#${name} ${JSON.stringify(node)}`, file: "h27.ts", name, node })
    const bool = (value: boolean): NodeOutcome => ({ k: "ok", value: { k: "bool", value } })
    const said = [[row("h27a2", int(2)), undefined], [row("h27a2", { k: "ok", value: { k: "str", value: "2" } }), "false statement"], [row("h27same", bool(true)), undefined], [row("h27same", bool(false)), "false statement"], [row("h27own", int(34)), undefined]] as const
    const outcomes = await evaluate(extracted, said.map(([run]) => run), "UnsoundRecords")
    expect(said.map(([{ key, node }]) => [key, judge(node, outcomes.get(key)!)])).toEqual(said.map(([{ key }, verdict]) => [key, verdict]))
    // `h27own` needs two fields with two values: only the record that the external was given has them, so that one is an answer too. It can throw, which
    // takes the one choice that raises out of the question.
    // The judge had an answer to look at, not a fault of the model alone.
    expect(outcomes.get(said[3][0].key)).toMatchObject({ k: "open", answers: expect.arrayContaining([bool(true)]) })
  }, LONG)

  it("the answer for a record has an answer for each field, and only where fields are asked for", () => {
    const text = "structure Shape_a where\n  a : TsLean.JsNum\n  «0» : (List TsLean.JsString)\n  deriving Repr, BEq\n\ninductive Sum where\n  | a (v : TsLean.JsNum)\n"
    expect(recordAnswers(text)).toBe('instance : Answer TsLeanCorpus.Shapes.Shape_a := ⟨fun c t => if c.fields then do return { a := (← Answer.make c (t ++ " a")), «0» := (← Answer.make c (t ++ " «0»")) } else none⟩')
  })

  it("a changed program that gives another value than Lean is a fault, in the row of a real run", async () => {
    const { rows } = await judgedOnce()
    const right = rows.find((r) => r.together.k === "answer" && r.together.answer.k === "ok" && r.node.k === "ok" && r.node.value.k === "int" && verdictOf(r) === undefined)!
    expect(wrongRows([{ ...right, node: int(987654) }], {}).unlisted).toEqual([expect.stringContaining(right.key)])
  }, LONG)

  it("a function that is refused, or answers, only when it is alone is a fault", () => {
    const row = { key: "k", node: int(1), together: { k: "answer", answer: lean(1) }, alone: { k: "answer", answer: lean(1) }, excused: false } as const
    expect(verdictOf(row)).toBeUndefined()
    expect(verdictOf({ ...row, alone: { k: "refused", code: "TSL-E313" } })).toBe("another outcome alone")
    expect(verdictOf({ ...row, together: { k: "refused", code: "TSL-E217" }, alone: { k: "refused", code: "TSL-E313" } })).toBe("another outcome alone")
    expect(verdictOf({ ...row, together: { k: "answer", answer: { k: "fail", reason: "unsupported" } }, alone: { k: "answer", answer: { k: "fail", reason: "nonIntegral" } } })).toBe("another outcome alone")
    expect(verdictOf({ ...row, alone: { k: "answer", answer: lean(2) } })).toBe("wrong value")
    expect(verdictOf({ ...row, together: { k: "answer", answer: lean(2) } })).toBe("wrong value")
  })

  it("only a refusal beside a writer that is named, of a program that gives Node's value alone, is an outcome of its own", () => {
    const row = { key: "k", node: int(1), together: { k: "refused", code: "TSL-E217" }, alone: { k: "answer", answer: lean(1) }, writer: { by: "function w", code: "TSL-E217" }, excused: false } as const
    expect(refusedBeside(row)).toBe("function w")
    expect(wrongRows([row], {}).unlisted).toEqual([])
    expect(refusedBeside({ ...row, alone: { k: "open", answers: [lean(2), lean(1)] } })).toBe("function w")
    // A changed built-in refuses its readers themselves, a module state the functions that read it.
    expect(refusedBeside({ ...row, together: { k: "refused", code: "TSL-E244" }, writer: { by: "t.ts:6", code: "TSL-E244" } })).toBe("t.ts:6")
    const others: readonly Row[] = [
      { ...row, writer: undefined },
      { ...row, writer: { by: "t.ts:6", code: "TSL-E244" } },
      { ...row, together: { k: "refused", code: "TSL-E244" } },
      { ...row, together: { k: "answer", answer: { k: "fail", reason: "unsupported" } } },
      { ...row, alone: { k: "refused", code: "TSL-E313" } },
      { ...row, alone: { k: "answer", answer: { k: "fail", reason: "unsupported" } } },
      { ...row, alone: { k: "answer", answer: lean(2) } },
      { ...row, alone: { k: "open", answers: [lean(2)] } },
    ]
    for (const other of others) expect([refusedBeside(other), wrongRows([other], {}).unlisted.length]).toEqual([undefined, 1])
    // The writer is gone and the refusal stays, or the other way round: no such outcome, and the list above is wrong.
    expect(refusedBeside({ ...row, alone: row.together })).toBeUndefined()
    expect(refusedBeside({ ...row, together: row.alone })).toBeUndefined()
  })

  it("a recorded assumption that the caller breaks excuses a value, and not Lean that does not compile", async () => {
    const extracted = await extractedOnce()
    const row = { key: "k", node: int(1), together: { k: "answer", answer: lean(2) }, alone: undefined, excused: true } as const
    expect(verdictOf(row)).toBeUndefined()
    expect(verdictOf({ ...row, excused: false })).toBe("wrong value")
    expect(verdictOf({ ...row, together: { k: "rejected" } })).toBe("rejected by Lean")
    expect(extracted.assumes("r6.ts", "a:function-input.g1.", /state it keeps/)).toBe(true)
    expect(extracted.assumes("r6.ts", "a:function-input.g1.", /never said/)).toBe(false)
    expect(extracted.assumes("r8.ts", "a:function-input.g1.", /state it keeps/)).toBe(false)
  }, LONG)

  it("the list: a fault that is not on it, a right program that is, a name no program has, and a name listed twice", () => {
    const row = { key: "a", node: int(1), together: { k: "answer", answer: lean(2) }, alone: undefined, excused: false } as const
    expect(wrongRows([row], { T: ["a"] })).toEqual({ unlisted: [], passing: [] })
    expect(wrongRows([{ ...row, node: int(2) }], { T: ["a"] })).toEqual({ unlisted: [], passing: ["T: a"] })
    expect(wrongRows([row], { T: ["a", "b"] })).toEqual({ unlisted: [], passing: ["T: b"] })
    expect(() => wrongRows([row], { T: ["a"], U: ["a"] })).toThrow("listed twice")
  })

  it("the answer of an external may depend on its name and on each operand, and no external keeps its `opaque`", () => {
    expect(answeredExternals("opaque ext_f {ε : Type} {α0 : Type} (p0 : α0) (p1 : TsLean.JsNum) : TsLean.JsResult ε α0")).toBe(
      'def ext_f {ε : Type} {α0 : Type} (p0 : α0) (p1 : TsLean.JsNum) [UnsoundPrograms.Raise ε] [UnsoundPrograms.Tell α0] [UnsoundPrograms.Answer α0] : TsLean.JsResult ε α0 := UnsoundPrograms.answer (some p0) ["ext_f", UnsoundPrograms.Tell.tell p0, UnsoundPrograms.Tell.tell p1]',
    )
    expect(() => answeredExternals("opaque ext_f : TsLean.JsNum")).toThrow("an external of another form")
  })

  it("the check step runs this file and passes its exit code on", async () => {
    const step = (await import(pathToFileURL(join(REPO, "scripts/check-steps/89-unsound-programs.mjs")).href)) as { readonly run: (o: { readonly spawn: (node: string, argv: readonly string[]) => object }) => number }
    const argv: string[] = []
    expect(step.run({ spawn: (_node, a) => (argv.push(...a), { status: 1 }) })).toBe(1)
    expect(argv.at(-1)).toBe("packages/translate/test/unsound-programs.test.ts")
    expect(step.run({ spawn: () => ({ status: 0 }) })).toBe(0)
    expect(step.run({ spawn: () => ({ status: null }) })).toBe(1)
    expect(() => step.run({ spawn: () => ({ error: new Error("no vitest") }) })).toThrow("no vitest")
  })
})

describe("a function alone", () => {
  it("takes the statements it needs, and the data of the module with every statement that names it", () => {
    const module = statementsOf(['import { tick } from "./lib.ts"', "interface A {", "  readonly v: number", "}", "const st = { v: 0 }", "export function read(): number { return st.v }", "export function write(): void { st.v = 1 }", "export const five = (): number => 5", "export function other(a: A): number { return five() + a.v }"].join("\n"), "m.ts")
    const names = (name: string): readonly string[] => sliceOf(module, name).flatMap((s) => s.names)
    expect(names("read")).toEqual(["st", "read", "write"])
    expect(names("five")).toEqual(["five"])
    expect(names("other")).toEqual(["A", "five", "other"])
    expect(exportedFunctions(module)).toEqual(["read", "write", "five", "other"])
  })

  it("reaches what its statements name, through the imports they use, and nothing else", () => {
    const files = new Map([
      ["lib.ts", statementsOf(["const step = 1", "export function tick(): number { return step }", "export function idle(): number { return 0 }"].join("\n"), "lib.ts")],
      ["m.ts", statementsOf(['import { tick, idle } from "./lib.ts"', "export function f(): number { return tick() }", "export function g(): number { return f() }", "export function other(): number { return idle() }"].join("\n"), "m.ts")],
    ])
    expect([...reachOf({ dir: "", root: "", files }, "m.ts", "g")].sort()).toEqual(["lib.ts#step", "lib.ts#tick", "m.ts#f", "m.ts#g"])
  })

  it("a statement that would hide another one is refused", () => {
    expect(() => statementsOf("f()", "m.ts")).toThrow("not the start of a top-level statement")
    expect(() => statementsOf("const { a, b } = c", "m.ts")).toThrow("no declared name")
  })
})
