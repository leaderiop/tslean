import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { programConfig } from "./support/program-config.ts"

/** T-P6-585: where the program cannot make the name "constructor", a caller decides the key of a read, and the read is a condition of the claims. */

const root = mkdtempSync(join(tmpdir(), "tsl-caller-key-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
let folders = 0
const verdict = async (files: Readonly<Record<string, string>>, options = {}) => {
  const at = join(root, String(folders++))
  mkdirSync(at)
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(at, name)), { recursive: true })
    writeFileSync(join(at, name), text)
  }
  const compilerOptions = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [], ...options }
  writeFileSync(join(at, "tsconfig.json"), programConfig({ compilerOptions, include: ["*.ts"] }))
  const { outcomes, program: { modules, diagnostics } } = await extractTypeValid(join(at, "tsconfig.json"), { repoRoot: at })
  return {
    at,
    extracted: outcomes.filter(({ status }) => status === "extracted").map(({ decl }) => decl.split("#")[1]!),
    conditions: modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id.startsWith("a:keyed-reads.")).map(({ id }) => id.slice("a:keyed-reads.".length, -".1".length)),
    notes: modules.flatMap(({ assumptions }) => assumptions).flatMap(({ id, note }) => (id.startsWith("a:keyed-reads.") ? [note ?? ""] : [])),
    messages: diagnostics.filter(({ code }) => code === "TSL-E244").map(({ message }) => message),
  }
}

/** The shapes of qadi's twelve declarations that T-P6-461 and T-P6-498 refused, under their names. */
const LOST_OF_QADI: Readonly<Record<string, string>> = {
  "errors.ts": `export const ERROR_CODES = { AccessDenied: "ACL001", MissingResource: "ACL004" } as const
export const errorCode = (self: { readonly _tag: keyof typeof ERROR_CODES }): string => ERROR_CODES[self._tag]
export const ENFORCEMENT_ERROR_CLASSES = { AccessDenied: "denied", MissingResource: "wiringMistake" } as const
export const classifyEnforcementError = (self: { readonly _tag: keyof typeof ENFORCEMENT_ERROR_CLASSES }): "denied" | "wiringMistake" => ENFORCEMENT_ERROR_CLASSES[self._tag]
const enforcementErrorTags = ["AccessDenied", "MissingResource"] as const
export const ENFORCEMENT_ERROR_TAGS: ReadonlyArray<"AccessDenied" | "MissingResource"> = enforcementErrorTags
const enforcementDenialTags = ["AccessDenied"] as const
export const ENFORCEMENT_DENIAL_TAGS: ReadonlyArray<"AccessDenied"> = enforcementDenialTags
`,
  "metrics.ts": `type Reason = "ForeignSubject" | "Expired"
const MEANINGS: { readonly [R in Reason]: { readonly summary: string } } = { ForeignSubject: { summary: "two subjects" }, Expired: { summary: "too old" } }
export const hydrationDropMeaning = (reason: Reason): { readonly summary: string } => MEANINGS[reason]
`,
  "keys.ts": `export const sharedQuestionKeys = { subjectId: "qadi.subject_id", interpreter: "qadi.interpreter" } as const
export const SIGNATURE_MEANINGS = { AUTHORED: "authored", REVIEWED: "reviewed" } as const
`,
  // The calls of a value that a caller decides too.
  "calls.ts": `type Op = "Eq" | "Neq"
const VERDICT_OF: Record<Op, (value: unknown, reference: unknown) => boolean> = { Eq: (a, b) => a === b, Neq: (a, b) => a !== b }
export const compareVerdict = (op: Op, value: unknown, reference: unknown): boolean => VERDICT_OF[op](value, reference)
export const leafName = (leaves: { readonly [tag: string]: ((leaf: string) => string) | undefined }, tag: string, leaf: string): string | undefined => leaves[tag]?.(leaf)
export const evaluate = (table: { readonly [name: string]: (subject: string) => boolean }, name: string, subject: string): boolean | undefined => {
  const registered = table[name]
  return registered === undefined ? undefined : registered(subject)
}
export const discharge = (handler: (asked: string) => { readonly done: () => boolean }, asked: string): boolean => handler(asked).done()
`,
}
const STATE = ["ERROR_CODES", "errorCode", "ENFORCEMENT_ERROR_CLASSES", "classifyEnforcementError", "enforcementErrorTags", "ENFORCEMENT_ERROR_TAGS", "enforcementDenialTags", "ENFORCEMENT_DENIAL_TAGS", "MEANINGS", "hydrationDropMeaning", "sharedQuestionKeys", "SIGNATURE_MEANINGS"]

