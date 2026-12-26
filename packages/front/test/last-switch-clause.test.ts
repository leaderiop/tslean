import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirExpr, TsirStmt } from "@ts-lean/tsir"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-324: a clause falls through only when it can reach its end AND a later clause has a body. The last clause has
 * nothing to fall into, and clauses without a body share the next one's, `default` included.
 *
 * Every layout of up to three clauses, and two longer ones, is generated (a label `case 1`, `case 2` or `default`; a body that is absent, an
 * empty block, one that completes, one that breaks). Node runs each one, and the lowered `switch` is evaluated here by its
 * definition (EL-COMP-005: the first case that holds the value, else the default). The Node-vs-Lean rows are in
 * packages/translate/test/last-switch-clause.test.ts. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/last-switch-clause"
const REL = `${DIR}/input.ts`

type Label = 1 | 2 | "default"
type Body = "absent" | "block" | "completes" | "breaks"
interface Clause {
  readonly label: Label
  readonly body: Body
}
interface Layout {
  readonly name: string
  readonly clauses: readonly Clause[]
}

const LABELS: readonly Label[] = [1, 2, "default"]
const BODIES: readonly Body[] = ["absent", "block", "completes", "breaks"]
const CLAUSES: readonly Clause[] = LABELS.flatMap((label) => BODIES.map((body) => ({ label, body })))

/** Longer lists, for what three clauses cannot show: each label grouped with `default` is taken from the cases below it, and a
 * case below keeps the labels the default does not hold. */
const LONGER: readonly (readonly Clause[])[] = [
  [{ label: 1, body: "absent" }, { label: 2, body: "absent" }, { label: "default", body: "breaks" }, { label: 1, body: "breaks" }, { label: 2, body: "completes" }],
  [{ label: 2, body: "absent" }, { label: "default", body: "breaks" }, { label: 2, body: "absent" }, { label: 1, body: "completes" }],
]

/** Every list of one to three clauses with at most one `default` (JavaScript allows no second one), then `LONGER`. A label may repeat. */
function layouts(): Layout[] {
  let lists: Clause[][] = [[]]
  const all: Clause[][] = []
  for (let n = 1; n <= 3; n += 1) {
    lists = lists.flatMap((list) => CLAUSES.map((clause) => [...list, clause])).filter((list) => list.filter((c) => c.label === "default").length <= 1)
    all.push(...lists)
  }
  return [...all, ...LONGER].map((clauses, i) => ({ name: `f${i}`, clauses }))
}

const hasBody = (c: Clause): boolean => c.body === "completes" || c.body === "breaks"
/** Does a clause that completes have a body below it? Written on the layout, without the TSIR. */
const fallsThrough = (clauses: readonly Clause[]): boolean => clauses.some((c, i) => c.body === "completes" && clauses.slice(i + 1).some(hasBody))

/** The clause at `i` adds 10 to the `i`-th, so the result names the bodies that ran. */
function render({ name, clauses }: Layout): string {
  const text = clauses.map((c, i) => {
    const head = c.label === "default" ? "    default:" : `    case ${c.label}:`
    const add = `      r += ${10 ** i}`
    return c.body === "absent" ? head : c.body === "block" ? `${head} {}` : c.body === "completes" ? `${head}\n${add}` : `${head}\n${add}\n      break`
  })
  return `export const ${name} = (x: number): number => {\n  let r = 0\n  switch (x) {\n${text.join("\n")}\n  }\n  return r\n}\n`
}

/** The value of a lowered function of the sweep at `x`: its statements and expressions, nothing else. */
function evaluate(body: readonly TsirStmt[], param: string, x: number): number {
  const env = new Map<string, number>([[param, x]])
  const value = (e: TsirExpr): number => {
    if (e.k === "lit" && typeof e.value === "number") return e.value
    if (e.k === "var") return env.get(String(e.ref))!
    if (e.k === "num" && e.op === "add") return e.args.map(value).reduce((a, b) => a + b)
    throw new Error(`expression ${e.k}`)
  }
  const run = (stmts: readonly TsirStmt[]): { readonly returned: number } | "break" | undefined => {
    for (const s of stmts) {
      if (s.k === "let") env.set(String(s.id), value(s.init!))
      else if (s.k === "assign" && s.target.k === "local") env.set(String(s.target.local), value(s.value))
      else if (s.k === "break") return "break"
      else if (s.k === "return") return { returned: value(s.value!) }
      else if (s.k === "switch") {
        const subject = value(s.scrutinee)
        const chosen = s.cases.find((c) => c.match.values.includes(subject))?.body ?? s.default ?? []
        const done = run(chosen)
        if (typeof done === "object") return done
      } else throw new Error(`statement ${s.k}`)
    }
    return undefined
  }
  const done = run(body)
  if (typeof done !== "object") throw new Error("no return")
  return done.returned
}

