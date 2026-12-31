import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { HARMLESS } from "../src/silenced-errors.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-762: under a comment that silences an error of TypeScript a value can have another type than its place, and all that is said of the
 * program rests on the types. TypeScript itself says where, without the comments. */

const directories: string[] = []
afterAll(() => {
  for (const directory of directories) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
interface Judged {
  /** `extracted`, or `refused` with the codes; ` no throw` after it where the TSIR says that no run throws. */
  readonly of: (declaration: string) => string | undefined
  readonly messages: readonly string[]
  readonly node: Readonly<Record<string, string>>
}
const OPTIONS = { target: "es2024", module: "esnext", moduleResolution: "bundler", lib: ["es2024"], strict: true, noEmit: true, types: [], allowImportingTsExtensions: true }

/** Extracts a project of `files`, and asks Node for each of `calls` (a module and an expression of its exports `m`). `//!` stands for the comment. */
async function judged(files: Files, calls: Readonly<Record<string, readonly [file: string, expression: string]>> = {}, comment = "// @ts-ignore", more: object = {}): Promise<Judged> {
  const root = mkdtempSync(join(tmpdir(), "tsl-silenced-"))
  directories.push(root)
  const put = (name: string, text: string): void => {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text.replaceAll("//!", comment))
  }
  put("package.json", '{"type":"module"}')
  put("tsconfig.json", programConfig({ compilerOptions: { ...OPTIONS, ...more }, include: ["src/**/*"] }))
  for (const [name, text] of Object.entries(files)) put(name.startsWith("node_modules/") ? name : `src/${name}`, text)
  const asked = Object.entries(calls).map(([name, [file, expression]]) => [name, pathToFileURL(join(root, "src", file)).href, expression])
  const script = `const all = {}
for (const [name, url, expression] of ${JSON.stringify(asked)}) {
  try { const m = await import(url); all[name] = String(new Function("m", "return " + expression)(m)) } catch (error) { all[name] = error.name }
}
console.log(JSON.stringify(all))`
  const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script])
  expect(code, stderr).toBe(0)
  const { outcomes, program } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
  const functions = new Map(program.modules.flatMap((module) => module.functions).map((fn) => [String(fn.id), fn]))
  return {
    node: JSON.parse(stdout) as Record<string, string>,
    messages: program.diagnostics.map(({ message }) => message),
    of: (declaration) => {
      const id = `v:src/${declaration}`
      const outcome = outcomes.find(({ decl }) => decl === id || decl === `t:src/${declaration}`)
      const fn = functions.get(id)
      return outcome === undefined ? undefined : [outcome.status, ...outcome.codes, ...(fn !== undefined && fn.throws === null && !fn.effects.throws ? ["no throw"] : [])].join(" ")
    },
  }
}

