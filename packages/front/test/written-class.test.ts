import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-466 (EL-COMP-007 §9): a class is an object, so a client that has it can replace a member that the program calls. Each file of the
 * fixture is a program with a class and `read`, which calls a member of it. Node runs `read`, the client writes, and `read` runs again:
 * where the answer changes, the entry of the class has to say that no code outside does this. */
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/written-class"
const extraction = memoInTests(() => extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: ROOT }))
const IMPORTS = "another module can import it"
const gives = (by: string): string => `\`${by}\` gives it to code the program does not show`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = (module: any) => void
const two = () => 2
const byInstance = (get: Client): Client => (m) => void ((get(m) as unknown as { constructor: { make: unknown } }).constructor.make = two)

/** The file, the class whose entry it is, the way out that the entry names, and the client that goes it. */
const REACHED: readonly (readonly [file: string, name: string, how: string, client: Client])[] = [
  ["exported", "C", IMPORTS, (m) => void (m.C.make = two)],
  ["export-list", "C", IMPORTS, (m) => void (m.Other.make = two)],
  ["export-default", "C", IMPORTS, (m) => void (m.default.make = two)],
  ["answered", "C", gives("mk"), byInstance((m) => m.mk())],
  ["answered-inside", "C", gives("mk"), byInstance((m) => m.mk().a)],
  ["answered-by-helper", "C", gives("mk"), byInstance((m) => m.mk())],
  ["handed-to-callback", "C", "`give` hands it to a function the program does not show", (m) => void m.give((c: { constructor: { make: unknown } }) => { c.constructor.make = two; return 1 })],
  ["in-constant", "C", gives("c"), byInstance((m) => m.c)],
  ["thrown", "C", "`fail` throws it", byInstance((m) => { try { return m.fail() } catch (e) { return e } })],
  ["by-static-of-another", "C", gives("D.c"), byInstance((m) => m.D.c())],
  ["by-method-of-an-instance", "C", gives("D.other"), byInstance((m) => m.mk().other())],
  ["extended", "C", `\`D\` extends it, and ${IMPORTS}`, (m) => void (Object.getPrototypeOf(m.D).make = two)],
  ["extended-twice", "C", `\`E\` extends it, and ${IMPORTS}`, (m) => void (Object.getPrototypeOf(Object.getPrototypeOf(m.E)).make = two)],
  ["extended-in-brackets", "C", "code of its module that is refused uses it", (m) => void (Object.getPrototypeOf(m.D).make = two)],
  ["refused-code-uses-it", "C", "code of its module that is refused uses it", (m) => void (m.get().make = two)],
  ["inherited", "B", IMPORTS, (m) => void (m.C.make = two)],
  ["by-another-static", "C", IMPORTS, (m) => void (m.C.one = two)],
  ["getter", "C", IMPORTS, (m) => void Object.defineProperty(m.C.prototype, "g", { get: two })],
  ["by-the-constructor", "C", IMPORTS, (m) => void (m.C.id = two)],
  // Those that only the source of the class shows: Node is not asked.
  ["extends-twice-up", "C", `it extends \`A\`, and ${IMPORTS}`, () => undefined],
  ["extends-an-imported-class", "C", "it extends `B`, and another module declares that", () => undefined],
  ["handed-to-a-construction", "C", "code of its module that is refused uses it", () => undefined],
  ["extended-in-a-function", "C", "code of its module that is refused uses it", () => undefined],
  ["refused-code-has-it-in-an-object", "C", "code of its module that is refused uses it", () => undefined],
  ["refused-member-has-super", "C", "a member of `C` that is refused has it as `this`", () => undefined],
  ["refused-construction-has-new-target", "C", "a member of `C` that is refused has it as `this`", () => undefined],
  ["refused-field-has-this", "C", "a member of `C` that is refused has it as `this`", () => undefined],
  ["extends-an-exported-class", "C", `it extends \`B\`, and ${IMPORTS}`, () => undefined],
  ["refused-member-has-this", "C", "a member of `C` that is refused has it as `this`", () => undefined],
  ["refused-member-names-it", "C", "code of its module that is refused uses it", () => undefined],
]
/** No client can write these: nothing leads to the class. */
const KEPT = ["kept", "kept-instance", "kept-with-a-method", "kept-named-as-a-type", "kept-extended", "kept-with-a-field-of-its-name"]
/** A client can write this one, and the program calls no member of it. */
const ONLY_BUILT = "only-built"

/** The entries of classes and constants of a file, by what they are of. */
async function entries(file: string): Promise<Readonly<Record<string, string>>> {
  const { program, outcomes } = await extraction()
  expect(outcomes.find((o) => o.decl === `v:${DIR}/${file}.ts#read`)?.status).toBe("extracted")
  const found = program.modules.find((m) => m.path === `${DIR}/${file}.ts`)!.assumptions.flatMap(({ id, note }) => {
    const of = /^a:unwritten\.(.+)\.1$/.exec(id)?.[1]
    return of === undefined ? [] : [[of, /can be written, and (.*?): no code outside/.exec(note)?.[1] ?? note]]
  })
  return Object.fromEntries(found) as Record<string, string>
}
const load = (file: string): Promise<{ readonly read: () => number }> => import(join(ROOT, DIR, `${file}.ts`)) as never