const START = `export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
class C { readonly v = 1 }
const h = new C() as unknown as { [k: string]: { [k: string]: (code: string) => () => void } }
`
const MADE = `const c: string = ["con", "structor"].join("")
`
/** Reads a member of a member under the key it is given, and calls it with the text. */
const RUN = `export const run = (k: string, code: string): void => { h[k]![k](code)() }
`
/** What else the program has, and what comes of `read`. */
const BESIDE: Readonly<Record<string, readonly [text: string, verdict: "conditional" | "refused"]>> = {
  "nothing": ["", "conditional"],
  "a key in sight": [`export const go = (code: string): void => run("v", code)
`, "conditional"],
  "a key that its own caller gives": [`export const go = (k: string, code: string): void => run(k, code)
`, "conditional"],
  "texts put together, with something between": ["export const label = (a: string, b: string): string => `${a}: ${b}, ` + [a, b].join(\" and \")\n", "conditional"],
  "a library that it adds to": [`declare global { interface Array<T> { readonly mine?: T } }
export const list = (n: number): string[] => Array(n).fill("a")
`, "conditional"],
  "a key that it makes": [`${MADE}export const go = (code: string): void => run(c, code)
`, "refused"],
  "a key that it makes, in a list that another function gives": [`${MADE}const keys: string[] = []
const more = (): string => keys[0]!
export const go = (code: string): void => { keys.push(c); run(more(), code) }
`, "refused"],
  "a key that it makes, or one of a caller": [`${MADE}export const go = (k: string, code: string): void => run(k || c, code)
`, "refused"],
  "a key that it cuts out of the source of an arrow function": [`const f = () => { /* constructor */ }
export const go = (code: string): void => { const s = String(f); const at = s.indexOf("/*") + 3; run(s.slice(at, at + 11), code) }
`, "refused"],
  "a key that it cuts out of the source of what can be a text or an object": [`class D { readonly v; constructor() { this.v = 1 } }
export const go = (code: string): void => { const d = D as string | object; run(String(d).split("; ")[1]!.slice(0, 11), code) }
`, "conditional"],
  "a key that a global of the host in an object makes": [`const o = { URLSearchParams }
export const go = (code: string): void => run(new o.URLSearchParams("a=%63onstructor").get("a")!, code)
`, "conditional"],
  "a key that it cuts out of the source of a function": [`class D { readonly v; constructor() { this.v = 1 } }
export const go = (code: string): void => { const s = String(D); run(s.slice(s.indexOf("; ") + 2, s.indexOf("; ") + 13), code) }
`, "refused"],
  "a key that it cuts out of a message": [`export const go = (code: string): void => { try { (C as unknown as () => void)() } catch (e) { run((e as Error).message.slice(6, 17), code) } }
`, "conditional"],
  "a key that its caller gives in two parts": [`export const go = (a: string, b: string, code: string): void => run(a + b, code)
`, "conditional"],
}
/** Programs that make the name in a way that the source does not show: the entry names the place. */
const OPEN: Readonly<Record<string, readonly [text: string, lines: string]>> = {
  "the message of an error": [`export const go = (code: string): void => { try { (C as unknown as () => void)() } catch (e) { const s = (e as Error).message; run(s.slice(6, 17), code) } }
`, "a.ts:5,6"],
  "the source of an unknown value": [`class D { readonly v; constructor() { this.v = 1 } }
export const go = (code: string): void => { const d: unknown = D; const s = String(d); run(s.slice(s.indexOf("; ") + 2, s.indexOf("; ") + 13), code) }
`, "a.ts:5,6"],
  "the global object, by a key": [`export const go = (code: string): void => run(new globalThis["URLSearchParams"]("a=%63onstructor").get("a")!, code)
`, "a.ts:5,6"],
  "a global of the host": [`export const go = (code: string): void => run(new URLSearchParams("a=%63onstructor").get("a")!, code)
`, "a.ts:5,6"],
}