/** Each form: the type of the parameter `v`, the value that it gets, the expression under the comment, the type of the result, and what Node gives. */
const FORMS: Readonly<Record<string, readonly [type: string, value: string, expression: string, result: string, node: string]>> = {
  mapText: ['string', '"t"', "[1, 2].map(v).length", "number", "TypeError"],
  filterText: ['string', '"t"', "[1, 2].filter(v).length", "number", "TypeError"],
  flatMapText: ['string', '"t"', "[1, 2].flatMap(v).length", "number", "TypeError"],
  reduceText: ['string', '"t"', "[1, 2].reduce(v, 0)", "number", "TypeError"],
  someNumber: ["number", "5", "[1, 2].some(v)", "boolean", "TypeError"],
  everyText: ['string', '"t"', "[1, 2].every(v)", "boolean", "TypeError"],
  findNull: ["null", "null", "[1, 2].find(v) === 1", "boolean", "TypeError"],
  sortedByText: ['string', '"t"', "[2, 1].toSorted(v).length", "number", "TypeError"],
  fromByNumber: ["number", "5", "Array.from([1, 2], v).length", "number", "TypeError"],
  mapPerhaps: ["((x: number) => number) | undefined", "undefined", "[1, 2].map(v).length", "number", "TypeError"],
  mapNothing: ["number", "1", "[v, 2].map().length", "number", "TypeError"],
  keysOfNothing: ["number", "1", "Object.keys().length + v", "number", "TypeError"],
  padEndBig: ["bigint", "2n", '"ab".padEnd(v)', "string", "TypeError"],
  padStartBig: ["bigint", "2n", '"ab".padStart(v)', "string", "TypeError"],
  padEndPerhapsBig: ["number | bigint", "2n", '"ab".padEnd(v)', "string", "TypeError"],
  charAtBig: ["bigint", "1n", '"ab".charAt(v)', "string", "TypeError"],
  charCodeAtBig: ["bigint", "1n", '"ab".charCodeAt(v)', "number", "TypeError"],
  sliceBig: ["bigint", "1n", '"ab".slice(v)', "string", "TypeError"],
  substringBig: ["bigint", "1n", '"ab".substring(v)', "string", "TypeError"],
  listSliceBig: ["bigint", "1n", "[1, 2].slice(v).length", "number", "TypeError"],
  atBig: ["bigint", "1n", "[1, 2].at(v)", "number | undefined", "TypeError"],
  floorBig: ["bigint", "2n", "Math.floor(v)", "number", "TypeError"],
  maxBig: ["bigint", "2n", "Math.max(1, v)", "number", "TypeError"],
  powBig: ["bigint", "2n", "Math.pow(2, v)", "number", "TypeError"],
  fromCharCodeBig: ["bigint", "2n", "String.fromCharCode(v)", "string", "TypeError"],
  callPerhaps: ["(() => number) | undefined", "undefined", "v()", "number", "TypeError"],
  receiverPerhaps: ["(string) | undefined", "undefined", "v.padEnd(3)", "string", "TypeError"],
  fieldPerhaps: ["{ readonly a?: { readonly b: number } }", "{}", "v.a.b", "number", "TypeError"],
  ownFunction: ["bigint", "1n", "padded(v)", "string", "TypeError"],
  wrongResult: ['string', '"x"', "v", "number", "x"],
  // Node takes these, and the type is false all the same.
  joinNumber: ["number", "1", "[1, 2].join(v)", "string", "112"],
  splitNumber: ["number", "1", '"a1b".split(v).length', "number", "2"],
  padEndNull: ["number | null", "null", '"ab".padEnd(v)', "string", "ab"],
}
const formsFile = (): string =>
  [
    "export const padded = (x: number): string => \"ab\".padEnd(x)",
    ...Object.entries(FORMS).map(([name, [type, , expression, result]]) => `export function ${name}(v: ${type}): ${result} {\n  //!\n  return ${expression}\n}`),
    "export const plain = (n: number): number => n + 1",
    "export const usesPadEndBig = (v: bigint): string => padEndBig(v)",
    "",
  ].join("\n")

describe.each(["// @ts-ignore", "// @ts-expect-error"])("a wrong value under `%s` (T-P6-762)", (comment) => {
  let answers: Judged
  beforeAll(async () => {
    answers = await judged({ "forms.ts": formsFile() }, Object.fromEntries(Object.entries(FORMS).map(([name, [, value]]) => [name, ["forms.ts", `m.${name}(${value})`]])), comment)
  })

  it.each(Object.keys(FORMS))("%s is refused, whatever Node gives", (name) => {
    expect(answers.node[name]).toBe(FORMS[name]![4])
    expect(answers.of(`forms.ts#${name}`)).toBe("refused TSL-E254")
  })

  it("the rest of the file keeps its answer, with the function that got the wrong value: that callers pass values of the declared types is an assumption by name", () => {
    expect(answers.of("forms.ts#padded")).toBe("extracted no throw")
    expect(answers.of("forms.ts#plain")).toBe("extracted no throw")
  })

  it("who uses a refused declaration is refused, and the reason has the words of TypeScript", () => {
    expect(answers.of("forms.ts#usesPadEndBig")).toBe("refused TSL-E217")
    expect(answers.messages).toContainEqual(expect.stringMatching(/TS2345 at src\/forms\.ts:\d+: Argument of type 'bigint' is not assignable to parameter of type 'number'/))
  })
})

