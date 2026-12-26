import { spawnSync } from "node:child_process"
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { Call } from "./fixtures/unsound-programs/outside/call.ts"
import { REPO } from "./support/lean-probe.ts"
import { aloneFile, evaluate, exportedFunctions, inNode, judge, reachOf, readSuite, sliceOf, statementsOf, translated, verdictOf, wrongRows, writeAlone } from "./support/unsound-programs.ts"
import type { Extracted, NodeOutcome, Row, Run } from "./support/unsound-programs.ts"

// T-P6-309 (KPI TSL-S2): the programs whose TypeScript type says something false. Each one is refused, leaves the model, or
// gives Node's value, on every commit. `fixtures/README.md` says where they come from. No program is excused here: one whose
// task is open is in `expected-failures.json` under that task, and must fail until the task is done.
const DIR = "packages/translate/test/fixtures/unsound-programs"
/** Other modules import it, so it is there whole for each function that runs alone. */
const SHARED = "lib.ts"

const EXPECTED = JSON.parse(readFileSync(join(REPO, DIR, "expected-failures.json"), "utf8")) as Record<string, readonly string[]>
const suite = readSuite(DIR)

let extracted: Extracted
let rows: readonly Row[]
/** Every function that an accepted run reaches. */
let run: ReadonlySet<string>

const load = (path: string): Promise<Record<string, unknown>> => import(pathToFileURL(join(REPO, DIR, path)).href) as Promise<Record<string, unknown>>

/** Each exported function that takes nothing, run by Node. A module that throws while it loads throws at each of its functions. */
async function closedRuns(): Promise<readonly Run[]> {
  const runs: Run[] = []
  for (const [file, statements] of suite.files) {
    const module = await load(`src/${file}`).catch((error: unknown) => ({ error }))
    for (const name of exportedFunctions(statements)) {
      const f = "error" in module ? () => { throw module.error } : (module as Record<string, unknown>)[name]
      if (typeof f !== "function") throw new Error(`${file}#${name} is no function`)
      if (f.length === 0) runs.push({ key: `${file}#${name}`, file, name, node: await inNode(() => f()) })
    }
  }
  return runs
}

beforeAll(async () => {
  const closed = await closedRuns()
  const { CALLS } = (await load("outside/callers.ts")) as { readonly CALLS: readonly Call[] }
  const calls = await Promise.all(CALLS.map(async (c) => ({ ...c, key: `${c.file}#${c.name} called`, node: await inNode(c.node) })))
  const runs: readonly (Run & Pick<Call, "breaks">)[] = [...closed, ...calls]
  expect(new Set(runs.map((r) => r.key)).size).toBe(runs.length)
  extracted = await translated(join(DIR, "tsconfig.json"), REPO)
  run = new Set(runs.filter((r) => extracted.declaration(r.file, r.name) !== undefined).flatMap((r) => [...reachOf(suite, r.file, r.name)]))
  const together = await evaluate(extracted, runs, "UnsoundTogether")
  const project = writeAlone(suite, [SHARED])
  let alone: Awaited<ReturnType<typeof evaluate>>
  try {
    const each = await translated(join(project.root, "tsconfig.json"), project.root)
    alone = await evaluate(each, closed.filter((r) => r.file !== SHARED).map((r) => ({ ...r, file: aloneFile(r.file, r.name) })), "UnsoundAlone")
  } finally {
    project.remove()
  }
  rows = runs.map((r) => ({
    key: r.key,
    node: r.node,
    together: together.get(r.key)!,
    alone: alone.get(r.key),
    excused: r.breaks !== undefined && extracted.assumes(r.file, r.breaks.assumption, r.breaks.says),
  }))
}, 900_000)