const evaluate = (at: string, call: (code: string) => string): string => {
  const file = pathToFileURL(join(at, "a.ts")).href
  const code = `import(${JSON.stringify(file)}).then((m) => { m.S.v = 2 })`
  const caller = `const a = await import(${JSON.stringify(file)}); ${call(JSON.stringify(code))}; await new Promise((done) => setTimeout(done, 200)); console.log(a.read())`
  return runCommand(process.execPath, ["--input-type=module", "--eval", caller]).stdout.trim()
}

describe("a key that a caller decides", () => {
  it("keeps the twelve declarations of qadi", async () => {
    const { extracted } = await verdict(LOST_OF_QADI)
    expect(STATE.filter((name) => !extracted.includes(name))).toEqual([])
  })

  it.each(Object.entries(BESIDE))("a program that has %s", async (_, [text, expected]) => {
    const { at, extracted, conditions, notes } = await verdict({ "a.ts": START + RUN + text })
    expect({ extracted: extracted.includes("read"), condition: conditions.includes("read") }).toEqual({ extracted: expected === "conditional", condition: expected === "conditional" })
    for (const note of notes) {
      expect(note).toContain("The read at a.ts:5 gives no member that its object has only from its prototype, such as `constructor`, and nothing of Node that loads or runs code")
      expect(note).toContain("It is not known whether these places give it such a key: a.ts:5")
      expect(note).toContain("call a value the source does not show: a.ts:5")
    }
    // The condition is false where the caller gives "constructor": the claim holds under it only.
    expect(evaluate(at, (code) => `a.run("constructor", ${code})`)).toBe("2")
  })

  it.each(Object.entries(OPEN))("a key that comes out of %s is a condition, and the entry names the place", async (_, [text, lines]) => {
    const { at, extracted, notes } = await verdict({ "a.ts": START + RUN + text })
    expect(extracted).toContain("read")
    expect(notes[0]).toContain(`It is not known whether these places give it such a key: ${lines}.`)
    expect(evaluate(at, (code) => `a.go(${code})`)).toBe("2")
  })

  it("a class whose constructor the compiler may write is one of the places", async () => {
    const { notes } = await verdict({ "a.ts": START + RUN }, { useDefineForClassFields: false })
    expect(notes[0]).toContain("It is not known whether these places give it such a key: a.ts:3,5.")
  })

  it("the claim about the state carries the condition, not the function that reads, which has no model", async () => {
    const { extracted, conditions } = await verdict({ "a.ts": START + RUN })
    expect(extracted).not.toContain("run")
    expect(conditions).toContain("read")
    expect(conditions).toContain("S")
  })
})

const HANDED = "export const kept = (): unknown => ({ a: h[c] })\n"
const CALLED = (name: string): string => `export const ${name} = (f: (s: string) => unknown, s: string): unknown => { const g: any = f; return [g][0](s) }\n`