/** An error that stands outside of a function: the file with it is `at.ts`, and `user.ts` has no comment. */
const PLACES: Readonly<Record<string, Files>> = {
  "the value of a constant": { "at.ts": '//!\nexport const at: number = "x"', "user.ts": 'import { at } from "./at.ts"\nexport const f = (): number => at' },
  "a declared field": { "at.ts": 'export interface Base { readonly width: number }\n//!\nexport interface At extends Base { readonly width: bigint }', "user.ts": 'import type { At } from "./at.ts"\nexport const f = (a: At): At => a' },
  "a type alias": { "at.ts": "export interface Box<T extends number> { readonly held: T }\n//!\nexport type At = Box<string>", "user.ts": 'import type { At } from "./at.ts"\nexport const f = (a: At): string => a.held' },
  "a class that does not fit": { "at.ts": "export interface Base { readonly width: number }\nexport class At implements Base {\n  //!\n  readonly width: bigint = 1n\n}", "user.ts": 'import type { Base } from "./at.ts"\nexport const f = (a: Base): number => a.width' },
  "a method": { "at.ts": 'export class At {\n  static pad(v: bigint): string {\n    //!\n    return "ab".padEnd(v)\n  }\n}\nexport const n = 1', "user.ts": 'import { n } from "./at.ts"\nexport const f = (): number => n' },
  "a signature without a body": { "at.ts": '//!\nexport declare function at(x: NotThere): number\nexport const n = 1', "user.ts": 'import { n } from "./at.ts"\nexport const f = (): number => n' },
  "a statement that runs when the file is loaded": { "at.ts": "//!\nMath.floor(1n)\nexport const n = 1", "user.ts": 'import { n } from "./at.ts"\nexport const f = (): number => n' },
  "a function that runs at once": { "at.ts": "export const at = ((): number => {\n  //!\n  return Math.floor(1n)\n})()\nexport const n = 1", "user.ts": 'import { n } from "./at.ts"\nexport const f = (): number => n' },
  "an import of a file that is not there": { "at.ts": '//!\nimport { gone } from "./gone.ts"\nexport const n = 1', "user.ts": 'import { n } from "./at.ts"\nexport const f = (): number => n' },
  "`import type`": { "at.ts": '//!\nexport const at: { readonly a: number } = { a: "x" }', "user.ts": 'import type { at } from "./at.ts"\nexport const f = (a: typeof at): number => a.a' },
  'the type `import("…")`': { "at.ts": '//!\nexport const at: { readonly a: number } = { a: "x" }', "user.ts": 'export const f = (a: typeof import("./at.ts").at): number => a.a' },
  "`export … from`": { "at.ts": '//!\nexport const at: number = "x"\nexport const n = 1', "by.ts": 'export { n } from "./at.ts"', "user.ts": 'import { n } from "./by.ts"\nexport const f = (): number => n' },
  "`export *`": { "at.ts": '//!\nexport const at: number = "x"\nexport const n = 1', "by.ts": 'export * from "./at.ts"', "user.ts": 'import { n } from "./by.ts"\nexport const f = (): number => n' },
  "a chain over two files, by a type that the last one does not name": { "at.ts": '//!\nexport const at: number = "x"\nexport interface Held { readonly a: number }', "one.ts": 'import type { Held } from "./at.ts"\nexport const one = (h: Held): Held => h', "two.ts": 'import { one } from "./one.ts"\nexport const two = one', "user.ts": 'import type { two } from "./two.ts"\nexport const f = (a: ReturnType<typeof two>): number => a.a' },
}
describe("an error that stands outside of a function (T-P6-762)", () => {
  it.each(Object.entries(PLACES))("%s: each declaration of the file and of a file that reaches it is refused, and no other", async (_, files) => {
    const { of } = await judged({ ...files, "apart.ts": "export const apart = (n: number): number => n" })
    expect(of("user.ts#f")).toMatch(/^refused .*TSL-E254/)
    expect(of("apart.ts#apart")).toBe("extracted no throw")
  })

  const C = "export interface Pt { x: number }\nexport const xOf = (p: Pt): number => p.x"
  it.each<[string, Files]>([
    ['`declare module "./c.ts"` in a file that c.ts does not import', { "c.ts": C, "d.ts": 'import "./c.ts"\ndeclare module "./c.ts" {\n  interface Pt {\n    //!\n    x: string\n  }\n}' }],
    ["`declare global`", { "c.ts": C, "d.ts": 'export {}\ndeclare global {\n  interface Array<T> {\n    //!\n    readonly length: string\n  }\n}' }],
    ["a file that reaches the error by itself and has `declare module` beside it", { "c.ts": C, "d.ts": 'import "./c.ts"\ninterface Base { readonly w: number }\n//!\ninterface Bad extends Base { readonly w: string }\ndeclare module "./c.ts" {\n  interface Pt { readonly z: Bad }\n}' }],
    ["a file with `declare module` that imports the type with the error", { "c.ts": C, "e.ts": 'interface Base { readonly w: number }\n//!\nexport interface Bad extends Base { readonly w: string }', "d.ts": 'import "./c.ts"\nimport type { Bad } from "./e.ts"\ndeclare module "./c.ts" {\n  interface Pt { readonly z: Bad }\n}' }],
    ["a file that is no module and takes the type by `import(…)`", { "c.ts": "export const xOf = (p: Shared): string => p.w", "e.ts": 'interface Base { readonly w: number }\n//!\nexport interface Bad extends Base { readonly w: string }', "g.ts": 'type Shared = import("./e.ts").Bad' }],
    ["a file that is no module", { "c.ts": C, "d.ts": '//!\nconst shared: number = "x"' }],
  ])("%s: each declaration of the project is refused", async (_, files) => {
    expect((await judged(files, {}, undefined, { moduleDetection: "auto" })).of("c.ts#xOf")).toMatch(/^refused .*TSL-E254/)
  })

  it("a state that is written with a wrong value stays refused, with its readers", async () => {
    const { of } = await judged({
      "state.ts": "export const box = { x: 1 }\nexport const list: number[] = []\nexport const table = new Map<string, number>()\nexport const readsBox = (): number => box.x\nexport const readsList = (): number => list.length\nexport const readsTable = (): number => table.size",
      "load.ts": 'import { box, list } from "./state.ts"\n//!\nbox.x = "text"\n//!\nlist.push("text")',
      "written.ts": 'import { table } from "./state.ts"\nexport function write(): void {\n  //!\n  table.set("a", "text")\n}',
    })
    expect(of("written.ts#write")).toMatch(/^refused/)
    for (const name of ["readsBox", "readsList", "readsTable"]) expect(of(`state.ts#${name}`), name).toMatch(/^refused/)
  })
})

