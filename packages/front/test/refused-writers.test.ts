import { describe, expect, it } from "vitest"
import type { Assumption } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { extracted, FORMS } from "./support/members-handed-on.ts"
import { EFFECT_APPLICATIONS } from "../src/adapters/effect.ts"
import { foreignWriteAssumptions } from "../src/foreign-writes.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-441: a client can hand a module constant to a function of the program that writes what it is given. The function is refused,
 * and the entry of the constant said only what code outside the program must not do, so the client broke no word of it. */

const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/refused-writers"

const extractionOf = memoInTests(() => extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: ROOT }))
const notes = async (): Promise<readonly Assumption[]> => (await extractionOf()).program.modules.flatMap((m) => m.assumptions)
const ofK = async (): Promise<string> => (await notes()).find((a) => a.id === "a:unwritten.K.1")!.note

describe("the entry of a constant and the functions of the program that are not verified", () => {
  it.each([
    ["a parameter", "`byParameter` (@/input.ts:4)"],
    ["another name of it", "`byAlias` (@/input.ts:5)"],
    ["a closure", "`byClosure` (@/input.ts:6)"],
    ["a value of type `any`", "`byAny` (@/input.ts:7)"],
    ["a pattern", "`byPattern` (@/input.ts:8)"],
    ["a built-in that writes", "`byBuiltIn` (@/input.ts:9)"],
    ["a getter", "`ByGetter.now` and `ByGetter.constructor` (@/input.ts:10)"],
    ["a variable of another module", "`hook` (@/other.ts:1)"],
    ["a pattern of the top level", "code without a name (@/other.ts:2)"],
    ["a function without a name", "code without a name (@/other.ts:3)"],
    ["a member taken by an assignment", "`byAssignedPattern` (@/taken.ts:2)"],
    ["a member taken by its own name", "`byShorthand` (@/taken.ts:3)"],
    ["a member's descriptor", "`byDescriptor` (@/taken.ts:4)"],
    ["a member read by its name", "`byName` (@/taken.ts:5)"],
  ])("names the one that writes through %s", async (_what, sentence) => {
    expect(await ofK()).toContain(sentence.replace("@", DIR))
  })

  it("says it in a sentence apart from the code outside, and names every writer, however many", async () => {
    const entry = await ofK()
    expect(entry).toMatch(/: no code outside the program is assumed to write it, or an object it holds, at any time\. In the program, the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: `byParameter` .*\. One write /)
    expect(entry.match(/\.ts:\d+\)/g)).toHaveLength(15)
  })

  it("a module that is not extracted is not read, and the entry says so", async () => {
    const one = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: ROOT, onlyModule: `${DIR}/input.ts` })
    const note = one.program.modules.flatMap((m) => m.assumptions).find((a) => a.id === "a:unwritten.K.1")!.note
    expect(note).not.toMatch(/other\.ts|taken\.ts/)
    expect(note).toMatch(/`ByGetter\.constructor` \([^)]*\); the modules that were not extracted are assumed not to write it either\. One write/)
  })

  it("a function that hands its parameter to one of them, or a constant, is refused with it, and so is a constant that refused code can write", async () => {
    const refused = new Map((await extractionOf()).outcomes.filter((o) => o.status === "refused").map((o) => [o.decl.split("#")[1], o.codes]))
    for (const name of ["calls", "passesIt", "readC", "run", "readD"]) expect(refused.get(name), name).toEqual(["TSL-E217"])
    for (const name of ["C", "D"]) expect(refused.get(name), name).toEqual(["TSL-E244"])
  })

  it("no other entry speaks of the code outside the program alone", async () => {
    const others = (await notes()).filter((a) => !a.id.startsWith("a:unwritten."))
    expect(others.map((a) => a.id)).toContain("a:function-input.runs.1")
    expect(others.filter((a) => a.id.startsWith("a:realm.")).length).toBeGreaterThan(8)
    expect(others.filter((a) => a.note.includes("outside the program")).map((a) => a.id)).toEqual([])
  })

  it("puts the writers of the constant's own module first, sends a later entry to the first one past ten, and says when there are none, or a module was not extracted", async () => {
    const { program } = await extractionOf()
    const at = (names: readonly string[], file: string, line = 1) => ({ names, file, line })
    const inProgram = (name: string, writers: readonly ReturnType<typeof at>[], whole = true): string =>
      /In the program, (.*?)\. One write/.exec([...foreignWriteAssumptions(program, EFFECT_APPLICATIONS, (decl) => (/^K2?$/.test(decl.name) ? "it is" : undefined), () => ({ writers, whole, handedTo: new Map() })).values()].flat().find((a) => a.id === `a:unwritten.${name}.1`)!.note)![1]!
    const SAYS = "the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: "
    expect(inProgram("K", [at(["far"], "a.ts"), at(["near"], `${DIR}/input.ts`, 9)])).toBe(`${SAYS}\`near\` (${DIR}/input.ts:9), \`far\` (a.ts:1)`)
    expect(inProgram("K", [])).toBe("no code that is not verified writes what it is given")
    expect(inProgram("K", [], false)).toBe("no code that is not verified writes what it is given; the modules that were not extracted are assumed not to write it either")
    const many = (n: number) => Array.from({ length: n }, (_, i) => at([`f${i}`], "a.ts"))
    const listed = (n: number): string => many(n).map((w) => `\`${w.names[0]}\` (a.ts:1)`).join(", ")
    expect(inProgram("K", many(12))).toBe(SAYS + listed(12))
    expect(inProgram("K2", many(12))).toBe(`${SAYS}${listed(10)}, and 2 more, which the entry of the module constant \`K\` in ${DIR}/input.ts names`)
    expect(inProgram("K2", many(10))).toBe(SAYS + listed(10))
  })

  // The forms of the reviewer: each module has its own `K`, a read of it, and one refused way to write what it is given.
  it("names the writer of each of 40 modules, in the entry of the first constant, and in that of its own module", async () => {
    const forms = await extractTypeValid("packages/front/test/fixtures/refused-writer-forms/tsconfig.json", { repoRoot: ROOT })
    const modules = [...new Set(forms.outcomes.map((o) => o.span!.file))]
    expect(modules).toHaveLength(40)
    const entries = forms.program.modules.flatMap((m) => m.assumptions.filter((a) => a.id === "a:unwritten.K.1").map((a) => ({ path: m.path, note: a.note })))
    expect(entries.map((e) => e.path).sort()).toEqual([...modules].sort())
    expect(modules.filter((path) => !entries[0]!.note.includes(`(${path}:`))).toEqual([])
    expect(entries.filter((e) => !e.note.includes(`(${e.path}:`)).map((e) => e.path)).toEqual([])
  })

  // The reads and writes of T-P6-449, in a function that only code outside the program calls: `W(K)`.
  it.each(Object.entries(FORMS))("a constant that a client hands to a writer is refused, or its entry names the writer: %s", async (_name, body) => {
    const { verdict, note, ran } = await extracted<{ K: { x: number }; read: () => number; W: (o: { x: number }) => void }>(`export const K = { x: 1 }
export const read = (): number => K.x
export function W(o: { x: number }): void { ${body} }
`)
    ran.W(ran.K)
    expect(ran.read()).toBe(2)
    if (verdict("read") === "extracted") expect(note("a:unwritten.K.1")).toContain("`W` (src/input.ts:3)")
    else expect([verdict("K"), verdict("read")]).toEqual(["TSL-E244", "TSL-E217"])
  })
})
