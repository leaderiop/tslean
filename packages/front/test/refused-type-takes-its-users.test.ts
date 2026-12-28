import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { REPO, RECORDED_DIR, decodeRecording, unpackRecording } from "../../translate/test/support/recorded-program.ts"
import { extractProgram } from "../src/extract.ts"
import { UNEXPLAINED, extractProgram as lowerProject } from "../src/lower/module.ts"
import { assertWellScoped, scopeViolations } from "../src/tsir-scope.ts"
import { extractCached } from "./support/extract-cache.ts"

const DIR = "packages/front/test/fixtures/refused-type-takes-its-users"

/** T-P6-488: what names a refused type is refused with it. A type mapped while an instantiation of a generic was open refers to
 * that instantiation; when it was refused in the end, the type stayed and Lean rejected the whole module
 * (`Unknown identifier Record_A__num`), so the module lost the proofs of `g` too. */
describe("what names a refused type is refused with it (T-P6-488)", () => {
  let x!: Awaited<ReturnType<typeof extractCached>>
  beforeEach(async () => {
    x = await extractCached(`${DIR}/tsconfig.json`, REPO)
  })
  const module = (file: string) => x.program.modules.find((m) => m.path === `${DIR}/${file}.ts`)!
  const codes = (id: string) => x.outcomes.find((o) => o.decl === id)?.codes
  const messages = (file: string, name: string) => x.program.diagnostics.filter((d) => d.span.file === `${DIR}/${file}.ts` && d.message.includes(`: ${name} uses `)).map((d) => d.message.slice(d.message.indexOf(`${name} uses `)).replaceAll(`${DIR}/`, ""))

  it.each([
    ["a ring through a Map value", "map", "TSL-E109", []],
    ["a ring through a function type", "fn", "TSL-E109", []],
    ["a refused field after the ring", "field", "TSL-E102", []],
    ["a third generic with a refused field", "third", "TSL-E100", []],
    ["a generic that grows", "grows", "TSL-E118", []],
    ["a variant of a union names it", "union", "TSL-E102", ["RecordY-5adcb07c4c43"]],
    ["a tuple holds it", "tuple", "TSL-E102", []],
    ["an anonymous record names it", "anonymous", "TSL-E102", []],
  ])("%s: the types mapped inside the refused one leave the program, `g` stays", (_, file, code, left) => {
    expect(codes(`v:${DIR}/${file}.ts#f`)).toEqual([code])
    expect(module(file).types.map((type) => type.name)).toEqual(left)
    expect(module(file).functions.map((fn) => fn.name)).toEqual(["g"])
  })

  it("each declaration that goes says which type is the cause and why it was refused; a user in another module goes too", () => {
    const cause = "uses t:users.ts#B__num, and it names t:users.ts#A__num, which is refused (TSL-E102)"
    expect(messages("users", "Q")).toEqual([`Q ${cause}`])
    expect(messages("users", "direct")).toEqual([`direct ${cause}`])
    expect(messages("users", "inside")).toEqual(["inside uses t:users.ts#A__num, and it is refused (TSL-E102)"])
    expect(messages("users", "none")).toEqual(["none uses t:users.ts#Q, and it names t:users.ts#A__num, which is refused (TSL-E102)"])
    expect(messages("far", "far")).toEqual(["far uses v:users.ts#inside, and it is refused (TSL-E217)"])
    for (const id of ["t:users.ts#Q", "v:users.ts#direct", "v:users.ts#caller", "v:users.ts#none", "v:users.ts#inside", "v:far.ts#far"]) expect(codes(id.replace(":", `:${DIR}/`)), id).toEqual(["TSL-E217"])
    expect([module("users"), module("far")].map((m) => [m.types.filter((type) => /^[A-Z]__|^[PQ]$/.test(type.name)), m.functions.map((fn) => fn.name)])).toEqual([[[], ["g"]], [[], ["g"]]])
  })
})

describe("a union met inside its own mapping stays (T-P6-488)", () => {
  const FORMS = "packages/translate/test/fixtures/generic-held-through-a-union"
  // Each `f` leaves its parameter alone: a body that reads it maps the type again, which declared the union a second time.
  it.each(["union", "other-argument", "list", "tree", "children", "variants"])("%s: no type is refused, so nothing is", async (form) => {
    const { outcomes } = await extractCached(`${FORMS}/tsconfig.json`, REPO)
    expect(outcomes.find((o) => o.decl === `v:${FORMS}/${form}.ts#f`)).toMatchObject({ status: "extracted", codes: [] })
  })
})