describe("an error in the signature of a function (T-P6-762)", () => {
  it("refuses the function and who calls it; who takes a type of it alone has the declared type", async () => {
    const { of } = await judged({ "a.ts": 'export function f(\n  //!\n  x: number = "x",\n): string {\n  return "ab".padEnd(x)\n}\nexport const calls = (): string => f()\nexport const takes = (x: NonNullable<Parameters<typeof f>[0]>): number => x + 1\nexport const given = (s: ReturnType<typeof f>): number => s.length' })
    expect([of("a.ts#f"), of("a.ts#calls"), of("a.ts#takes"), of("a.ts#given")]).toEqual(["refused TSL-E254", "refused TSL-E217", "extracted no throw", "extracted no throw"])
  })
})

/** What a function gives without a `return`, or before a value is there. */
const NOTHING: Readonly<Record<string, readonly [source: string, call: string, node: string]>> = {
  "a variable that is read before a value is written": ["export function f(n: number): number {\n  let a: number | null\n  if (n > 0) a = null\n  //!\n  return a === null ? 7 : 8\n}", "m.f(0)", "8"],
  "a `return` without a value": ["export function f(n: number): number {\n  if (n > 0) return 5\n  //!\n  return\n}", "m.f(0)", "undefined"],
  "an empty body at the type `null`": ["//!\nexport const f = (n: number): null => {}", "m.f(0)", "undefined"],
  "a body with an end at the type `null`": ["//!\nexport const f = (n: number): null => {\n  if (n > 0) return null\n}", "m.f(0)", "undefined"],
  "a parameter that is left out": ["const isNull = (a: number | null): number => (a === null ? 7 : 8)\nexport function f(n: number): number {\n  //!\n  return isNull()\n}", "m.f(0)", "8"],
  "an arrow that is called before it is there": ["//!\nexport const f: number = later(1)\nexport const later = (n: number): number => n + 1", "m.f", "ReferenceError"],
  "a function expression that is called before it is there": ["//!\nexport const f: number = later(1)\nexport const later = function (n: number): number { return n + 1 }", "m.f", "ReferenceError"],
  "an arrow that is read before it is there": ["//!\nexport const f: (n: number) => number = later\nexport const later = (n: number): number => n + 1", "m.f", "ReferenceError"],
  "an arrow further right in the same statement": ["//!\nexport const f: number = later(1), later = (n: number): number => n + 1", "m.f", "ReferenceError"],
}
describe("a value that is not there (T-P6-762)", () => {
  it.each(Object.entries(NOTHING))("%s", async (_, [source, call, node]) => {
    const { of, node: ran } = await judged({ "a.ts": source }, { f: ["a.ts", call] })
    expect(ran.f).toBe(node)
    expect(of("a.ts#f")).toMatch(/^refused .*TSL-E254/)
  })
})