describe("T-P6-324 the last clause of a switch, and labels grouped with default", () => {
  const all = layouts()
  let dir!: string
  let node!: Record<string, (x: number) => number>
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "tslean-last-switch-clause-"))
    writeFileSync(join(dir, "tsconfig.json"), readFileSync(join(REPO, DIR, "tsconfig.json"), "utf8").replace("input.ts", "sweep.ts"))
    writeFileSync(join(dir, "sweep.ts"), all.map(render).join("\n"))
    node = (await import(pathToFileURL(join(dir, "sweep.ts")).href)) as typeof node
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  /** The generated program, extracted by the first test that reads it (`memoInTests`). */
  const extracted = () => extractCached(join(dir, "tsconfig.json"), dir)

  const named = <A extends { readonly decl: string }>(outcomes: readonly A[]): Map<string, A> => new Map(outcomes.map((o) => [o.decl.slice(o.decl.lastIndexOf("#") + 1), o]))

  it("a layout is refused (TSL-E235) exactly when a clause that completes has a body below it", { timeout: 300000 }, async () => {
    const outcomes = named((await extracted()).outcomes)
    const wrong = all.filter((l) => {
      const o = outcomes.get(l.name)
      return fallsThrough(l.clauses) ? !(o?.status === "refused" && o.codes.join() === "TSL-E235") : o?.status !== "extracted"
    })
    expect(wrong.map(render)).toEqual([])
    expect([all.length, all.filter((l) => fallsThrough(l.clauses)).length]).toEqual([1422, 376])
  })

  it("the lowered switch of every accepted layout gives Node's value, for each label and for a value with none", { timeout: 300000 }, async () => {
    const functions = new Map((await extracted()).program.modules.flatMap((m) => m.functions).map((f) => [f.name, f]))
    const wrong: string[] = []
    let ran = 0
    for (const l of all.filter((x) => !fallsThrough(x.clauses))) {
      const fn = functions.get(l.name)!
      for (const x of [1, 2, 3]) {
        ran += 1
        const got = evaluate(fn.body, String(fn.params[0]!.id), x)
        const want = node[l.name]!(x)
        if (got !== want) wrong.push(`${render(l)} at ${x}: Node ${want}, TSIR ${got}`)
      }
    }
    expect(wrong).toEqual([])
    expect(ran).toBe(3 * 1046)
  })

  it("every case of a lowered switch holds a label: a case whose labels are all taken by the default above it is not kept", { timeout: 300000 }, async () => {
    const wrong: string[] = []
    for (const fn of (await extracted()).program.modules.flatMap((m) => m.functions)) {
      for (const s of fn.body) if (s.k === "switch" && s.cases.some((c) => c.match.values.length === 0)) wrong.push(fn.name)
    }
    expect(wrong).toEqual([])
  })

  it("the lowered switch holds each clause's own labels, and a default slot when a `default` is written", { timeout: 300000 }, async () => {
    const functions = new Map((await extracted()).program.modules.flatMap((m) => m.functions).map((f) => [f.name, f]))
    /** The labels of each case and the number of statements of the default slot, of the layout written as `label:body`. */
    const shape = (written: string): readonly [readonly unknown[], number | null] => {
      const name = all.find((l) => l.clauses.map((c) => `${c.label}:${c.body}`).join(" ") === written)!.name
      const s = functions.get(name)!.body.find((x) => x.k === "switch")!
      if (s.k !== "switch") throw new Error("no switch")
      return [s.cases.map((c) => c.match.values), s.default === null ? null : s.default.length]
    }
    expect(shape("1:breaks 2:completes")).toEqual([[[1], [2]], null])
    expect(shape("1:absent 2:completes")).toEqual([[[1, 2]], null])
    expect(shape("1:breaks 2:absent")).toEqual([[[1], [2]], null])
    expect(shape("1:breaks default:absent")).toEqual([[[1]], 0])
    expect(shape("1:breaks 2:absent default:completes")).toEqual([[[1]], 1])
    expect(shape("2:absent default:breaks 2:completes")).toEqual([[], 2])
    expect(shape("1:absent 2:absent default:breaks 1:breaks 2:completes")).toEqual([[], 2])
    expect(shape("2:absent default:breaks 2:absent 1:completes")).toEqual([[[1]], 2])
  })

  it("a fall-through is located at the clause that falls, with the form it has", async () => {
    const { outcomes, program } = await extractCached(`${DIR}/tsconfig.json`, REPO)
    const mine = named(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)))
    const lines = readFileSync(join(REPO, REL), "utf8").split("\n")
    const rows: readonly (readonly [name: string, line: string, text: string])[] = [
      ["refusedIntoLast", "case 1:", "this case falls through into the next clause"],
      ["refusedAcrossEmpty", "case 1:", "this case falls through into the next clause"],
      ["refusedGroupedDefault", "default:", "this default falls through into the next case"],
      ["refusedIntoRefused", "case 1:", "this case falls through into the next clause"],
      ["refusedLastLabel", "case NaN:", "a switch case label must be"],
    ]
    expect([...mine.keys()].sort()).toEqual(rows.map(([name]) => name).sort())
    const found = program.diagnostics.filter((d) => d.code === "TSL-E235" && d.span.file === REL).sort((a, b) => a.span.line - b.span.line)
    expect(found.map((d) => lines[d.span.line - 1]!.trim())).toEqual(rows.map(([, line]) => line))
    rows.forEach(([name, , text], i) => {
      expect(mine.get(name), name).toMatchObject({ status: "refused", codes: ["TSL-E235"] })
      expect(found[i]!.message, name).toContain(text)
    })
  })
})