describe("the refusal says how many reads and calls there are", () => {
  it.each([
    ["none where it names all", HANDED + CALLED("one"), undefined],
    ["the calls", HANDED + CALLED("one") + CALLED("two"), "These are the first of 1 such read and 2 such calls. "],
    ["the reads", HANDED + HANDED.replace("kept", "more") + CALLED("one"), "These are the first of 2 such reads and 1 such call. "],
  ])("%s", async (_, text, counted) => {
    const message = (await verdict({ "a.ts": START + MADE + text })).messages.find((each) => each.includes(": S holds"))
    expect(message).toContain("The program calls a value that the source does not show, at a.ts:")
    if (counted === undefined) expect(message).not.toContain("These are the first of")
    else expect(message).toContain(counted)
    expect(message).toContain("The program makes that name itself, at a.ts:5:19; where no place does, the reads are a condition of the claims and refuse nothing. ")
  })

  it("and how many places make the name", async () => {
    const message = (await verdict({ "a.ts": START + MADE + HANDED + CALLED("one") + "export const pair = (a: string, b: string): string => a + b\n" })).messages.find((each) => each.includes(": S holds"))
    expect(message).toContain("the first of 2 such places")
  })
})

it("an object of a caller can have a method that makes the name: no place of the project does, and the entry names the caller", async () => {
  // Node calls the method and gives it its own `inspect`.
  const { at, conditions, notes } = await verdict({ "a.ts": START + RUN + "export const show = (o: { key: string }, code: string): void => { console.log(o); run(o.key, code) }\n" })
  expect([...conditions].sort()).toEqual(["S", "read"])
  expect(notes[0]).toContain("It is not known whether these places give it such a key: a.ts:5. A caller, a package or the host can give one, too.")
  const file = pathToFileURL(join(at, "a.ts")).href
  const script = `const a = await import(${JSON.stringify(file)})
    const o = { key: "v", [Symbol.for("nodejs.util.inspect.custom")](_d, _o, inspect) { const s = inspect(function () {}.prototype, { showHidden: true }); const i = s.indexOf("tructor") - 4; o.key = s.slice(i, i + 11) || "v"; return o.key } }
    a.show(o, ${JSON.stringify(`import(${JSON.stringify(file)}).then((m) => { m.S.v = 2 })`)}); await new Promise((d) => setTimeout(d, 100)); console.log(a.read())`
  expect(runCommand(process.execPath, ["--input-type=module", "--eval", script]).stdout.trim().split("\n")).toEqual(["constructor", "2"])
})

it.each<readonly [what: string, name: string, isPlace: boolean, files: Readonly<Record<string, string>>, options: object]>([
  ["a file of the project", "./d.ts", false, { "d.ts": "export const w = 1" }, {}],
  ["a package", "pkg", false, { "node_modules/pkg/index.d.ts": "export declare const w: string", "node_modules/pkg/package.json": `{ "name": "pkg", "version": "1.0.0", "types": "index.d.ts" }` }, {}],
  ["a declaration beside data", "./d", true, { "d.d.ts": "declare const d: { w: string }; export = d", "d.json": `{ "w": "x" }` }, {}],
  ["a declaration beside a file of JavaScript", "./d.js", true, { "d.d.ts": "export declare const w: string", "d.js": "export const w = 'x'" }, {}],
  ["a module that the project only declares", "mine/d", true, { "m.d.ts": `declare module "mine/d" { export const w: string }` }, {}],
  ["data under a name of the paths", "data", true, { "d.json": `{ "w": "x" }` }, { resolveJsonModule: true, paths: { data: ["./d.json"] } }],
])("an import of %s is one of the places where the source does not show what it is", async (_, name, isPlace, files, options) => {
  const { notes } = await verdict({ "a.ts": `import * as d from "${name}"\nexport const w = (): unknown => d\n` + START + RUN, ...files }, { module: "ESNext", ...options })
  expect(notes[0]).toContain(`such a key: a.ts:${isPlace ? "1," : ""}7. A caller`)
})

it("a file of which TypeScript knows nothing is one of the places", async () => {
  const { notes } = await verdict({ "a.ts": `import "./side.js"\n` + START + RUN, "side.js": "globalThis.w = 1" })
  expect(notes[0]).toContain("such a key: a.ts:1,6. A caller")
})