const DIFF = "function diff(a: number, b?: number | null): number\nfunction diff(a: number | null, b: number): number\nfunction diff(a: number | null, b?: number | null): number { return (a ?? 0) - (b ?? 0) }\n"
/** A call that fits no overload, with whether it is accepted. */
const OVERLOADS: Readonly<Record<string, readonly [source: string, call: string, node: string, accepted: boolean]>> = {
  "it fits the implementation, as in tempo": [`${DIFF}export function f(a: number | null, b?: number | null): number {\n  //!\n  return diff(a, b) / 2\n}`, "m.f(null, 4)", "-2", true],
  "an argument does not fit the implementation": [`${DIFF}export function f(a: bigint): number {\n  //!\n  return diff(a, 1)\n}`, "m.f(1n)", "TypeError", false],
  "the result is another one": ['function pick(a: number): number\nfunction pick(a: string): string\nfunction pick(a: number | string): number | string { return a }\nexport function f(a: number | string): number {\n  //!\n  return pick(a)\n}', 'm.f("x")', "x", false],
  "an argument is missing": [`function add(a: number, b: number): number\nfunction add(a: number, b: number, c: number): number\nfunction add(a: number, b: number, c?: number): number { return a + b + (c ?? 0) }\nexport function f(a: number): number {\n  //!\n  return add(a)\n}`, "m.f(1)", "NaN", false],
  "the implementation takes `any`": ['function pad(a: number): string\nfunction pad(a: number, b: string): string\nfunction pad(a: any, b?: string): string { return "ab".padEnd(a, b) }\nexport function f(a: bigint): string {\n  //!\n  return pad(a)\n}', "m.f(2n)", "TypeError", false],
  "an argument is spread": [`${DIFF}export function f(a: readonly [number | null, number | null]): number {\n  //!\n  return diff(...a)\n}`, "m.f([null, 4])", "-4", false],
  "the error is in an argument": [`${DIFF}export function f(a: number, b: bigint): number {\n  //!\n  return diff(a, Math.floor(b))\n}`, "m.f(1, 1n)", "TypeError", false],
  "a second error stands beside it": [`${DIFF}export function f(a: number | null, b: number | null, c: bigint): number {\n  //!\n  return diff(a, b) + Math.floor(c)\n}`, "m.f(null, null, 1n)", "TypeError", false],
  "the overloads are of the library": ['export function f(a: string | number): string {\n  //!\n  return "ab".replace(a, "c")\n}', "m.f(1)", "ab", false],
  // Its result is a boolean on both sides, and the branch would narrow by the overload that does not fit. Such a set is refused itself (TSL-E230).
  "an overload is a predicate": ['function is(a: number, b: string): a is 1\nfunction is(a: number | null, b: number): boolean\nfunction is(a: number | null, b: number | string): boolean { return a !== null || b === 0 }\nexport function f(a: number | null, b: number | string): boolean {\n  //!\n  return is(a, b)\n}', "m.f(null, 0)", "true", false],
  "the function is a parameter": ["export function f(diff: { (a: number, b: null): number; (a: null, b: number): number }, a: number | null, b: number | null): number {\n  //!\n  return diff(a, b)\n}", "m.f((a, b) => a.x, null, null)", "TypeError", false],
}
describe("a call that fits no overload (T-P6-762)", () => {
  it.each(Object.entries(OVERLOADS))("%s", async (_, [source, call, node, isAccepted]) => {
    const { of, node: ran } = await judged({ "a.ts": source }, { f: ["a.ts", call] })
    expect(ran.f).toBe(node)
    expect(of("a.ts#f")).toMatch(isAccepted ? /^extracted/ : /^refused/)
  })
})

