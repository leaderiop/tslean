import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { extractCached } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-325: five declarations that were refused although they do no harm, and beside each the neighbour that has to stay refused. The values of Node are
 * compared in packages/translate/test/small-declarations.test.ts, and the names of files in packages/translate/test/layout-problems.test.ts. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/small-declarations"

const outcomesOf = async (dir: string, file: string): Promise<Readonly<Record<string, string>>> => {
  const { outcomes } = await extractCached(`${dir}/tsconfig.json`, REPO)
  const rows = outcomes.filter((o) => o.decl.slice(2).startsWith(`${dir}/${file}#`))
  return Object.fromEntries(rows.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status]))
}

const made: string[] = []
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})
/** The outcomes of a program of one file, and what is said of it. */
const ofText = async (text: string) => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-small-"))
  made.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", target: "es2022", types: [], allowImportingTsExtensions: true }, files: ["a.ts"] }))
  writeFileSync(join(dir, "a.ts"), text)
  const { outcomes, program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return { module: program.modules[0], messages: program.diagnostics.map((d) => d.message), codes: Object.fromEntries(outcomes.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), o.status === "refused" ? o.codes.join(",") : o.status])) }
}

describe("a module `let` that nothing writes (T-P6-325)", () => {
  it("is a constant; one that something writes is refused, wherever the write stands and whatever form it has", async () => {
    const found = await outcomesOf(DIR, "lets.ts")
    const written = ["assigned", "added", "counted", "minus", "listed", "keyed", "shorthand", "looped", "named", "nullish", "cast", "deadCode", "refusedCode", "atLoad", "inClass", "fromOutside"]
    for (const name of [...written, "empty", "old"]) expect([name, found[name]]).toEqual([name, name === "inClass" ? "TSL-E231,TSL-E244" : "TSL-E231"]) // `Writer` is refused, and code that the model does not run can write what it reads
    for (const name of ["readAssigned", "readDeadCode", "readFromOutside", "readOld"]) expect([name, found[name]]).toEqual([name, "TSL-E217"])
    // `own` writes its parameter of the same name.
    for (const name of ["kept", "readKept", "own"]) expect([name, found[name]]).toEqual([name, "extracted"])
  })

  it("the refusal names the first write", async () => {
    const { messages } = await ofText("let n = 1\nexport const read = (): number => n\nexport function add(): void {\n  n += 1\n}\n")
    expect(messages.filter((message) => message.includes("module-level"))).toEqual([expect.stringContaining("`let n` is mutable state (written at a.ts:4:3)")])
  })

  it("an `eval` in its file can write it, and it does not matter that no write is seen", async () => {
    expect(await outcomesOf(`${DIR}/eval`, "by-eval.ts")).toMatchObject({ seen: "TSL-E231", readSeen: "TSL-E217" })
  })

  it("a function that awaits may read it, and not one that something writes", async () => {
    expect(await outcomesOf(DIR, "awaits.ts")).toEqual({ steady: "extracted", moved: "TSL-E231", step: "extracted", readSteady: "extracted", readMoved: "TSL-E308", move: "TSL-E215" })
  })

  it("has the entry of a `const` where a function can read it before its line has run", async () => {
    // After the year 2100 `early` throws in Node: `n` has no value there yet. Without the test before it the file would never load, and all of it is refused (T-P6-847).
    const text = "export function read(): number { return n }\nexport const early = Date.now() > 4102444800000 ? read() : 0\nexport let n = 1\n"
    const asLet = await ofText(text)
    const asConst = await ofText(text.replace("let n", "const n"))
    expect(asLet.codes).toEqual(asConst.codes)
    // The column of `n` alone differs: `const` is two letters longer.
    const said = (module: typeof asLet.module) => module!.assumptions.map(({ id, note }) => [id, note?.replace(/a\.ts:3:\d+/, "a.ts:3")])
    const entries = said(asLet.module)
    expect(entries.filter(([id]) => /early/.test(id!)).length).toBeGreaterThan(0)
    expect(entries).toEqual(said(asConst.module))
  })

  it("is no freer than a `const`: what it holds is judged in the same way", async () => {
    const found = await outcomesOf(DIR, "objects.ts")
    expect([found["list"], found["grow"], found["made"], found["readMade"]]).toEqual([found["same"], found["growSame"], found["madeToo"], found["readMadeToo"]])
    expect(Object.values(found)).not.toContain("extracted")
  })
})

describe("a type declared in a body (T-P6-325)", () => {
  it("has no effect; an enum, a class or a function there has one and is refused", async () => {
    expect(await outcomesOf(DIR, "bodies.ts")).toEqual({
      withType: "extracted", withEnum: "TSL-E230", withConstEnum: "TSL-E230", withClass: "TSL-E230", withFunction: "TSL-E232", withAny: "TSL-E100",
    })
  })
})

describe("a default of a parameter of a constructor (T-P6-325)", () => {
  it("is read as in a function; overloads, a parameter property and a type that cannot tell `undefined` stay refused", async () => {
    expect(await outcomesOf(DIR, "defaults.ts")).toEqual({
      Plain: "extracted", "Plain.constructor": "extracted",
      Overloaded: "TSL-E121", Property: "TSL-E121",
      Unknown: "TSL-E101", "Unknown.constructor": "TSL-E230",
    })
  })
})

describe("a default export without a name (T-P6-325)", () => {
  it("a refusal that speaks of it calls it `default` too", async () => {
    const { codes, messages } = await ofText("const S: number[] = [1]\nexport default function (n: number): void { S.push(n) }\nexport function g(): number { return S.length }\n")
    expect(codes).toEqual({ S: "TSL-E244", default: "TSL-E313", g: "TSL-E217" })
    expect(messages).toContainEqual(expect.stringContaining("S holds module state that the function default, which is not extracted (a.ts:2:1) can write"))
  })

  it("a function is called `default`, and its importers find it; an arrow, a class and a generator stay refused", async () => {
    expect(await outcomesOf(DIR, "anonymous.ts")).toEqual({ default: "extracted" })
    expect(await outcomesOf(DIR, "anonymous-readers.ts")).toEqual({ callPlain: "extracted", callArrow: "TSL-E213" })
    expect(await outcomesOf(DIR, "anonymous-arrow.ts")).toEqual({ default: "TSL-E242" })
    expect(await outcomesOf(DIR, "anonymous-generator.ts")).toEqual({ default: "TSL-E238" })
    expect((await outcomesOf(DIR, "anonymous-class.ts"))["<anonymous>"]).toBe("TSL-E121")
  })

  it("a set of overloads that is refused has that name too, so its importers are told of the refusal", async () => {
    const { codes, messages } = await ofText('import own from "./a.ts"\nexport default function (a: string): string\nexport default function (a: string | number): string | number { return a }\nexport const use = (): string => own("a")\n')
    expect(codes).toEqual({ default: "TSL-E230", use: "TSL-E217" })
    expect(messages).toContainEqual(expect.stringMatching(/use uses v:a\.ts#default, and it is refused \(TSL-E230\)$/))
  })

  it("the module exports it as `default` and under no other name", async () => {
    const { module } = await ofText("export default function (): number { return 1 }\n")
    expect(module!.functions.map(({ name, exported, defaultExport, hoisted }) => ({ name, exported, defaultExport, hoisted }))).toEqual([{ name: "default", exported: true, defaultExport: true, hoisted: true }])
  })
})