describe("the programs whose type says something false", () => {
  it("each is refused, leaves the model, or gives Node's value, alone and with the others, or its open task is listed", () => {
    const { unlisted } = wrongRows(rows, EXPECTED)
    expect(unlisted).toEqual([])
  })

  it("a listed program that is right is taken off the list", () => {
    const { passing } = wrongRows(rows, EXPECTED)
    expect(passing, `remove these from ${DIR}/expected-failures.json`).toEqual([])
  })

  it("the list names open tasks only", () => {
    const status = new Map<string, string>()
    const entries = (dir: string): readonly string[] => readdirSync(join(REPO, dir)).map((name) => `${dir}/${name}`)
    const phases = entries(".plan/phases").filter((phase) => entries(phase).includes(`${phase}/tasks`)).flatMap((phase) => entries(`${phase}/tasks`))
    for (const file of [...phases, ...entries(".tasks/epics").flatMap(entries)].filter((path) => /\/T-[^/]*\.md$/.test(path))) {
      const text = readFileSync(join(REPO, file), "utf8")
      status.set(/^id: "?([\w-]+)/m.exec(text)?.[1] ?? file, /^status: "?([\w-]+)/m.exec(text)?.[1] ?? "none")
    }
    expect(Object.keys(EXPECTED).filter((id) => !["todo", "claimed", "in-progress", "review", "blocked"].includes(status.get(id) ?? "unknown")), "tasks that are closed or do not exist").toEqual([])
  })

  it("every exported function that is accepted is run", () => {
    const missing = [...suite.files].flatMap(([file, statements]) => exportedFunctions(statements).filter((name) => extracted.declaration(file, name) !== undefined).map((name) => `${file}#${name}`)).filter((id) => !run.has(id))
    expect(missing, "add a call to outside/callers.ts").toEqual([])
  })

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
  })

  it("a changed program that gives another value than Lean is a fault, in the row of a real run", () => {
    const right = rows.find((r) => r.together.k === "answer" && r.together.answer.k === "ok" && r.node.k === "ok" && r.node.value.k === "int" && verdictOf(r) === undefined)!
    expect(wrongRows([{ ...right, node: int(987654) }], {}).unlisted).toEqual([expect.stringContaining(right.key)])
  })

  it("a function that is refused, or answers, only when it is alone is a fault", () => {
    const row = { key: "k", node: int(1), together: { k: "answer", answer: lean(1) }, alone: { k: "answer", answer: lean(1) }, excused: false } as const
    expect(verdictOf(row)).toBeUndefined()
    expect(verdictOf({ ...row, alone: { k: "refused", code: "TSL-E313" } })).toBe("another outcome alone")
    expect(verdictOf({ ...row, alone: { k: "answer", answer: lean(2) } })).toBe("wrong value")
    expect(verdictOf({ ...row, together: { k: "answer", answer: lean(2) } })).toBe("wrong value")
  })

  it("a recorded assumption that the caller breaks excuses a value, and not Lean that does not compile", () => {
    const row = { key: "k", node: int(1), together: { k: "answer", answer: lean(2) }, alone: undefined, excused: true } as const
    expect(verdictOf(row)).toBeUndefined()
    expect(verdictOf({ ...row, excused: false })).toBe("wrong value")
    expect(verdictOf({ ...row, together: { k: "rejected" } })).toBe("rejected by Lean")
    expect(extracted.assumes("r6.ts", "a:function-input.g1.", /state it keeps/)).toBe(true)
    expect(extracted.assumes("r6.ts", "a:function-input.g1.", /never said/)).toBe(false)
    expect(extracted.assumes("r8.ts", "a:function-input.g1.", /state it keeps/)).toBe(false)
  })

  it("the list: a fault that is not on it, a right program that is, a name no program has, and a name listed twice", () => {
    const row = { key: "a", node: int(1), together: { k: "answer", answer: lean(2) }, alone: undefined, excused: false } as const
    expect(wrongRows([row], { T: ["a"] })).toEqual({ unlisted: [], passing: [] })
    expect(wrongRows([{ ...row, node: int(2) }], { T: ["a"] })).toEqual({ unlisted: [], passing: ["T: a"] })
    expect(wrongRows([row], { T: ["a", "b"] })).toEqual({ unlisted: [], passing: ["T: b"] })
    expect(() => wrongRows([row], { T: ["a"], U: ["a"] })).toThrow("listed twice")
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

  it("a statement that would hide another one is refused", () => {
    expect(() => statementsOf("f()", "m.ts")).toThrow("not the start of a top-level statement")
    expect(() => statementsOf("const { a, b } = c", "m.ts")).toThrow("no declared name")
  })
})