/** For each number of the list a program with that error, and what Node gives. */
const LISTED: Readonly<Record<number, readonly [source: string, call: string, node: string]>> = {
  2367: ['export function f(a: number, b: string): number {\n  //!\n  if (a === b) return a\n  return -1\n}', 'm.f(1, "1")', "-1"],
  2678: ['export function f(a: "x" | "y"): number {\n  switch (a) {\n    //!\n    case "z": return a.length\n    default: return 1\n  }\n}', 'm.f("x")', "1"],
  6133: ["export function f(a: number): number {\n  //!\n  const b = a + 1\n  return a\n}", "m.f(1)", "1"],
  6138: ["export class C {\n  //!\n  constructor(private readonly a: number) {}\n}\nexport const f = (n: number): number => n", "", ""],
  6192: ['//!\nimport { a, b } from "./other.ts"\nexport const f = (n: number): number => n', "m.f(1)", "1"],
  6196: ["//!\ninterface Unused { readonly a: number }\nexport const f = (n: number): number => n", "m.f(1)", "1"],
  6198: ["export function f(p: { readonly a: number; readonly b: number }): number {\n  //!\n  const { a, b } = p\n  return 1\n}", "m.f({ a: 1, b: 2 })", "1"],
  6199: ["export function f(n: number): number {\n  //!\n  let a: number, b: number\n  return n\n}", "m.f(1)", "1"],
  7027: ["export function f(n: number): number {\n  return n\n  //!\n  n + 1\n}", "m.f(1)", "1"],
  7028: ["export function f(n: number): number {\n  //!\n  unused: for (const x of [1, 2]) if (x > n) return x\n  return n\n}", "m.f(1)", "2"],
  7016: ['//!\nimport { loose } from "untyped"\nexport const f = (n: number): number => n\nexport const g = (): number => loose()', "m.f(1)", "1"],
}
describe("the errors after which each value has its type (T-P6-762)", () => {
  it("each number of the list has a program", () => expect(Object.keys(LISTED).map(Number).sort()).toEqual([...HARMLESS.keys()].sort()))

  it.each(Object.entries(LISTED))("TS%s", async (code, [source, call, node]) => {
    const files = { "a.ts": source, "other.ts": "export const a = 1\nexport const b = 2", "node_modules/untyped/package.json": '{"name":"untyped","type":"module","main":"index.js"}', "node_modules/untyped/index.js": 'export const loose = () => "x"' }
    const more = { noUnusedLocals: true, noUnusedParameters: true, allowUnreachableCode: false, allowUnusedLabels: false }
    // The error is there without the comment, or the row shows nothing.
    await expect(judged(files, {}, "//", more)).rejects.toThrow(`TS${code}`)
    const { of, node: ran } = await judged(files, call === "" ? {} : { f: ["a.ts", call] }, undefined, more)
    if (call !== "") expect(ran.f).toBe(node)
    expect(of("a.ts#f")).not.toContain("TSL-E254")
    if (code !== "7016") return
    expect(of("a.ts#f")).toBe("extracted no throw")
    expect(of("a.ts#g")).toMatch(/^refused/)
  })
})