describe("the entry of a class that code outside can write", () => {
  it.each(REACHED)("%s", async (file, name, how) => {
    expect((await entries(file))[name]).toBe(how)
  })

  it.each(REACHED.slice(0, 19))("%s: the client breaks it in Node", async (file, _name, _how, client) => {
    const module = await load(file)
    expect(module.read()).toBe(1)
    client(module)
    expect(module.read()).toBe(2)
  })

  it.each([...KEPT, ONLY_BUILT])("%s: no entry", async (file) => {
    expect(await entries(file)).toEqual({})
    expect((await load(file)).read()).toBe(1)
  })

  it("the entry is at the class", async () => {
    const { program } = await extraction()
    const { span } = program.modules.find((m) => m.path === `${DIR}/answered.ts`)!.assumptions.find((a) => a.id === "a:unwritten.C.1")!
    expect(readFileSync(join(ROOT, span.file), "utf8").slice(span.start, span.end)).toMatch(/^class C \{.*\}$/)
  })

  it("the table has every file of the fixture", () => {
    const { files } = JSON.parse(readFileSync(join(ROOT, DIR, "tsconfig.json"), "utf8")) as { readonly files: readonly string[] }
    expect([...files].sort()).toEqual([...REACHED.map(([file]) => file), ...KEPT, ONLY_BUILT].map((file) => `${file}.ts`).sort())
  })
})

describe("a port that no module exports", () => {
  const ports = memoInTests(() => extractTypeValid(`${DIR}/service/tsconfig.json`, { repoRoot: ROOT }))

  it("has an entry where its value is handed to the library, and none where only its members are called", async () => {
    const found = (await ports()).program.modules[0]!.assumptions.filter((a) => a.id.startsWith("a:unwritten."))
    expect(found.map((a) => a.id)).toEqual(["a:unwritten.Port.1"])
    expect(found[0]!.note).toContain("the class `Port` is an object that can be written, and code of its module uses it as a value: no code outside")
  })
})

describe("code of the program that is refused and writes what it is given", () => {
  const PROJECT = `${DIR}/refused-writer`
  const beside = memoInTests(() => extractTypeValid(`${PROJECT}/tsconfig.json`, { repoRoot: ROOT }))

  it("a client can hand it the class: the entry names it", async () => {
    const { program, outcomes } = await beside()
    expect(outcomes.filter((o) => o.status === "refused").map((o) => o.decl)).toEqual([`v:${PROJECT}/input.ts#evil`])
    expect(program.modules[0]!.assumptions.find((a) => a.id === "a:unwritten.C.1")?.note).toContain(`does not: \`evil\` (${PROJECT}/input.ts:2)`)
    const { C, evil, read } = (await import(join(ROOT, PROJECT, "input.ts"))) as { readonly C: object; readonly evil: (p: object) => void; readonly read: () => number }
    expect(read()).toBe(1)
    evil(C)
    expect(read()).toBe(2)
  })
})

describe("more refused code than an entry names", () => {
  const many = memoInTests(() => extractTypeValid(`${DIR}/refused-writer/tsconfig.many.json`, { repoRoot: ROOT }))

  it("the entry of the first class names all of it, that of the second ten and the first entry", async () => {
    const noteOf = async (name: string): Promise<string> => (await many()).program.modules[0]!.assumptions.find((a) => a.id === `a:unwritten.${name}.1`)!.note
    expect((await noteOf("First")).match(/`w\d+` \(/g)).toHaveLength(11)
    expect((await noteOf("Second")).match(/`w\d+` \(/g)).toHaveLength(10)
    expect(await noteOf("Second")).toContain(`, and 1 more, which the entry of the class \`First\` in ${DIR}/refused-writer/many.ts names`)
  })
})

describe("a build that does not define class fields", () => {
  it.each(["tsconfig.json", "tsconfig.es2021.json"])("%s: `this.v = v` is a write that a setter of the prototype gets: the construction has an entry of its own", async (config) => {
    const { assumptions } = (await extractTypeValid(`${DIR}/assigned/${config}`, { repoRoot: ROOT })).program.modules[0]!
    const entry = assumptions.filter((a) => a.id.startsWith("a:unwritten."))
    expect(entry.map((a) => a.id)).toEqual(["a:unwritten.C.constructor.1"])
    expect(entry[0]!.note).toContain(`the build does not define class fields, so \`this.v = v\` here is a write that a setter of the prototype gets, and ${IMPORTS}`)
  })
})
