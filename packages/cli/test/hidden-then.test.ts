import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, expect, it } from "vitest"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-844: a theorem about an async function is PROVEN, and false in Node for an object with a member `then` that TypeScript takes without a cast. It
 * has to rest on the entry that excludes the object. Where the program makes the object, the declaration is refused. */

removeScratch()

const ASKED = `
interface N { readonly n: number }
const give = async (o: N): Promise<N> => o
export const same = async (o: N): Promise<N> => o
export const through = async (o: N): Promise<number> => { const r = await give(o); return r.n }
export const field = async (o: N): Promise<number> => o.n
export const made = async (n: number): Promise<N> => ({ n })
`
const MADE = `
interface N { readonly n: number }
const wide = { n: 1, then: (give: (v: N) => void): void => { give({ n: 2 }) } }
const back = async (o: N): Promise<N> => o
export const inside = async (): Promise<number> => { const r = await back(wide); return r.n }
`
const plain = { n: 1 }
const wide = { n: 1, then: (give: (v: { readonly n: number }) => void): void => { give({ n: 2 }) } }
/** The theorem, and for the two that an object with a \`then\` makes false, the entry that excludes it. */
const ROWS: Readonly<Record<string, { readonly is: string; readonly given: unknown; readonly held: unknown; readonly node: unknown; readonly entry?: string }>> = {
  same_gives_it: { is: "(o) : A.same (ε := Empty) o = pure o", given: wide, held: plain, node: { n: 2 }, entry: "a:then.same.1" },
  through_gives_n: { is: "(o) : A.through (ε := Empty) o = pure o.n", given: wide, held: plain, node: 2, entry: "a:then.give.1" },
  field_gives_n: { is: "(o) : A.field (ε := Empty) o = pure o.n", given: wide, held: plain, node: 1 },
  made_gives_n: { is: "(n) : A.made (ε := Empty) n = pure ⟨n⟩", given: 1, held: 1, node: { n: 1 } },
}

let report: Report
let printed: string
let node: Readonly<Record<string, (...given: readonly unknown[]) => Promise<unknown>>>
let inside: () => Promise<unknown>
beforeAll(async () => {
  const dir = tempDir("tsl-hidden-then-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  const project = tsProject({ "a.ts": ASKED, "b.ts": MADE })
  writeFileSync(join(proofDir, "ThenProofs.lean"), `import TsLeanProject\nopen TsLean TsLeanProject\nnamespace ThenProofs\n${Object.entries(ROWS).map(([name, { is }]) => `theorem ${name} ${is} := by rfl\n`).join("")}end ThenProofs\n`)
  const out = join(dir, "report.json")
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "ThenProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = JSON.parse(readFileSync(out, "utf8")) as Report
  node = await import(pathToFileURL(join(project, "a.ts")).href)
  ;({ inside } = await import(pathToFileURL(join(project, "b.ts")).href))
}, 900_000)

it.each(Object.entries(ROWS))("%s: PROVEN, and it rests on the entry where Node gives something else", async (name, { given, held, node: answer, entry }) => {
  const theorem = report.theorems.find((t) => t.name === `ThenProofs.${name}`)
  expect(theorem?.status, printed).toBe("PROVEN")
  const run = node[name.split("_")[0]!]!
  expect(await run(given)).toEqual(answer)
  // The object that the model holds, for which the theorem is true in Node too.
  expect(await run(held)).toEqual(name === "same_gives_it" ? plain : name === "made_gives_n" ? { n: 1 } : 1)
  expect(theorem!.assumptions.filter((id) => id.startsWith("a:then."))).toEqual(entry === undefined ? [] : [entry])
  if (entry !== undefined) expect(report.assumptions.find((a) => a.id === entry)?.statement).toContain("no member `then` that can be called, of its own or inherited")
})

it("the program makes the object itself, 2 in Node: refused", async () => {
  expect(await inside()).toBe(2)
  expect(report.declarations.find((d) => d.id === "v:b.ts#inside")?.extraction.status, printed).toBe("refused")
  expect(report.declarations.find((d) => d.id === "v:b.ts#back")?.extraction.status).toBe("extracted")
})