/** The checker keeps the length 0 after the `push`, so it takes the comparison as one without overlap, and Node finds the two equal. */
const PUSHED = "const xs: number[] = []\n  if (xs.length !== 0) return \"a\"\n  xs.push(1)\n  "
describe("a comparison without overlap that is true in Node (T-P6-762)", () => {
  it.each<[string, string, string, RegExp]>([
    ["the branch gives a text", `//!\n  if (xs.length === 1) return "yes"\n  return "no"`, "yes", /^extracted no throw$/],
    ["the branch gives the operand", `//!\n  if (xs.length === 1) return xs.length\n  return "no"`, "1", /^refused/],
    ["the branch hands the operand on", `//!\n  if (xs.length === 1) return "ab".padEnd(xs.length)\n  return "no"`, "ab", /^refused/],
    ["a `case`", `switch (xs.length) {\n    //!\n    case 1: return xs.length\n    default: return "no"\n  }`, "1", /^refused/],
  ])("%s", async (_, body, node, answer) => {
    const { of, node: ran } = await judged({ "a.ts": `export function f(): string {\n  ${PUSHED}${body}\n}` }, { f: ["a.ts", "m.f()"] })
    expect(ran.f).toBe(node)
    expect(of("a.ts#f")).toMatch(answer)
  })
})

describe("what was refused, or covered by an assumption with a name, before (T-P6-762)", () => {
  it.each<[string, string, RegExp]>([
    ["a cast to `any`", 'export const f = (v: bigint): string => "ab".padEnd(v as any)', /^refused .*TSL-E100/],
    ["a parameter of type `any`", 'export const f = (v: any): string => "ab".padEnd(v)', /^refused .*TSL-E100/],
    ["a cast through `unknown`", 'export const f = (v: bigint): string => "ab".padEnd(v as unknown as number)', /^refused .*TSL-E101/],
    ["a cast to `never`", 'export const f = (v: bigint): string => "ab".padEnd(v as never)', /^refused .*TSL-E116/],
    ["a cast to a part of a union", 'export const f = (v: bigint | number): string => "ab".padEnd(v as number)', /^extracted/],
    ["a predicate that lies", 'const isNumber = (v: bigint | number): v is number => true\nexport const f = (v: bigint | number): string => (isNumber(v) ? "ab".padEnd(v) : "")', /^extracted/],
  ])("%s", async (_, source, answer) => expect((await judged({ "a.ts": source })).of("a.ts#f")).toMatch(answer))
})

describe("where the error stands (T-P6-762)", () => {
  it("a comment that ends a block, two comments in a line, and an error over several lines refuse the function that has them, and not the next one", async () => {
    const { of } = await judged({
      "a.ts": 'export function block(v: bigint): string {\n  /* more\n     @ts-ignore */\n  return "ab".padEnd(v)\n}\nexport const next = (n: number): number => n\nexport function two(v: bigint): string {\n  /* one */ // @ts-ignore @ts-ignore\n  return "ab".padEnd(v) + "ab".charAt(v)\n}\nexport const after = (n: number): number => n\nexport function lines(v: bigint): string {\n  return "ab"\n    .padEnd(\n      // @ts-ignore\n      v,\n    )\n}\nexport const last = (n: number): number => n\n',
    })
    expect(["block", "two", "lines"].map((name) => of(`a.ts#${name}`))).toEqual(Array(3).fill("refused TSL-E254"))
    expect(["next", "after", "last"].map((name) => of(`a.ts#${name}`))).toEqual(Array(3).fill("extracted no throw"))
  })
})