describe("each type that a program names is in it (T-P6-488)", () => {
  /** `program` without its type `id`. */
  const without = (program: TsirProgram, id: string): TsirProgram => ({ ...program, modules: program.modules.map((m) => ({ ...m, types: m.types.filter((type) => type.id !== id) })) })
  const REL = "packages/front/test/fixtures/generic-recursive-interfaces"

  it("the check of every extraction names what refers to a type that is gone, and fails the extraction", async () => {
    const { program } = await extractCached(`${REL}/tsconfig.json`, REPO)
    const id = `t:${REL}/input.ts#Role__str`
    expect(scopeViolations(program)).toEqual([])
    const found = scopeViolations(without(program, id))
    expect(new Set(found.map((v) => v.ref))).toEqual(new Set([id]))
    expect(found.map((v) => v.decl)).toContain(`v:${REL}/input.ts#roleName`)
    expect(() => assertWellScoped(without(program, id))).toThrow(/Role__str is no type of the program/)
  })

  /** Two modules, `input.ts` names types of `other.ts`. */
  const CROSS = "packages/front/test/fixtures/refused-type-takes-its-users-two-modules"
  const HERE = `v:${CROSS}/input.ts#here`, POINT = `t:${CROSS}/other.ts#Point`

  it("a run over a whole project judges the types of every module, also of one that is not in the program", async () => {
    const { program } = await extractCached(`${CROSS}/tsconfig.json`, REPO)
    expect(program.modules.map((m) => m.path)).toEqual([`${CROSS}/input.ts`, `${CROSS}/other.ts`])
    expect(scopeViolations(program)).toEqual([])
    const gone = { ...program, modules: program.modules.filter((m) => m.path === `${CROSS}/input.ts`) }
    for (const lost of [without(program, POINT), gone]) {
      expect(scopeViolations(lost)).toContainEqual(expect.objectContaining({ decl: HERE, ref: POINT }))
      expect(() => assertWellScoped(lost)).toThrow(/Point is no type of the program/)
    }
    expect(scopeViolations(gone, "one module")).toEqual([])
  })

  it("only a run that is asked for one module leaves the types of the others out", async () => {
    const { program, outcomes } = await extractProgram(`${CROSS}/tsconfig.json`, { repoRoot: REPO, onlyModule: `${CROSS}/input.ts` })
    expect(outcomes.find((o) => o.decl === HERE)?.status).toBe("extracted")
    expect(scopeViolations(program, "one module")).toEqual([])
    expect(scopeViolations(program).map((v) => v.ref)).toContain(POINT)
  })

  it("the extraction of a whole project fails when the module that declares a type is gone; that of one module does not ask", async () => {
    const run = (onlyModule?: string) =>
      lowerProject(`${CROSS}/tsconfig.json`, { repoRoot: REPO, onlyModule, annotate: (program) => void Object.assign(program, { modules: program.modules.filter((m) => m.path === `${CROSS}/input.ts`) }) })
    await expect(run()).rejects.toThrow(/Point is no type of the program/)
    await expect(run(`${CROSS}/input.ts`)).resolves.toBeDefined()
  })

  it("holds for every recorded program, and each of their messages gives a cause", () => {
    const files = readdirSync(join(REPO, RECORDED_DIR)).filter((file) => file.endsWith(".json.gz"))
    const programs = files.flatMap((file) => {
      const { recording } = decodeRecording(unpackRecording(readFileSync(join(REPO, RECORDED_DIR, file))))
      return "result" in recording ? [{ file, program: recording.result.program }] : []
    })
    expect(programs.length).toBeGreaterThan(400)
    expect(programs.flatMap(({ file, program }) => scopeViolations(program).filter((v) => v.ref.startsWith("t:")).map((v) => `${file}: ${v.decl} names ${v.ref}`))).toEqual([])
    expect(programs.flatMap(({ file, program }) => program.diagnostics.filter((d) => d.message.includes(UNEXPLAINED)).map((d) => `${file}: ${d.message}`))).toEqual([])
    expect(programs.flatMap(({ program }) => program.diagnostics).filter((d) => d.code === "TSL-E217" && d.message.endsWith("is not extracted"))).toEqual([])
  })
})
