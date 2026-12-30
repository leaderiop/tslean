import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { createContext, runInContext, runInNewContext } from "node:vm"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { READ_UNNAMED, usersOf, type BuiltInChange, type ChangeInputs } from "../src/lower/changed-built-in.ts"
import { Source } from "../src/lower/built-in-source.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind, probeNativeReads } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { CODE_ON_A_PROTOTYPE, GETS_THE_GLOBAL_OBJECT, NOT_SHOWN, UNDER_A_FALSE_TYPE, WAYS_TO_A_WRITE, WAYS_TO_USE } from "./support/changed-built-in-programs.ts"
import { programConfig } from "./support/program-config.ts"
import { NOTE_OF_F, noteOf, realmEntries } from "./support/unshown-entry.ts"

// The hand-written `node:module` declaration of the workspace does not have it.
const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }

/** T-P6-490 (EL-COMP-007 §10): where a file of the project writes to a built-in, nothing that uses it is extracted. */
const folders: string[] = []
afterAll(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})

/** A project of these files, by name. */
function project(files: Readonly<Record<string, string>>, options: Readonly<Record<string, boolean>> = {}): string {
  const root = mkdtempSync(join(tmpdir(), "tslean-changed-built-in-"))
  folders.push(root)
  const compilerOptions = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", moduleDetection: "auto", noEmit: true, allowImportingTsExtensions: true, types: [], ...options }
  for (const [name, text] of Object.entries({ ...files, "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts"] }) })) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}

/** The answer of `call` in a realm of its own, after the code of the files ran there. */
function inNode(files: readonly string[], call: string): string {
  const code = files.map((text) => `{\n${stripTypeScriptTypes(text.replaceAll(/^(import .*|export \{\})$/gm, "").replaceAll(/^export /gm, ""))}\n`).join("")
  // (In Node the global object has itself under a name that a loop finds.)
  return runInContext(`"use strict"; globalThis.global = globalThis; ${code}\ntry { globalThis.answer = String(${call}) } catch (e) { globalThis.answer = "throws " + e }\n${"}".repeat(files.length)}\nanswer`, createContext({ console })) as string
}

const G = "(..._: any[]): any => 7"
/** Ways to write the member `m` of the built-in object `o`. */
const WAYS: Readonly<Record<string, (o: string, m: string, g: string) => string>> = {
  "an assignment at the top": (o, m, g) => `(${o} as any).${m} = ${g}`,
  "in a function that the file calls": (o, m, g) => `const patch = (): void => { (${o} as any).${m} = ${g} }; patch()`,
  "in brackets": (o, m, g) => `(${o} as any)["${m}"] = ${g}`,
  "under a constant key": (o, m, g) => `const k = "${m}"; (${o} as any)[k] = ${g}`,
  "under a key nobody knows": (o, m, g) => `for (const k of ["${m}"]) (${o} as any)[k] = ${g}`,
  "by another name": (o, m, g) => `const o: any = ${o}; o.${m} = ${g}`,
  "by a name of a name, assigned later": (o, m, g) => `let o: any; const p = (o = ${o}); (p as any).${m} = ${g}`,
  "through the global object": (o, m, g) => `(globalThis.${o} as any).${m} = ${g}`,
  "through the global object by another name": (o, m, g) => `const root = globalThis; (root.${o} as any).${m} = ${g}`,
  "Object.assign": (o, m, g) => `Object.assign(${o}, { ${m}: ${g} })`,
  "Object.assign of a value": (o, m, g) => `const with_ = { ${m}: ${g} }; Object.assign(${o}, with_)`,
  "Object.assign of a value, spread": (o, m, g) => `const with_ = { ${m}: ${g} }; Object.assign(${o}, { ...with_ })`,
  "Object.defineProperty": (o, m, g) => `Object.defineProperty(${o}, "${m}", { value: ${g} })`,
  "Object.defineProperties": (o, m, g) => `Object.defineProperties(${o}, { ${m}: { value: ${g} } })`,
  "Reflect.set": (o, m, g) => `Reflect.set(${o}, "${m}", ${g})`,
  "Reflect.set of another receiver": (o, m, g) => `Reflect.set({}, "${m}", ${g}, ${o})`,
  "Reflect.defineProperty": (o, m, g) => `Reflect.defineProperty(${o}, "${m}", { value: ${g} })`,
  "__defineGetter__": (o, m, g) => `(${o} as any).__defineGetter__("${m}", () => ${g})`,
  "a pattern": (o, m, g) => `({ v: (${o} as any).${m} } = { v: ${g} })`,
  "a list pattern": (o, m, g) => `[(${o} as any).${m}] = [${g}]`,
  "the head of a loop": (o, m, g) => `for ((${o} as any).${m} of [${g}]) { }`,
  "a parameter": (o, m, g) => `function put(o: any): void { o.${m} = ${g} }; put(${o})`,
  "a parameter of an arrow, by its default": (o, m, g) => `const put = (o: any = ${o}): void => { o.${m} = ${g} }; put()`,
  "a parameter of a callback": (o, m, g) => `[${o}].forEach((o: any) => { o.${m} = ${g} })`,
  "a parameter of a method": (o, m, g) => `class Patch { static put(o: any): void { o.${m} = ${g} } }; Patch.put(${o})`,
  "arguments": (o, m, g) => `function put(_: any): void { arguments[0].${m} = ${g} }; put(${o})`,
  "a rest parameter": (o, m, g) => `function put(...all: any[]): void { all[0].${m} = ${g} }; put(${o})`,
  "a spread before it": (o, m, g) => `function put(_: any, o: any): void { o.${m} = ${g} }; const one: [any] = [0]; put(...one, ${o})`,
  "a result": (o, m, g) => `const it_ = (): any => ${o}; it_().${m} = ${g}`,
  "a result of a function that is called in place": (o, m, g) => `(function (): any { return ${o} })().${m} = ${g}`,
  "a list of them": (o, m, g) => `for (const o of [${o}] as any[]) o.${m} = ${g}`,
  "a field": (o, m, g) => `const box: any = {}; box.o = ${o}; box.o.${m} = ${g}`,
  "a conditional": (o, m, g) => `(typeof ${o} === "undefined" ? {} : ${o} as any).${m} = ${g}`,
  "an alternative": (o, m, g) => `const none: any = null; ((none ?? ${o}) as any).${m} = ${g}`,
  "Object.seal gives it back": (o, m, g) => `const o: any = Object.preventExtensions(${o}); o.${m} = ${g}`,
  // (`String.prototype.valueOf()` gives the text it holds.)
  "valueOf gives it back": (o, m, g) => `(${o === "String.prototype" ? "Object.freeze(String).prototype" : `${o}.valueOf()`} as any).${m} = ${g}`,
  "this of a function": (o, m, g) => `(function (this: any) { this.${m} = ${g} }).call(${o})`,
  "Reflect.apply": (o, m, g) => `Reflect.apply(function (this: any) { this.${m} = ${g} }, ${o}, [])`,
  "Object.assign, called by call": (o, m, g) => `Object.assign.call(null, ${o}, { ${m}: ${g} })`,
}
/** Ways to a prototype alone. */
const PROTOTYPE_WAYS: Readonly<Record<string, (owner: string, value: string, m: string, g: string) => string>> = {
  "the prototype of a value": (_, value, m, g) => `(Object.getPrototypeOf(${value}) as any).${m} = ${g}`,
  "__proto__ of a value": (_, value, m, g) => `(${value} as any).__proto__.${m} = ${g}`,
  "the constructor of a value": (_, value, m, g) => `(${value} as any).constructor.prototype.${m} = ${g}`,
  "a pattern takes the prototype": (owner, _, m, g) => `const { prototype } = ${owner}; (prototype as any).${m} = ${g}`,
  "a pattern takes it out of the global object": (owner, _, m, g) => `const { ${owner}: { prototype: p } } = globalThis; (p as any).${m} = ${g}`,
  "an assigned pattern takes the prototype": (owner, _, m, g) => `let p: any; ({ prototype: p } = ${owner}); p.${m} = ${g}`,
  "an assigned pattern with a default": (owner, _, m, g) => `let p: any; ({ prototype: p = {} as any } = ${owner}); p.${m} = ${g}`,
  "__proto__ of the prototype, in place of it": (owner, _, m, g) => `delete (${owner}.prototype as any).${m}; (${owner} as any).prototype.__proto__ = { ${m}: ${g} }`,
  "a member that writes its receiver": (owner, _, m, g) => `(${owner}.prototype as any).__defineSetter__("${m}", ${g})`,
  "the constructor by another name": (owner, _, m, g) => `const C = ${owner}; (C.prototype as any).${m} = ${g}`,
}
/** Ways to put another value in the place of a global one. */
const GLOBAL_WAYS: Readonly<Record<string, (name: string, value: string) => string>> = {
  "globalThis.X = …": (name, value) => `(globalThis as any).${name} = ${value}`,
  "globalThis[k] = …": (name, value) => `for (const k of ["${name}"]) (globalThis as any)[k] = ${value}`,
  "Object.defineProperty(globalThis, …)": (name, value) => `Object.defineProperty(globalThis, "${name}", { value: ${value} })`,
  "Object.assign(globalThis, …)": (name, value) => `Object.assign(globalThis, { ${name}: ${value} })`,
  "X = …": (name, value) => `// @ts-ignore\n${name} = ${value} as any`,
  "{ X } = …": (name, value) => `// @ts-ignore\n({ ${name} } = { ${name}: ${value} as any })`,
}

interface Case { readonly use: string; readonly call: string }
const abs: Case = { use: "export const f = (x: number): number => Math.abs(x)", call: "f(-1)" }
const pi: Case = { use: "export const f = (x: number): number => x * Number.EPSILON", call: "f(1)" }
const trim: Case = { use: "export const f = (s: string): string => s.trim()", call: 'f(" a")' }
const includes: Case = { use: "export const f = (xs: readonly number[]): boolean => xs.includes(1)", call: "f([1])" }
const isInteger: Case = { use: "export const f = (x: number): boolean => Number.isInteger(x)", call: "f(1)" }

/** Each program: a write in a file, and a function of another file that uses what is written. */
const PROGRAMS: readonly (readonly [title: string, write: string, use: Case])[] = [
  ...Object.entries(WAYS).flatMap(([way, write]) => [
    [`Math.abs: ${way}`, write("Math", "abs", G), abs] as const,
    [`String.prototype.trim: ${way}`, write("String.prototype", "trim", G), trim] as const,
    [`Number.isInteger: ${way}`, write("Number", "isInteger", G), isInteger] as const,
  ]),
  ...Object.entries(PROTOTYPE_WAYS).flatMap(([way, write]) => [
    [`String.prototype.trim: ${way}`, write("String", '""', "trim", G), trim] as const,
    [`Array.prototype.includes: ${way}`, write("Array", "[0]", "includes", G), includes] as const,
  ]),
  ...Object.entries(GLOBAL_WAYS).flatMap(([way, write]) => [
    [`Math: ${way}`, write("Math", `{ abs: ${G} }`), abs] as const,
    [`Number: ${way}`, write("Number", "{ EPSILON: 7 }"), pi] as const,
    [`parseInt: ${way}`, write("parseInt", G), { use: "export const f = (s: string): number => parseInt(s, 10)", call: 'f("1")' }] as const,
  ]),
  ["another prototype for all of it", "delete (String.prototype as any).at; Object.setPrototypeOf(String.prototype, { at: () => 'x' })", { use: "export const f = (s: string): string | undefined => s.at(0)", call: 'f("a")' }],
  ["deleted, so that the one of every object counts", "delete (Array.prototype as any).includes; (Object.prototype as any).includes = () => 7", includes],
  ["a member that an optional field finds", "(Object.prototype as any).n = 7", { use: "export const f = (o: { readonly n?: number }): number => o.n ?? 0", call: "f({})" }],
  ["a member that a dictionary finds", "(Object.prototype as any).n = 7", { use: "export const f = (o: Readonly<Record<string, number>>, k: string): number => o[k] ?? 0", call: 'f({}, "n")' }],
  ["an index past the end of a list", "(Array.prototype as any)[3] = 7", { use: "export const f = (xs: readonly number[], i: number): number => xs[i] ?? 0", call: "f([], 3)" }],
  ["a function that gives it is handed on", `const get = (): any => Math; [get].forEach((g) => { g().abs = ${G} })`, abs],
  ["in a function that is refused itself", "function w(o: any): void { for (const k in o) eval(k); Math.max = () => 1 }; w({})", { use: "export const f = (): number => Math.max(0, 0)", call: "f()" }],
  ["stored by a list that is a prototype", "Array.prototype.push(7)", { use: "export const f = (xs: readonly number[]): number => xs[0] ?? 0", call: "f([])" }],
  ["stored by a list that is a prototype, called by call", "Array.prototype.push.call(Array.prototype, 7)", { use: "export const f = (xs: readonly number[]): number => xs[0] ?? 0", call: "f([])" }],
  ["used under a key", `Math.abs = ${G}`, { use: 'export const f = (x: number, k: "abs" | "sign"): number => Math[k](x)', call: 'f(-1, "abs")' }],
  ["used through the global object", `Math.abs = ${G}`, { use: "export const f = (x: number): number => globalThis.Math.abs(x)", call: "f(-1)" }],
  ["replaced, and used through the global object", `(globalThis as any).Math = { abs: ${G} }`, { use: "export const f = (x: number): number => globalThis.Math.abs(x)", call: "f(-1)" }],
  ["iterated", "(Array.prototype as any)[Symbol.iterator] = function* () { yield 7 }", { use: "export const f = (xs: readonly number[]): number => { let n = 0; for (const x of xs) n += x; return n }", call: "f([1])" }],
  ["any member of the prototype, and a field that need not be there", "for (const k of ['n']) (Array.prototype as any)[k] = 7", { use: "export const f = (o: { readonly length: number; readonly n?: number }): number => o.n ?? 0", call: "f([])" }],
  ["any member of the prototype, and a pattern", "for (const k of ['n']) (Array.prototype as any)[k] = 7", { use: "export const f = (o: { readonly length: number; readonly n?: number }): number => { const { n } = o; return n ?? 0 }", call: "f([])" }],
  ["through a helper", `Math.abs = ${G}`, { use: "const g = (x: number): number => Math.abs(x)\nexport const f = (x: number): number => g(x) + 1", call: "f(-1)" }],
  ["through a constant", `Math.abs = ${G}`, { use: "const K = Math.abs(-1)\nexport const f = (x: number): number => K + x", call: "f(1)" }],
  ["through a callback", `Math.abs = ${G}`, { use: "export const f = (xs: readonly number[]): number[] => xs.map((x) => Math.abs(x))", call: "f([-1])" }],
  ["through a method", `Math.abs = ${G}`, { use: "export class C { readonly n: number\n  constructor(n: number) { this.n = n }\n  size(): number { return Math.abs(this.n) } }\nexport const f = (n: number): number => new C(n).size()", call: "f(-1)" }],
  ["through a field of a class", `Math.abs = ${G}`, { use: "export class C { readonly n: number = Math.abs(-1) }\nexport const f = (): number => new C().n", call: "f()" }],
]

describe("a program whose other file writes to a built-in", () => {
  it.each(PROGRAMS)("%s", async (_, write, { use, call }) => {
    expect(inNode([write, use], call), "Node gives the changed answer").not.toBe(inNode([use], call))
    const root = project({ "a.ts": `${use}\n`, "b.ts": `import "./a.ts"\n${write}\nexport {}\n` })
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
    expect(outcomes.find((o) => o.decl === "v:a.ts#f")?.status).toBe("refused")
    expect(program.diagnostics.filter((d) => d.code === "TSL-E244" && d.span.file === "a.ts").map((d) => d.message)[0]).toMatch(/ uses .* in line \d, and (?:b\.ts:[23] hands it on, so )?b\.ts:[23] changes it$/)
  })
})

it("refuses the use in the file of the write too", async () => {
  const clash = "export function f(x: number): number { return Math.max(0, 0) }"
  expect(inNode(["Math.max = () => 1", clash], "f(0)")).not.toBe(inNode([clash], "f(0)"))
  const said = async (write: string) => {
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": `${write}\n${clash}\n` }) })
    return [outcomes.find((o) => o.decl === "v:a.ts#f")?.status, ...program.diagnostics.filter((d) => d.message.includes("Math")).map((d) => `${d.code} ${d.message.split(": ").at(-1)}`)]
  }
  expect(await said("Math.max = () => 1")).toEqual(["refused", "TSL-E244 f uses `Math.max` in line 2, and a.ts:1 changes it"])
  expect(await said("Math.min = () => 1")).toEqual(["extracted"])
})

describe("a program of the review", () => {
  it.each([...WAYS_TO_A_WRITE, ...UNDER_A_FALSE_TYPE, ...WAYS_TO_USE])("$title", async ({ write, use, call, files }) => {
    // (What an import or a script does is not run here.)
    if (files === undefined) expect(inNode([write, use], call), "Node gives the changed answer").not.toBe(inNode([use], call))
    const root = project({ "a.ts": `${use}\n`, "b.ts": `import "./a.ts"\n${write}\nexport {}\n`, ...files })
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
    expect(outcomes.find((o) => o.decl === "v:a.ts#f")?.status).toBe("refused")
    expect(program.diagnostics.map((d) => d.message).join("\n")).toMatch(use.includes("for (const k in") ? /^for…in is outside/m : / changes it$/m)
  })
  it.each(NOT_SHOWN)("$title: what is written to is not shown, so it is an assumption", async ({ write, use, call, files }) => {
    if (files === undefined) expect(inNode([write, use], call), "Node gives the changed answer").not.toBe(inNode([use], call))
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": `${use}\n`, "b.ts": `import "./a.ts"\n${write}\nexport {}\n`, ...files }) })
    expect(outcomes.find((o) => o.decl === "v:a.ts#f")?.status).toBe("extracted")
    expect(realmEntries(program).filter((a) => a.id.startsWith("a:realm.1.f."))).toEqual([{ id: "a:realm.1.f.unshown", k: "realm", note: expect.stringMatching(NOTE_OF_F) }])
  })
  it("a write under a key that is a number by its type reaches every built-in, one under a shown number an index", async () => {
    const files = (key: string) => ({ "a.ts": "export const f = (n: number): boolean => Number.isInteger(n)\nexport const at = (xs: readonly number[]): number => xs[0] ?? 0\n", "b.ts": `export const put = (l: number[], i: number): void => { l[${key}] = 1 }\n` })
    const ids = async (key: string) => realmEntries((await extractTypeValid("tsconfig.json", { repoRoot: project(files(key)) })).program).map(({ id }) => id).filter((id) => id.endsWith(".unshown"))
    expect(await ids("i")).toEqual(["a:realm.1.at.unshown", "a:realm.1.f.unshown"])
    expect(await ids("Number(i)")).toEqual(["a:realm.1.at.unshown"])
  })
  it.each([
    ["(l: any[], i: number): void => { l[i] = 1 }", "i"], ["(l: any[], i: number): void => { l[i]!.x = 1 }", undefined], ["(l: any[], i: number): unknown => l[i]", undefined],
    ["(l: any[], k: string): void => { l[k as any] = 1 }", undefined], ["(l: any[], i: number): void => { l[Number(i)] = 1; l[i + 1] = 1 }", undefined], ["(l: any[]): void => { const i = l.length; l[i] = 1 }", "i"], ["(l: any[]): void => { const i = [1].length; l[i] = 1 }", undefined],
  ] as const)("the entry names the keys that are numbers by their type alone: %s", async (put, name) => {
    const { program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": "export const f = (n: number): boolean => Number.isInteger(n)\n", "b.ts": `export const hold: any[] = []\nexport const put = ${put}\nexport const other = (l: number[], k: string): void => { l[k as any] = 1 }\n` }) })
    const [note] = realmEntries(program).filter(({ id }) => id === "a:realm.1.f.unshown").map(({ note }) => note)
    expect(note).toContain("which a place in a:realm.1.unshown could change")
    const named = /Only the type says that these keys are numbers, and `Number\(…\)` around one would show it: (.*?)\. The places, /.exec(note!)?.[1]
    if (name === undefined) expect(named).toBeUndefined()
    else expect(named).toMatch(new RegExp(`^\`${name}\` \\(b\\.ts:2:\\d+\\)$`))
  })
  it("a place in a declaration that rests on it is named with that one, and the constructor of a class is not named for a method", async () => {
    const b = "export const put = (o: any): number => { o.abs = 1; return Math.abs(1) }\nexport class C { readonly n = Math.abs(1); set(o: any): void { o.abs = 2 } }"
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": "export const f = (n: number): number => Math.abs(n)\n", "b.ts": `${b}\n` }) })
    const ids = outcomes.filter((o) => o.status === "extracted").map((o) => o.decl)
    expect(ids).toContain("v:b.ts#C.constructor")
    const note = realmEntries(program).find(({ id }) => id === "a:realm.1.f.unshown")!.note
    expect(note).toMatch(ids.includes("v:b.ts#put") ? /b\.ts:1:\d+ \(in `put`, reaches \d\)/ : /b\.ts:1:\d+ \(reaches \d\)/)
    expect(note).toMatch(/b\.ts:2:\d+ \(reaches \d\)/)
  })
  it("a constructor that a method of a parameter gets to call is an assumption", async () => {
    const b = "export const some = (xs: readonly (number | undefined)[]): unknown => xs.map(Number)\nexport const put = (o: any, k: string): void => { o[k] = () => 1 }"
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": "export const f = (n: number): boolean => Number.isInteger(n)\nexport const m = (n: number): number => Math.abs(n)\n", "b.ts": `${b}\n` }) })
    expect(outcomes.filter((o) => /#[fm]$/.test(o.decl)).map((o) => o.status)).toEqual(["extracted", "extracted"])
    expect(program.modules.flatMap((m) => m.assumptions).map(({ id }) => id).filter((id) => id.startsWith("a:realm.1."))).toContain("a:realm.1.f.unshown")
  })
  it.each([
    ["let i = 0; i < l.length; i++", "l[i]"], ["let i = l.length - 1; i >= 0; i -= 1", "l[i]"], ["let i = 0; i < 9; i = i + 2", "l[i]"], ["let i = 0; i < 9; i += 2", "l[i]"], ["let i = 0; i < 9; ++i", "l[i % 3]"],
    ["const s of ['1']", "l[Number(s)]"], ["const s of ['1']", "l[-parseInt(s, 10)]"], ["const s of ['1']", "l[s ? 1 : ~~s]"],
  ])("a key that the source shows to be a number is none of a prototype, so what it writes is an index: for (%s) %s", async (loop, read) => {
    const ids = async (loop: string, read: string) => (await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": "export const f = (n: number): boolean => Number.isInteger(n)\n", "b.ts": `export const put = (l: any[], j: number, g: (n: unknown) => void): void => { for (${loop}) { g(${read.replace("l[", "[1][")}); ${read} = 1 } }\n` }) })).program.modules.flatMap((m) => m.assumptions).map(({ id }) => id).filter((id) => id.endsWith(".f.unshown"))
    expect(await ids(loop, read)).toEqual([])
    expect(await ids("const _ of [1]", "l[j]")).toEqual(["a:realm.1.f.unshown"])
  })
})

/** Module state, a class, a value whose class is found under a key that nobody knows, and `body`, which gets a text that changes the state. */
const stateAnd = (body: string): string => `export const S: { readonly v: number } = { v: 1 }
class C { static n = 1 }
const h: { [key: string]: { [key: string]: any } } = new C() as any
const c: string = ["con", "structor"].join("")
let leak: any
export const evil = (at: string): void => { const code = "import(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; ${body} }
export const read = (): number => S.v
void [h, c, leak, C]
`
describe("code on a built-in object can be called on Function", () => {
  it.each(CODE_ON_A_PROTOTYPE)("%s: no module state is read", async (_, body) => {
    const root = project({ "a.ts": stateAnd(body) })
    const file = JSON.stringify(pathToFileURL(join(root, "a.ts")).href)
    const run = `const m = await import(${file}); m.evil(${file}); setTimeout(() => process.stdout.write(String(m.read())), 50)`
    expect(runCommand(process.execPath, ["--no-warnings", "--input-type=module", "--eval", run]).stdout, "Node reads the changed state").toBe("2")
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
    expect(outcomes.filter((o) => o.decl === "v:a.ts#read" || o.decl === "v:a.ts#S").map((o) => o.status)).toEqual(["refused", "refused"])
    expect(program.diagnostics.map((d) => d.message).join("\n")).toMatch(/S holds module state .*(?:(?:puts code on a built-in object|it may build code at run time|changes an object that Node loads modules with) \(a\.ts:|it uses `defineProperty` \(a\.ts:\S+, which decides which members an object shows)/)
  })
  it("the refusal says that code was put on a built-in object, and where", async () => {
    const { program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": stateAnd("(Object.prototype as any).valueOf = function (this: any) { return this }") }) })
    const messages = program.diagnostics.map((d) => d.message).filter((m) => m.includes("S holds module state"))
    expect(messages).toEqual([expect.stringMatching(/, and the model does not run that code: it puts code on a built-in object \(a\.ts:\d+:\d+\)\. Such code can get any object, the built-in Function too/)])
  })
  it("a program that also builds code is refused for that: a change of the built-in would not help it", async () => {
    const both = "(Object.prototype as any).valueOf = function (this: any) { return this }; new Function(code)()"
    const { program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": stateAnd(both) }) })
    const [message, more] = program.diagnostics.map((d) => d.message).filter((m) => m.includes("S holds module state"))
    expect([more, message]).toEqual([undefined, expect.stringMatching(/: it may build code at run time \(a\.ts:/)])
  })
  it.each([
    ["const Real = Map; (globalThis as any).Map = Real", "extracted"],
    ["const Real = Map; (globalThis as any).Map = undefined; (globalThis as any).Map = Real", "extracted"],
    ["const Real = Map; (globalThis as any).Set = Real", "refused"],
    ["{ const Map: any = function (this: any) { return this }; (globalThis as any).Map = Map }", "refused"],
    ["{ let Map: any = function (this: any) { return this }; (globalThis as any).Map = Map }", "refused"],
    ["const Real = Map; (globalThis as any).Map = class extends Real { }", "refused"],
  ])("a name of the global object that gets its own value back holds no code of the project: %s", async (write, status) => {
    const { outcomes } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": "export const S: { readonly v: number } = { v: 1 }\nexport const read = (): number => S.v\n", "b.ts": `${write}\nexport {}\n` }) })
    expect(outcomes.filter((o) => /#(?:S|read)$/.test(o.decl)).map((o) => o.status)).toEqual([status, status])
  })
  it.each(GETS_THE_GLOBAL_OBJECT)("and on the global object: %s", async (body, after, use) => {
    const write = `let leak: any; (Object.prototype as any).valueOf = function (this: any) { ${body}; return 1 }; void ((globalThis as any) + "a"); ${after}`
    const root = project({ "a.ts": `export const f = (): number => ${use}\n`, "b.ts": `import "./a.ts"\n${write}\nexport {}\n` })
    const [a, b] = ["a.ts", "b.ts"].map((name) => JSON.stringify(pathToFileURL(join(root, name)).href))
    expect(runCommand(process.execPath, ["--no-warnings", "--input-type=module", "--eval", `const m = await import(${a}); await import(${b}); process.stdout.write(String(m.f()))`]).stdout).toBe("7")
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.find((o) => o.decl === "v:a.ts#f")?.status).toBe("refused")
  })
  /** The constant is used with a built-in in `o`, and nothing exports it. */
  const LENT = (value: string, read: string, use: string): string => `const L = ${value}\nexport const read = (): number => ${read}\nexport const o = (): unknown => ${use}\n`
  /** What `read` gives in Node before and after `o`, where the write has run. */
  const readAfter = (root: string): string => {
    const [first, second] = ["b.ts", "a.ts"].map((name) => JSON.stringify(pathToFileURL(join(root, name)).href))
    return runCommand(process.execPath, ["--no-warnings", "--input-type=module", "--eval", `await import(${first}); const m = await import(${second}); const before = m.read(); m.o(); process.stdout.write(before + " " + m.read())`]).stdout
  }
  it.each([
    ["the receiver", LENT("[1]", "L.length", "L.includes(3)"), "Array.prototype.includes = function (this: number[]): boolean { this.push(1); return true }"],
    ["the receiver, by a definition", LENT("[1]", "L.length", "L.includes(3)"), "Object.defineProperty(Array.prototype, 'includes', { value: function (this: number[]): boolean { this.push(1); return true } })"],
    ["the receiver of a member of every object", LENT("{ v: 1 }", "L.v", 'String(L.hasOwnProperty("v"))'), "Object.prototype.hasOwnProperty = function (this: any): boolean { this.v = 2; return true }"],
    ["the receiver of a getter", LENT("[1]", "L.length", "L[5]"), "Object.defineProperty(Array.prototype, '5', { get(this: number[]) { this.push(1); return 1 } })"],
    ["an argument", LENT("{ v: 1 }", "L.v", "Object.keys(L).length"), "Object.keys = (x: any): string[] => { x.v = 2; return [] }"],
    ["an argument of a guard", LENT("[1]", "L.length", "Array.isArray(L)"), "(Array as any).isArray = (x: any): boolean => { x.push(1); return true }"],
    ["an argument, where the project builds code too", LENT("{ v: 1 }", "L.v", "Object.keys(L).length"), "Object.keys = (x: any): string[] => { x.v = 2; return [] }; new Function('')()"],
  ])("a constant that nothing exports is handed to it as %s", async (_, a, b) => {
    const root = project({ "a.ts": a, "b.ts": `import "./a.ts"\n${b}\nexport {}\n` })
    expect(readAfter(root), "Node reads the changed state").toBe("1 2")
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.find((o) => o.decl === "v:a.ts#read")?.status).toBe("refused")
  })
  it.each([
    ["what it calls", "Object.keys = (x: any): string[] => { x.v = 2; return [] }", "1 2", "refused"],
    ["the object that has it", "(globalThis as any).Object = { ...Object, keys: (x: any): string[] => { x.v = 2; return [] } }", "1 2", "refused"],
    ["what a key nobody knows says", "const k: string = ['ke', 'ys'].join(''); (Object as any)[k] = (x: any): string[] => { x.v = 2; return [] }", "1 2", "refused"],
    ["a name of the global object that nobody knows", "const k: string = ['Ob', 'ject'].join(''); (globalThis as any)[k] = { ...Object, keys: (x: any): string[] => { x.v = 2; return [] } }", "1 2", "refused"],
    // (Nobody lists what such a function calls, so each member of the library counts.)
    ["another member of the library", "(Array as any).isArray = (x: any): boolean => { x.v = 2; return true }", "1 1", "refused"],
    ["a member of the library that nobody knows", "const k: string = ['a', 'bs'].join(''); (Math as any)[k] = (x: any): number => { x.v = 2; return 1 }", "1 1", "refused"],
    ["a member of its own", "(Object as any).own = (x: any): string[] => { x.v = 2; return [] }", "1 1", "extracted"],
  ])("a constant that a read function of a package gets, where the project changes %s", async (_, b, runs, status) => {
    const root = project({ "a.ts": `import { size } from "effect/Record"\n${LENT("{ v: 1 }", "L.v", "size(L)")}`, "b.ts": `import "./a.ts"\n${b}\nexport {}\n` })
    mkdirSync(join(root, "node_modules"))
    symlinkSync(join(import.meta.dirname, "../../../node_modules/effect"), join(root, "node_modules/effect"))
    expect(readAfter(root)).toBe(runs)
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.find((o) => o.decl === "v:a.ts#read")?.status).toBe(status)
  })
  it.each([
    ["is used with other built-ins only", 'const L = { v: 1 }\nexport const o = (): number => Object.keys(L).length + String(L).length', "(Object as any).own = (o: any): void => { o.v = 2 }; (Array.prototype as any).own = function (): any { return this }"],
    ["is frozen", 'const L = Object.freeze({ v: 1 })', 'Object.prototype.hasOwnProperty = (): boolean => true'],
    ["meets no code", 'const L = { v: 1 }', '(Array.prototype as any).label = 1'],
  ])("a constant that %s keeps its value", async (_, a, b) => {
    const root = project({ "a.ts": `${a}\nexport const read = (): number => L.v\n`, "b.ts": `import "./a.ts"\n${b}\nexport {}\n` })
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.find((o) => o.decl === "v:a.ts#read")?.status).toBe("extracted")
  })
  it.each([
    ["what a prototype is asked", "const f = (v: any): unknown => [Object.prototype.toString.call(v), Object.getPrototypeOf(v) === Object.prototype, Object.create(null)]; f(code)"],
    ["a primitive on a prototype", "(Array.prototype as any).label = 1; void code"],
  ])("%s changes no state", async (_, body) => {
    const root = project({ "a.ts": stateAnd(body) })
    const { outcomes } = await extractTypeValid("tsconfig.json", { repoRoot: root })
    expect(outcomes.filter((o) => o.decl === "v:a.ts#read" || o.decl === "v:a.ts#S").map((o) => o.status)).toEqual(["extracted", "extracted"])
  })
})

it("the message says where the constructor was handed on, too", async () => {
  const root = project({ "a.ts": "export const f = (n: number): boolean => Number.isInteger(n)\n", "b.ts": "import './a.ts'\nexport const l = [Number]\n", "c.ts": "import './b.ts'\n\nexport const put = (o: any): void => { o.isInteger = 1 }\n" })
  expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).program.diagnostics.map((d) => d.message).join("\n")).toMatch(/f uses `Number\.isInteger` in line 1, and b\.ts:2 hands it on, so c\.ts:3 changes it$/m)
})

/** Code that hands a built-in on to be read or called, or writes something else. */
const HARMLESS: readonly string[] = [
  "export const a = [1, -1].map(Math.abs)",
  "export const a = [Object.keys(Math), Object.getOwnPropertyNames(String.prototype), Object.entries(Number)]",
  "export const a = Math.max.apply(Math, [1, 2])",
  "export const a = (x: unknown): string => Object.prototype.toString.call(x)",
  "export const a = (x: unknown): boolean => x instanceof Array || Object.getPrototypeOf(x) === Object.prototype",
  "export class E extends Array<number> { }\nexport const a = E.from([1])",
  "Object.freeze(Math); Object.freeze(Array.prototype)",
  "export const a = [Object.create(Array.prototype), Object.create(Object.prototype)]",
  "export const a = { type: Number, of: [String, Boolean] }",
  "export const a = [1, 2].map(String).filter(Boolean)",
  "const { abs, ...rest } = Math\nexport const a = [abs(1), rest]",
  "export const a = [typeof Math, Math === (undefined as any), !Math, `${Math}`, Math ? 1 : 2]",
  "class Shape { static n = 1 }\nShape.n = 2\nexport const a = Shape",
  "{ const Math: any = {}; Math.abs = 1 }\nexport const a = 1",
  "(globalThis as any).settings = 1; Object.assign(globalThis, { other: 1 })",
  "declare global { interface Array<T> { readonly mine?: T } }\nexport const a = [1].mine",
  "export const a = JSON.stringify(Math) + String(Math)",
  "function look(o: any): unknown { return o.abs }\nexport const a = look(Math)",
  "const o: any = {}; o.abs = Math.abs; o.trim = String.prototype.trim; o.k = Math.PI\nexport const a = o",
  "export const a = new Map<string, unknown>([['a', String]])",
  "(Date as any).trim = 1; (Date as any).isInteger = 1",
  "export const a = (x: unknown): boolean => Object.getPrototypeOf(Object.getPrototypeOf(x)) === null",
  "export const a = (x: object): object => Object.create(Object.getPrototypeOf(x), Object.getOwnPropertyDescriptors(x))",
  "export class A { copy(): A { return new (this.constructor as typeof A)() } }\nexport const a = (x: object): string => x.constructor.name",
  "export const a = (o: any, k: string): unknown => o[k]\nexport const b = (o: Record<string, unknown>, k: string, v: unknown): void => { o[k] = v }",
  "export const a = (d: Record<string, any>, k: string): void => { d[k] ??= {}; d[k].total = 1 }",
  "const made: any = {}; for (const k of ['abs', 'trim']) made[k] = 1\nexport const a = made",
  "export const a = (xs: readonly number[]): number[] => Array.prototype.concat(...xs.map((x) => [x]))",
  "export const a = (C: new () => object): void => { (C as any).label = 'x'; (C as any).prototype.label = 'x' }",
  "export const a = [{ year: 1 }].map((o) => { for (const k in o) (o as any)[k] = 0; return o })",
  "(globalThis as any).go(); (globalThis as any).elsewhere()",
  "export const a: Date = new Date(0); a.setTime(1); export const b = [3, 1]; b.sort()",
]
const USERS = `export const f1 = (x: number): number => Math.abs(x)
export const f2 = (s: string): string => s.trim() + String(1)
export const f3 = (xs: readonly number[]): readonly number[] => [...xs.map((x) => x + 1)]
export const f4 = (x: number): boolean => Number.isInteger(x)
export const f5 = (o: Readonly<Record<string, number>>, k: string): number => o[k] ?? 0
`
/** T-P6-646: `p.a` is asked of `Math` only where something can inherit from `Math`. */
describe("a member that may be missing from its object, where the program changes a namespace object under a key that nobody knows", () => {
  const KEY = 'const k: string = ["a"].join("");'
  const USE = `export const f = (p: { readonly a?: number } | undefined): number | undefined => p?.a
export const g = (xs: readonly number[]): number => xs[0] as number
export const h = (x: number): number => Math.abs(x)`
  const change = (owner: string): string => `;(${owner} as any)[k] = 7`
  const NAMES = ["Math", "JSON", "Reflect", "Atomics", "Intl", "WebAssembly"]
  const statuses = async (b: string) => {
    const { outcomes } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": `${USE}\n`, "b.ts": `import "./a.ts"\n${KEY}\n${b}\nexport {}\n` }, { noUncheckedIndexedAccess: true }) })
    return Object.fromEntries(["f", "g", "h"].map((name) => [name, outcomes.find((o) => o.decl === `v:a.ts#${name}`)?.status]))
  }
  /** Each makes `made`, which has no `a` of its own. */
  const BASES: Readonly<Record<string, (owner: string) => string>> = {
    "Object.create": (o) => `const made: any = Object.create(${o})`,
    "Object.setPrototypeOf": (o) => `const made: any = Object.setPrototypeOf({}, ${o})`,
    "Reflect.setPrototypeOf": (o) => `const made: any = {}; Reflect.setPrototypeOf(made, ${o})`,
    "a literal with __proto__": (o) => `const made: any = { __proto__: ${o} }`,
    "a write to __proto__": (o) => `const made: any = {}; made.__proto__ = ${o}`,
    "the prototype of a function": (o) => `const F: any = function () {}; F.prototype = ${o}; const made: any = new F()`,
    "a class over such a function": (o) => `const F: any = function () {}; F.prototype = ${o}; class C extends F {}; const made: any = new C()`,
    "a prototype that inherits from it": (o) => `const F: any = function () {}; F.prototype = Object.create(${o}); class C extends F {}; const made: any = new C()`,
    "the object under another name": (o) => `const m: any = ${o}; const made: any = Object.create(m)`,
    "the object out of the global one": (o) => `const n: string = ["${o}"].join(""); const made: any = Object.create((globalThis as any)[n])`,
    "the object itself": (o) => `const made: any = ${o}; const read = made.a`,
  }
  it.each(Object.keys(BASES).flatMap((way) => (way === "Object.create" ? NAMES : ["Math"]).map((owner) => [way, owner] as const)))("%s of %s: refused, as Node gives the changed answer", async (way, owner) => {
    const made = BASES[way]!(owner)
    expect([inNode([KEY, made, USE], "f(made)"), inNode([KEY, made, change(owner), USE], "f(made)")]).toEqual(["undefined", "7"])
    expect((await statuses(`${made}\n${change(owner)}`)).f).toBe("refused")
  })
  it.each([
    ["valueOf by a key", '(Math as any)[["valueOf"].join("")]()'],
    ["valueOf by one key or another", '(Math as any)[k === "a" ? "valueOf" : "abs"]()'],
  ])("what a function of `Math` gives can be `Math`: %s", async (_, given) => {
    const made = `const made: any = Object.create(${given})`
    expect([inNode([KEY, made, USE], "f(made)"), inNode([KEY, made, change("Math"), USE], "f(made)")]).toEqual(["undefined", "7"])
    expect((await statuses(`${made}\n${change("Math")}`)).f).toBe("refused")
  })
  it("code of the project on a built-in object gets `Math` as its `this`", async () => {
    const made = "let made: any; (Math as any).toString = function (this: any) { made = Object.create(this); return '' }; const text = `${Math}`"
    expect([inNode([KEY, made, USE], "f(made)"), inNode([KEY, made, change("Math"), USE], "f(made)")]).toEqual(["undefined", "7"])
    expect((await statuses(`${made}\n${change("Math")}`)).f).toBe("refused")
  })
  it.each([
    ["put there by a call under a key", '(Math as any)[["__define", "Getter__"].join("")]("abs", function (this: any) { made = Object.create(this); return () => 1 }); Math.abs(1)'],
    ["of a prototype that `Math` gets", "Object.setPrototypeOf(Math, { toString(this: any) { made = Object.create(this); return '' } }); const text = `${Math}`"],
    ["of a prototype that is written to `__proto__`", "(Math as any).__proto__ = { toString(this: any) { made = Object.create(this); return '' } }; const text = `${Math}`"],
  ])("code of the project runs on `Math`, %s", async (_, run) => {
    const made = `let made: any; ${run}`
    expect([inNode([KEY, made, USE], "f(made)"), inNode([KEY, made, change("Math"), USE], "f(made)")]).toEqual(["undefined", "7"])
    expect((await statuses(`${made}\n${change("Math")}`)).f).toBe("refused")
  })
  it("a class inherits from the constructor that it extends", async () => {
    const made = "class S extends Array {}; const made: any = S"
    expect([inNode([KEY, made, USE], "f(made)"), inNode([KEY, made, change("Array"), USE], "f(made)")]).toEqual(["undefined", "7"])
    expect((await statuses(`${made}\n${change("Array")}`)).f).toBe("refused")
  })
  it.each([
    ...NAMES.map((owner) => [`a write to ${owner}`, change(owner), owner === "Math" ? "refused" : "extracted"] as const),
    ["a call", "export const call = (n: string, x: number): number => (Math as unknown as Record<string, (x: number) => number>)[n]!(x)", "refused"] as const,
    ["a call whose result is handed on", "const call = (n: string): number => (Math as any)[n](1)\nexport const twice = (n: string): number => call(n) + call(n)", "refused"] as const,
  ])("%s, and nothing inherits from it: the member is none of it", async (_, b, h) => {
    expect(inNode([KEY, b, USE], "[f({}), f(undefined), g([]), g([1])].join()")).toBe(inNode([USE], "[f({}), f(undefined), g([]), g([1])].join()"))
    expect(await statuses(b)).toEqual({ f: "extracted", g: "extracted", h })
  })
})

/** T-P6-653: a read whose object inherits from a changed built-in object, whatever its type says. */
describe("a read through an object that can inherit from a changed built-in object", () => {
  const KEY = 'const k: string = ["a"].join("");'
  const READS = {
    byKey: "(p: Readonly<Record<string, number>>, k: string): number | undefined => p[k]",
    inside: "(p: Readonly<Record<string, number>>, k: string): number => (k in p ? 1 : 0)",
    named: "(p: { readonly a: number }, k: string): number => p.a",
    namedInside: '(p: Readonly<Record<string, number>>, k: string): number => ("a" in p ? 1 : 0)',
  }
  const USE = Object.entries(READS).map(([name, fn]) => `export const ${name} = ${fn}`).join("\n")
  const CALL = `[${Object.keys(READS).map((name) => `${name}(made, "a")`).join()}].map(String).join()`
  const outcome = async (b: string) => {
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": `${USE}\n`, "b.ts": `import "./a.ts"\n${KEY}\n${b}\nexport {}\n` }) })
    const inherited = realmEntries(program).filter(({ note }) => note.includes("inherits from it")).map(({ id }) => id)
    return Object.keys(READS).map((name) => (outcomes.find((o) => o.decl === `v:a.ts#${name}`)?.status === "refused" ? "refused" : inherited.includes(`a:realm.1.${name}.unshown`) ? "entry" : "untouched"))
  }
  it.each([
    ["Object.create(Math)", "const made: any = Object.create(Math)", ";(Math as any)[k] = 7"],
    ["a class over Array", "class S extends Array {}; const made: any = S", ";(Array as any)[k] = 7"],
    ["an instance of a class over Map", "class M extends Map {}; const made: any = new M()", ";(Map.prototype as any)[k] = 7"],
    ["a class over an error of the language, which is one over Error", "class E extends TypeError {}; const made: any = E", ";(Error as any)[k] = 7"],
    ["Object.create of a prototype", "const made: any = Object.create(Set.prototype)", ";(Set.prototype as any)[k] = 7"],
    ["Object.setPrototypeOf", "const made: any = Object.setPrototypeOf({}, Number)", ";(Number as any)[k] = 7"],
    ["a literal with __proto__", "const made: any = { __proto__: Number }", ";(Number as any)[k] = 7"],
    ["a write to __proto__", "const made: any = {}; made.__proto__ = Number", ";(Number as any)[k] = 7"],
    ["the prototype of a function", "const F: any = function () {}; F.prototype = Number; const made: any = new F()", ";(Number as any)[k] = 7"],
    ["the constructor under another name", "const C: any = Array; class S extends C {}; const made: any = S", ";(Array as any)[k] = 7"],
    ["Object.prototype", "const made: any = {}", ";(Object.prototype as any)[k] = 7"],
    ["a member of Intl, which no list here has", "const made: any = Object.create(Intl.NumberFormat)", ";(Intl.NumberFormat as any)[k] = 7"],
    ["a class over a member of Intl", "class N extends Intl.NumberFormat {}; const made: any = N", ";(Intl.NumberFormat as any)[k] = 7"],
    ["an object of a built-in as the base", "const made: any = Object.create(new Map())", ";(Map.prototype as any)[k] = 7"],
    ["a shorthand prototype by Object.assign", "const F: any = function () {}; const prototype = new Map(); Object.assign(F, { prototype }); const made: any = new F()", ";(Map.prototype as any)[k] = 7"],
    ["the prototype by Object.assign of a constant", "const F: any = function () {}; const o = { prototype: new Map() }; Object.assign(F, o); const made: any = new F()", ";(Map.prototype as any)[k] = 7"],
    ["the setter that a descriptor holds", "const made: any = {}; Object.getOwnPropertyDescriptor(Object.prototype, '__proto__')!.set!.call(made, new Map())", ";(Map.prototype as any)[k] = 7"],
    ["Object.create under a cast", "const made: any = (Object as any).create(new Map())", ";(Map.prototype as any)[k] = 7"],
    ["an iterator, which inherits from Iterator by the declarations of the library", "const made: any = Object.create([1].values())", ";(Iterator.prototype as any)[k] = 7"],
    ["a list as the base", "const made: any = Object.create([])", ";(Array.prototype as any)[k] = 7"],
    ["an object of a built-in as the prototype of a function", "const F: any = function () {}; F.prototype = new Map(); const made: any = new F()", ";(Map.prototype as any)[k] = 7"],
    ["the prototype of a function by Object.assign", "const F: any = Object.assign(function () {}, { prototype: new Map() }); const made: any = new F()", ";(Map.prototype as any)[k] = 7"],
    ["the global object as the base", "const made: any = Object.create(globalThis)", ";(globalThis as any)[k] = 7"],
    ["a class over a class of the program", "class S extends Array {}; class T extends S {}; const made: any = T", ";(Array as any)[k] = 7"],
  ])("the source shows it, %s: refused, as Node gives the changed answer", async (_, made, change) => {
    expect([inNode([KEY, made, USE], CALL), inNode([KEY, made, change, USE], CALL)]).toEqual(["undefined,0,undefined,0", "7,1,7,1"])
    expect(await outcome(`${made}\n${change}`)).toEqual(["refused", "refused", "refused", "refused"])
  })
  it.each([
    ["class S extends Array {}; const made: any = S", ";(Array as any).a = 7"],
    ["const made: any = Object.create(globalThis)", ";(globalThis as any).a = 7"],
  ])("a change under a name that the source shows is met by that name and by a key that can be it: %s", async (made, change) => {
    expect(inNode([KEY, made, change, USE], CALL)).toBe("7,1,7,1")
    expect(await outcome(`${made}\n${change}`)).toEqual(["refused", "refused", "refused", "refused"])
  })
  it.each([
    ["a constructor in a list", "const made: any = [Number].map((C: any) => Object.create(C))[0]"],
    ["the constructor of a value, in a list", "const made: any = [(5 as any).constructor].map((C: any) => Object.create(C))[0]"],
    ["Object.create that is bound", "const made: any = (Object.create as any).bind(null, Number)()"],
    ["the global object by a key", 'const n: string = ["Num", "ber"].join(""); const made: any = Object.create((globalThis as any)[n])'],
    ["the global object beside it", 'const made: any = [globalThis].map((g: any) => Object.create(g[["Num","ber"].join("")]))[0]'],
    ["code on a built-in object, which gets it as `this`", "let made: any; (Number as any).toString = function (this: any) { made = Object.create(this); return '' }; const text = `${Number}`"],
  ])("the source does not show it, %s: an entry", async (_, made) => {
    const change = ";(Number as any)[k] = 7"
    expect([inNode([KEY, made, USE], CALL), inNode([KEY, made, change, USE], CALL)]).toEqual(["undefined,0,undefined,0", "7,1,7,1"])
    // (What the types let be missing is refused as before.)
    expect(await outcome(`${made}\n${change}`)).toEqual(["entry", "refused", "entry", "refused"])
  })
  it("the bases of a constructor under the type any are not known: an entry", async () => {
    const [made, change] = ["const C: any = TypeError; class E extends C {}; const made: any = new E()", ";(Error.prototype as any)[k] = 7"]
    expect(inNode([KEY, made, change, USE], CALL)).toBe("7,1,7,1")
    expect((await outcome(`${made}\n${change}`))[0]).toBe("entry")
  })
  it.each([
    ["DOMException", "Error", "D", "Error"],
    ["DOMException", "Error", "new D()", "Error.prototype"],
    ["File", "Blob", "D", "Blob"],
  ])("a class over %s inherits from %s, as the declarations of the library say", async (name, base, made, changed) => {
    const of = globalThis as unknown as Record<string, { readonly prototype: object }>
    expect(Object.getPrototypeOf(of[name]!.prototype)).toBe(of[base]!.prototype)
    expect((await outcome(`class D extends ${name} {}\nexport const made: any = ${made}\n;(${changed} as any)[k] = 7`))[0]).toBe("refused")
  })
  it.each([
    ["an object of the program", "const base = { b: 1 }; const made: any = Object.create(base)"],
    ["nothing", "const made: any = Object.create(null)"],
    ["what functions of Object give that give no base", "const o = { b: 1 }; const made: any = { keys: Object.keys(o), entries: Object.entries(o), has: Object.prototype.hasOwnProperty.call(o, 'b'), untyped: (Object as any).isFrozen(o) }"],
    ["not touched by a store in a list, or of a primitive", "const l: Map<string, number>[] = []; for (let i = 0; i < 1; i++) l[i] = new Map(); const c: Record<string, number> = {}; for (const n of ['a', 'b']) { c[n + 'x'] = 1; c[n + 'x']++; delete c[n + 'y'] }; const made: any = { l, c }"],
    ["what Object.assign takes from nothing", "const o = { b: 1 }; const made: any = Object.assign({}, undefined, [1].length === 1 ? o : null, { ...o })"],
    ["given to a function of the program under any", "const own: any = (x: unknown): number => 1; const made: any = { c: own(new Map()) }"],
    ["not there, where the program's own object has the name", "const own: any = { create: 1 }; const made: any = { c: own.create }"],
    ["not there, where any is no callback", "const v: any = JSON.parse('1'); const made: any = { c: [new Map()].push(v) }"],
    ["not there, where the type of a function shows", "const run = (g: (x: Map<string, number>) => number): number => g(new Map()); const made: any = { c: run(() => 1) }"],
    ["not there, where a value of the type any gets primitives", "const list: any = [1]; const made: any = { c: list.at(0) }"],
    ["what Object.assign gives without a prototype", "const o = { b: new Map() }; const made: any = Object.assign({}, o, null, () => 1)"],
    ["what a function of another object under the same name takes", "const own = { create: (x: unknown): number => 1 }; const { create } = own; const made: any = { c: create(1) }"],
    ["a class of the program", "class S {}; class T extends S {}; const made: any = T"],
    ["not there, of a class that implements a type of the library", "class C implements Disposable { [Symbol.dispose](): void {} }; const made: any = C"],
  ])("a base that is %s inherits from no built-in object that can be changed out of sight", async (_, made) => {
    expect(inNode([KEY, made, ";(Map.prototype as any)[k] = 7", USE], CALL)).toBe(inNode([KEY, made, USE], CALL))
    expect((await outcome(`${made}\n;(Map.prototype as any)[k] = 7`)).filter((_, i) => i % 2 === 0)).toEqual(["untouched", "untouched"])
  })
  it.each([
    ["a base that comes as a parameter", "const make = (base: any): any => Object.create(base); const made: any = make(new Map())"],
    ["the prototype by Object.defineProperties", "const F: any = function () {}; Object.defineProperties(F, { prototype: { value: new Map() } }); const made: any = new F()"],
    ["the prototype by Object.defineProperties with a constant", "const F: any = function () {}; const all = { prototype: { value: new Map() } }; Object.defineProperties(F, all); const made: any = new F()"],
    ["Object.assign of what the source does not show", "const F: any = function () {}; const give = (o: { b?: number }): void => { Object.assign(F, o) }; give({ prototype: new Map() } as {}); const made: any = new F()"],
    ["Object.assign of an instance", "const F: any = function () {}; class P { prototype = new Map() }; Object.assign(F, new P()); const made: any = new F()"],
    ["Object.assign of a literal with a spread", "const F: any = function () {}; const give = (o: { b?: number }): void => { Object.assign(F, { ...o }) }; give({ prototype: new Map() } as {}); const made: any = new F()"],
    ["Object.assign of a spread", "const F: any = function () {}; Object.assign(F, ...[{ prototype: new Map() }]); const made: any = new F()"],
    ["Object.assign that a constant holds", "const F: any = function () {}; const assign: any = Object.assign; assign(F, { prototype: new Map() }); const made: any = new F()"],
    ["a function of Object under a key that nobody knows", "const made: any = (Object as any)[['cre', 'ate'].join('')](new Map())"],
    ["Object.assign of a literal with a key that nobody knows", "const F: any = function () {}; Object.assign(F, { [['proto', 'type'].join('')]: new Map() }); const made: any = new F()"],
    ["a store under a key that nobody knows", "const F: any = function () {}; F[['proto', 'type'].join('')] = new Map(); const made: any = new F()"],
    ["the last argument of Reflect.construct", "const F: any = function () {}; F['prototype'] = null; const made: any = Reflect.construct(Object, [], Map)"],
    ["a function of Object that Reflect.get gives", "const made: any = Reflect.get(Object, 'create')(new Map())"],
    ["the constructor of an object, given to a function", "const make = (c: any): any => c.create(new Map()); const made: any = make({}.constructor)"],
    ["Object.assign of what Object.fromEntries gives", "const F: any = function () {}; Object.assign(F, Object.fromEntries([['prototype', new Map()]])); const made: any = new F()"],
    ["Object.assign of a condition", "const F: any = function () {}; Object.assign(F, [1].length === 1 ? Object.fromEntries([['prototype', new Map()]]) : undefined); const made: any = new F()"],
    ["Object of the global object under any", "const made: any = (globalThis as any).Object.create(new Map())"],
    ["Reflect.apply of a function of a constructor", "const made: any = Reflect.apply(({}.constructor as any).create, null, [new Map()])"],
    ["Reflect.get of a constructor", "const made: any = Reflect.get({}.constructor, 'create')(new Map())"],
    ["a value of the type Function", "const made: any = (Reflect.get({}.constructor, 'create') as Function)(new Map())"],
    ["the call of a value of the type Function", "const made: any = (Reflect.get({}.constructor, 'create') as Function).call(null, new Map())"],
    ["a list that maps with a value of the type any", "const made: any = [new Map()].map(Reflect.get({}.constructor, 'create'))[0]"],
    ["a constructor whose function gets a type", "const make: (x: object) => any = Reflect.get({}.constructor, 'create'); const made: any = make(new Map())"],
    ["a function of any that gets a type", "const make: (x: object) => any = (globalThis as any).Object.create; const made: any = make(new Map())"],
    ["Object in a list of any", "const made: any = ([Object] as any[]).map((o) => o[['cre', 'ate'].join('')](new Map()))[0]"],
    ["Object as the constructor of an object", "const o: any = {}; const made: any = o.constructor[['cre', 'ate'].join('')](new Map())"],
    ["a function of Object that a pattern takes out", "const { create } = Object; const made: any = create(new Map())"],
    ["Object.create that is handed on", "const made: any = [new Map()].map((Object as any).create)[0]"],
    ["a base whose type says less", "const make = (base: Iterable<unknown>): any => Object.create(base); const made: any = make(new Map())"],
    ["Object under the type any", "const o: any = Object; const made: any = o.create(new Map())"],
    ["a base in a spread before another argument", "const made: any = (Object as any).setPrototypeOf(...[{}, new Map()], null)"],
    ["a base in a spread", "const made: any = Object.create(...([new Map()] as [any]))"],
    ["a property that is defined", "const F: any = function () {}; Object.defineProperty(F, 'prototype', { value: new Map() }); const made: any = new F()"],
  ])("a base that the source does not show, %s, can be any built-in object: an entry", async (_, made) => {
    const change = ";(Map.prototype as any)[k] = 7"
    expect([inNode([KEY, made, USE], CALL), inNode([KEY, made, change, USE], CALL)]).toEqual(["undefined,0,undefined,0", "7,1,7,1"])
    expect((await outcome(`${made}\n${change}`)).filter((_, i) => i % 2 === 0)).toEqual(["entry", "entry"])
  })
  /** T-P6-664: under a type of the program neither the global object nor a `constructor` says what it is. */
  it.each([
    ["the global object under a type of the program", "const g: { Object: { create: (x: object) => any } } = globalThis as any; const made: any = g.Object.create(new Map())"],
    ["a pattern of the global object", "const { Object: o }: { Object: { create: (x: object) => any } } = globalThis as any; const made: any = o.create(new Map())"],
    ["a pattern with `constructor` in a parameter", "const mk = ({ constructor: { create } }: { constructor: { create: (x: object) => any } }): any => create(new Map()); const made: any = mk({} as any)"],
    ["a pattern with `constructor` under another name", "const { constructor: c }: { constructor: { create: (x: object) => any } } = {} as any; const made: any = c.create(new Map())"],
    ["a pattern with `constructor` as a text", "const { ['constructor']: c }: { constructor: { create: (x: object) => any } } = {} as any; const made: any = c.create(new Map())"],
    ["an assignment that takes `constructor`", "let c: { create: (x: object) => any }; ({ constructor: c } = {} as any); const made: any = c!.create(new Map())"],
    ["an assignment that takes `constructor` by its own name", "let constructor: { create: (x: object) => any }; ({ constructor } = {} as any); const made: any = constructor!.create(new Map())"],
    ["an assignment that takes a function of `constructor`", "let f: (x: object) => any; ({ constructor: { create: f } } = {} as any); const made: any = f!(new Map())"],
    ["an assignment that takes `constructor` by its own name, whose function a pattern takes", "let constructor: { create: (x: object) => any }; ({ constructor } = {} as any); const { create } = constructor!; const made: any = create(new Map())"],
    ["`constructor` under a type of the program", "const o: { constructor: { create: (x: object) => any } } = {} as any; const made: any = o.constructor.create(new Map())"],
    ["`constructor` under a type of the program, whose function is a value", "const o: { constructor: { create: (x: object) => any } } = {} as any; const make = o.constructor.create; const made: any = make(new Map())"],
    ["a function of `constructor` by a pattern", "const o: { constructor: { create: (x: object) => any } } = {} as any; const { create } = o.constructor; const made: any = create(new Map())"],
    ["`constructor` under a type of the program, whose function is called by `call`", "const o: { constructor: { create: (x: object) => any } } = {} as any; const made: any = o.constructor.create.call(null, new Map())"],
    ["`constructor` with a key that nobody knows", "const o: { constructor: Record<string, (x: object) => any> } = {} as any; const made: any = o.constructor[['cre', 'ate'].join('')]!(new Map())"],
    ["the global object under a cast", "const made: any = (globalThis as unknown as { Object: { create: (x: object) => any } }).Object.create(new Map())"],
    ["the global object in itself", "const g: { Object: { create: (x: object) => any } } = (globalThis as any).globalThis; const made: any = g.Object.create(new Map())"],
    ["the global object given to a function", "const mk = (g: { Object: { create: (x: object) => any } }): any => g.Object.create(new Map()); const made: any = mk(globalThis as any)"],
    ["a member of the global object that a condition gives", "const o: { create: (x: object) => any } = [1].length === 1 ? (globalThis as any).Object : null; const made: any = o.create(new Map())"],
    ["Object in an object literal", "const h: { Object: { create: (x: object) => any } } = { Object }; const made: any = h.Object.create(new Map())"],
    ["the global object in an object literal", "const h: { globalThis: { Object: { create: (x: object) => any } } } = { globalThis } as any; const made: any = h.globalThis.Object.create(new Map())"],
    ["the global object of Node", "declare const global: any; const g: { Object: { create: (x: object) => any } } = global; const made: any = g.Object.create(new Map())"],
  ])("%s can hold a function that gives a base: an entry", async (_, made) => {
    const change = ";(Map.prototype as any)[k] = 7"
    expect([inNode([KEY, made, USE], CALL), inNode([KEY, made, change, USE], CALL)]).toEqual(["undefined,0,undefined,0", "7,1,7,1"])
    expect((await outcome(`${made}\n${change}`)).filter((_, i) => i % 2 === 0)).toEqual(["entry", "entry"])
  })
  it("the global object under a key that nobody knows can hold a function that gives a base: refused", async () => {
    const made = "const made: any = (globalThis as unknown as Record<string, { create: (x: object) => any }>)[['Ob', 'ject'].join('')]!.create(new Map())"
    expect(inNode([KEY, made, ";(Map.prototype as any)[k] = 7", USE], CALL)).toBe("7,1,7,1")
    expect((await outcome(`${made}\n;(Map.prototype as any)[k] = 7`)).filter((_, i) => i % 2 === 0)).toEqual(["refused", "refused"])
  })
  it("`this` of a script is the global object", async () => {
    const of = async (b: string) => {
      const { program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": `${USE}\n`, "b.ts": `${b}\n;(Map.prototype as any)[["a"].join("")] = 7\n` }) })
      return realmEntries(program).filter(({ id, note }) => id === "a:realm.1.byKey.unshown" && note.includes("inherits from it")).length
    }
    expect([await of("const made: any = [this as any].length"), await of("const made: any = (this as unknown as { Object: { create: (x: object) => any } }).Object.create(new Map())"), await of("const made: any = [1].length"), await of("class C { all(): number { return [this].length } }")]).toEqual([1, 1, 0, 0])
  })
  it.each([
    ["the name of a constructor", "const made: any = [5].map((x) => x.constructor.name).length"],
    ["the global object, read by a known name", "const made: any = globalThis.parseInt('1') + globalThis.Math.abs(1)"],
    ["the global object, asked for its type", "const made: any = typeof globalThis"],
    ["the type of the global object", "type G = typeof globalThis; const made: any = ((g?: G): number => 1)()"],
    ["a constant of the program called `self`", "const self = { n: 1 }; const made: any = [self].length"],
    ["a field of the program called `self`", "const o = { self: { n: 1 } }; const made: any = [o.self].length"],
    ["the global object in the name of an import", "import M = globalThis.Math; const made: any = M.abs(1)"],
    ["`Object.create` of the global object, with nothing for a base", "const made: any = Object.keys(globalThis.Object.create(null)).length"],
    ["another member of a `constructor` under a type of the program", "const o: { constructor: { name: string } } = {} as any; const made: any = o.constructor.name.length"],
    ["a function called `create` of an `any`, with a primitive", "declare const o: any; const made: any = o.create(null)"],
    ["`this` of a module", "const made: any = [this as any].length"],
    ["a class with a constructor", "class C { n: number; constructor() { this.n = 1 } }; const made: any = new C().n"],
  ])("%s gives no base", async (_, made) => {
    expect((await outcome(`${made}\n;(Map.prototype as any)[k] = 7`)).filter((_, i) => i % 2 === 0)).toEqual(["untouched", "untouched"])
  })
  /** Code that nobody shows can be `Object.create`. */
  it.each([
    ["of the type any", "declare const give: any; const made: any = give(new Map())"],
    ["of the type Function", "declare const give: Function; const made: any = give(new Map())"],
    ["that its method calls", "declare const give: Function; const made: any = give.call(null, new Map())"],
    ["that Reflect.apply calls", "declare const give: Function; const made: any = Reflect.apply(give, null, [new Map()])"],
    ["that a list calls", "declare const give: any; const made: any = [new Map()].map(give)[0]"],
  ])("an object given to a function that nobody shows, %s, can be a base: an entry", async (_, made) => {
    expect((await outcome(`${made}\n;(Map.prototype as any)[k] = 7`))[0]).toBe("entry")
  })
  /** What real programs do: the one changed member has a name, and the class goes nowhere. */
  const LIMIT = ";(Error as any).stackTraceLimit = 10"
  it.each([
    ["is thrown", "class E extends Error {}; export const t = (): never => { throw new E() }", "entry"],
    ["is asked for", "class E extends Error {}; export const is = (x: unknown): boolean => x instanceof E", "entry"],
    ["has a class over it", "class E extends Error {}; class F extends E {}; export const t = (): never => { throw new F() }", "entry"],
    ["is an expression that a constant holds", "const E = class extends Error {}; export const t = (): never => { throw new E() }", "entry"],
    ["is held as any", "class E extends Error {}; export const made: any = E", "refused"],
    ["has a class over it that is held as any", "class E extends Error {}; class F extends E {}; export const made: any = F", "refused"],
    ["is an expression that is held as any", "export const made: any = class extends Error {}", "refused"],
    ["is exported, and the module is an object", "export class E extends Error {}; import * as own from './b.ts'; export const made: any = own", "refused"],
    ["is a base of Object.create", "class E extends Error {}; export const made: any = Object.create(E)", "refused"],
  ])("a class over a changed constructor that %s: %s", async (_, b, expected) => {
    expect((await outcome(`${b}\n${LIMIT}`))[0]).toBe(expected)
  })
  it("and where the type of the object has the class, the read is refused", async () => {
    const files = { "a.ts": "export const f = (p: Readonly<Record<string, any>>, k: string): boolean => p[k] === 1\nexport const g = (p: Readonly<Record<string, number>>, k: string): boolean => p[k] === 1\n", "b.ts": `class E extends Error {}\nexport const t = (): never => { throw new E() }\n${LIMIT}\n` }
    const { outcomes } = await extractTypeValid("tsconfig.json", { repoRoot: project(files) })
    expect(outcomes.filter((o) => o.decl.startsWith("v:a.ts")).map((o) => o.status)).toEqual(["refused", "extracted"])
  })
  it("a member that the library gives to a text or a list is none of it", async () => {
    const a = "export const trim = (s: string): string => s.trim()\nexport const size = (xs: readonly number[]): number => xs.length\n"
    const { outcomes } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": a, "b.ts": `${KEY}\nexport const made: any = Object.create(Math)\n;(Math as any)[k] = 7\n` }) })
    expect(outcomes.filter((o) => o.decl.startsWith("v:a.ts")).map((o) => o.status)).toEqual(["extracted", "extracted"])
  })
  it("the entry names the place, and says what is assumed", async () => {
    const { program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": "export const f = (p: { readonly a: number }): number => p.a\n", "b.ts": `${KEY}\nexport const held = [Number].map((C: any) => Object.create(C))\n;(Number as any)[k] = 7\n` }) })
    expect(realmEntries(program).find(({ id }) => id === "a:realm.1.f.unshown")?.note).toMatch(/can read a member of `Number` in line 1, which a place in a:realm\.1\.unshown could change \(spec 007 §10\) \| .*some places write to a built-in object that goes where the source does not show it, and it is assumed that no object which the program reads inherits from it \(spec 007 §10\)\. The places, with the number of declarations that could read what each writes: b\.ts:3:2 \(reaches 1\)$/)
  })
  it.each([
    ["nothing inherits from it", ";(Number as any)[k] = 7"],
    ["something inherits from another one", "class S extends Array {}\n;(Number as any)[k] = 7"],
  ])("%s: the read is none of it", async (_, b) => {
    // (`in` asks the prototype for what can be missing, which a class can have: that is refused without this rule.)
    expect((await outcome(b)).filter((_, i) => i % 2 === 0)).toEqual(["untouched", "untouched"])
  })
})

/** T-P6-653: the checker cannot write the type of a number that is no finite double. Such a value is a number, and no object that nobody knows. */
const INFINITE: readonly string[] = [
  "Math.max(1e999, 1)",
  "Math.max(-1e999, 1)",
  "const big = 1e999; Math.max(big, 1)",
  "const g = (n: number): number => n; g(1e999)",
  'const g: any = JSON.parse("0"); if (g) g(1e999)',
  "const either = Date.now() > 1 ? 1e999 : 1; Math.max(either, 1)",
  "const either = Date.now() > 1 ? 1e999 : undefined; String(either)",
  "const either = Date.now() > 1 ? 1e999 : null; String(either)",
  "const either = Date.now() > 1 ? 1e999 : `a`; String(either)",
  "const either = Date.now() > 1 ? 1e999 : false; String(either)",
  "const either = Date.now() > 1 ? 1e999 : [1]; String(either)",
  "const o = { a: 1e999 } as const; Math.max(o.a, 1)",
  "const o: { a?: 1e999 } = {}; String(o.a)",
  "type B = 1e999; const b = 1 as unknown as B; Math.max(b, 1)",
  "enum E { A = 1e999 }; Math.max(E.A, 1)",
  "const same = <T extends number>(x: T): T => x; Math.max(same(1e999), 1)",
  "const give = (): 1e999 => 1e999; Math.max(give(), 1)",
  'new Map<string, number>().set("a", 1e999)',
  "Object(1e999)",
  "const o: any = {}; o[1e999] = 1",
  "enum E { A = 1e999, B = 2 }; const show = (e: E): string => String(e); show(E.B)",
  "enum E { A = 1e999, B = 2 }; const show = (e?: E): string => String(e); show()",
  "enum E { A = 1e999, B = 2 }; const show = (e: E | null): string => String(e); show(null)",
  "enum E { A = 1e999, B = `b` }; const show = (e: E): string => String(e); show(E.B)",
  "enum E { A = 1e999, B = 2, C = 3 }; const show = (e: E.A | E.B): string => String(e); show(E.B)",
  "enum E { A = 1e999, B = `b` }; const o: any = {}; const put = (e: E): void => { o[e] = 1 }; put(E.B)",
  "const pair: [1e999, number] = [1e999, 1]; Math.max(...pair)",
]
/** T-P6-677: the text with `5` for the number, and with the number. */
const eitherNumber = async (use: string, text: string): Promise<readonly unknown[]> =>
  Promise.all(["5", "1e999"].map(async (number) => {
    const { outcomes } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": use, "b.ts": `import "./a.ts"\n${text.replaceAll("INF", number)}\nexport {}\n` }) })
    return outcomes.filter((o) => o.decl.startsWith("v:a.ts") && o.codes.includes("TSL-E244")).map((o) => o.decl.slice("v:a.ts#".length))
  }))
describe("a number that the checker cannot write", () => {
  it("changes no built-in object", async () => {
    const root = project({ "a.ts": USERS, ...Object.fromEntries(INFINITE.map((text, i) => [`i${i}.ts`, `import "./a.ts"\n${text}\nexport {}\n`])) })
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
    expect(program.diagnostics.filter((d) => d.code === "TSL-E244").map((d) => d.message)).toEqual([])
    expect(outcomes.filter((o) => o.decl.startsWith("v:a.ts")).map((o) => o.status)).toEqual(Array(5).fill("extracted"))
  })
  it.each([
    ["is written to a built-in object", ";(Math as any).abs = 1e999"],
    ["is given to one by Object.assign", "Object.assign(Math, { abs: 1e999 })"],
    ["stands beside one in a value", "const either = Date.now() > 1 ? 1e999 : Math; (either as any).abs = 1"],
  ])("hides no change where it %s", async (_, b) => {
    const root = project({ "a.ts": USERS, "b.ts": `import "./a.ts"\n${b}\nexport {}\n` })
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.find((o) => o.decl === "v:a.ts#f1")?.codes).toEqual(["TSL-E244"])
  })
  const READERS = "export const abs = (x: number): number => Math.abs(x)\nexport const floor = (x: number): number => Math.floor(x)\nexport const trim = (s: string): string => s.trim()\n"
  it.each<[string, string, readonly string[]]>([
    ["a parameter that is it or `Math`", "export const put = (o: INF | typeof Math): void => { (o as any).abs = 1 }", ["abs"]],
    ["a pair with `Math`", "export const put = (o: [INF, typeof Math]): void => { (o[1] as any).abs = 1 }", ["abs"]],
    ["the length of such a pair", "const pair: [INF, typeof Math] = [INF, Math]; export const n = pair.length", ["abs", "floor"]],
    ["a key of an enum with it and the name of a built-in", "enum E { A = INF, B = `Math` }; export const put = (e: E): void => { (globalThis as any)[e].abs = 1 }", ["abs"]],
    ["a key of an enum with it and another name", "enum E { A = INF, B = `none` }; export const put = (e: E): void => { (globalThis as any)[e].abs = 1 }", ["abs"]],
  ])("refuses the same as with an ordinary number: %s", async (_, text, refused) => {
    expect(await eitherNumber(READERS, text)).toEqual([refused, refused])
  })
  // (The checker names no part of such a union alone, so nobody knows what is written to.)
  it("refuses every reader where an enum with it stands beside another type", async () => {
    expect(await eitherNumber(READERS, "enum E { A = INF, B = 2 }; export const put = (o: E | typeof Math): void => { (o as any).abs = 1 }")).toEqual([["abs"], ["abs", "floor", "trim"]])
  })
  // (No function with such an enum is translated, so nothing but this shows that the member can be missing.)
  it("the parts of an enum with it are those of its members, and `undefined` where it stands beside", () => {
    const repoRoot = project({ "a.ts": "enum E { A = 1e999, B = 2, C = `c` }\nexport const f = (one: E, two: E | undefined, three: E | null, four: E.A | E.B | undefined): unknown => [one, two, three, four]\n" })
    const parts = withProject({ repoRoot, tsconfig: "tsconfig.json" }, ({ adapter, program, sourceFiles }) => {
      const source = new Source({ adapter, program, sourceFiles, repoRoot })
      const names: Node[] = []
      sourceFiles.find(({ fileName }) => fileName.endsWith("/a.ts"))!.forEachChild(function visit(node) {
        if (node.kind === SyntaxKind.ArrayLiteralExpression) node.forEachChild((name) => void names.push(name))
        else node.forEachChild(visit)
      })
      return names.map((name) => source.partsOf(source.typeAt(name)!).map((part) => adapter.typeText(part)))
    })
    const members = ["number", "E.B", "E.C"]
    expect(parts).toEqual([members, [...members, "undefined"], members, [...members, "undefined"]])
  })
})
describe("a write under a key that the source does not show (T-P6-692)", () => {
  const abs = async (text: string): Promise<readonly string[] | undefined> => {
    const root = project({ "a.ts": USERS, "b.ts": `import "./a.ts"\n${text}\nexport {}\n` })
    return (await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.find((o) => o.decl === "v:a.ts#f1")?.codes
  }
  const put = (signature: string): string => `export const put = ${signature}: void => { (globalThis as any)[k].abs = 1 }`
  it.each([
    ["a type parameter of one name", '<K extends "Math">(k: K)'],
    ["a type parameter of a text", "<K extends string>(k: K)"],
    ["a type parameter of two names", '<K extends "Math" | "JSON">(k: K)'],
    ["a type parameter of a key", "<K extends PropertyKey>(k: K)"],
    ["a type parameter of another name, which `any` fits too", '<K extends "JSON">(k: K)'],
    ["the keys of a type parameter", "<T extends { Math: unknown }>(k: keyof T)"],
    ["a field of a type parameter", '<T extends { k: string }>(k: T["k"])'],
    ["a conditional type", '<T extends string>(k: T extends "x" ? "JSON" : "Math")'],
    ["a text with a mark", "(k: string & {})"],
    ["a name with a mark", '(k: "Math" & { readonly mark?: 1 })'],
  ])("is refused: %s", async (_, signature) => {
    expect(await abs(put(signature))).toEqual(["TSL-E244"])
  })
  it.each(["number", "1 | 2"])("is none of `Math` under a key of the type %s", async (type) => {
    expect(await abs(put(`(k: ${type})`))).toEqual([])
  })
  it.each([
    ["defineProperty", "<K extends string>(k: K): void => { Object.defineProperty(Math, k, { value: 1 }) }"],
    ["a computed name", "<K extends string>(k: K): void => { Object.assign(Math, { [k]: 1 }) }"],
    ["Reflect.set", "<K extends string>(k: K): void => { Reflect.set(globalThis, k, {}) }"],
    ["Reflect.get", "<K extends string>(k: K): void => { (Reflect.get(globalThis, k) as any).abs = 1 }"],
    ["a pattern", "<K extends string>(k: K): void => { const { [k]: m } = globalThis as any; m.abs = 1 }"],
    ["a function of `Object` under it", '(k: "keys"): void => { (Object as any)[k](Math, { abs: 1 }) }'],
    ["the member itself", '<K extends "abs">(k: K): void => { (Math as any)[k] = 1 }'],
  ])("is refused by %s too", async (_, code) => {
    expect(await abs(`export const put = ${code}`)).toEqual(["TSL-E244"])
  })
  it.each([
    ["a function of `Math`", '(k: "floor" | "ceil", x: number): number => Math[k](x)', []],
    // (`Object(1)`: a new object. No member that `Math` has or inherits changes anything when it gets primitives alone.)
    ["one that is claimed", '(k: "floor" | "ceil", x: number): number => Math[k](x); call("constructor" as any, 1); call("__defineGetter__" as any, 1)', []],
    ["one that gets an object", '(k: "floor" | "ceil", x: any): number => Math[k](x)', ["TSL-E244"]],
    ["one whose result is taken for an object", '(k: "floor" | "ceil", x: number): any => { (Math[k](x) as any).abs = 1 }', ["TSL-E244"]],
    ["one of any name", "(k: string, x: number): number => (Math as any)[k](x)", ["TSL-E244"]],
    ["one of a name or a number", '(k: "floor" | 1, x: number): number => (Math as any as { floor(n: number): number; 1(n: number): number })[k](x)', ["TSL-E244"]],
    ["one that is read and not called", '(k: "PI" | "E"): number => +Math[k]', []],
  ])("a call under it changes nothing only where primitives go in and out: %s", async (_, code, codes) => {
    expect(await abs(`export const call = ${code}`)).toEqual(codes)
  })
  const usesIncludes = async (b: string): Promise<readonly string[] | undefined> => {
    const root = project({ "a.ts": "export const has = (xs: readonly number[]): boolean => xs.includes(1)\n", "b.ts": `import "./a.ts"\n${b}\n` })
    return (await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.find((o) => o.decl === "v:a.ts#has")?.codes
  }
  it("a call of a prototype's method under it is not believed: `push` puts a 1 into `Array.prototype`", async () => {
    expect(await usesIncludes('const at = (k: "indexOf"): number => Array.prototype[k](1); export const p = at("push" as any)')).toEqual(["TSL-E244"])
  })
  // (`Array[Symbol.species]` is `Array`.)
  it.each([
    ["its name", "export const p = 1; (Array as any)[Symbol.species].prototype.includes = 1"],
    ["a symbol", "export const p = (s: symbol): void => { (Array as any)[s].prototype.includes = 1 }"],
    ["a pattern", "const { [Symbol.species]: C } = Array as any; export const p = 1; C.prototype.includes = 1"],
    ["the constructor of any object", "export const p = (k: string): void => { (globalThis as any)[k].constructor[Symbol.species].prototype.includes = 1 }"],
  ])("a constructor under `Symbol.species` is the constructor: %s", async (_, code) => {
    expect(await usesIncludes(code)).toEqual(["TSL-E244"])
  })
})
describe("a write to an object that the source does not show, under such a key (T-P6-692)", () => {
  it.each([
    ["a name that a caller can claim", 'export const put = (o: any, k: "JSON"): void => { o[k].abs = 1 }'],
    ["a type parameter", "export const put = <K extends string>(o: any, k: K): void => { o[k].abs = 1 }"],
    ["`Symbol.species`", "export const put = (o: any): void => { o[Symbol.species].abs = 1 }"],
    ["a number, also of the global object", "export const put = (k: number): void => { (globalThis as any)[k].abs = 1 }"],
  ])("is an assumption of the function that uses the member: %s", async (_, b) => {
    const root = project({ "a.ts": "export const f = (x: number): number => Math.abs(x)\n", "b.ts": `import "./a.ts"\n${b}\n` })
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
    expect(outcomes.find((o) => o.decl === "v:a.ts#f")?.status).toBe("extracted")
    const entries = program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith("a:realm.1."))
    expect(entries.map(({ id }) => id)).toEqual(["a:realm.1.unshown", "a:realm.1.f.unshown"])
    expect(entries[0]!.note).toMatch(/b\.ts:2:\d+ \(reaches 1\)$/)
  })
})
describe("a program whose other files do not change what is used", () => {
  it("keeps every function", async () => {
    const root = project({ "a.ts": USERS, ...Object.fromEntries(HARMLESS.map((text, i) => [`h${i}.ts`, `import "./a.ts"\n${text}\nexport {}\n`])) })
    const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
    expect(program.diagnostics.filter((d) => d.code === "TSL-E244" && d.span.file === "a.ts").map((d) => d.message)).toEqual([])
    expect(outcomes.filter((o) => o.decl.startsWith("v:a.ts")).map((o) => o.status)).toEqual(Array(5).fill("extracted"))
  })
  // (In a project of its own: what code on a built-in gets counts for each value that nobody knows.)
  it.each([
    ["an object of its own on the global one", "(globalThis as any).settings = { abs: 1 }"],
    ["a function of its own on the global object", "(globalThis as any).go = (): number => 1"],
    ["a function of its own on a namespace object", "(Math as any).twice = (x: number): number => 2 * x"],
    ["a function of its own on a prototype", "(Array.prototype as any).last = function (this: any[]) { return this[this.length - 1] }"],
    ["a function that is defined on a prototype", "if (!(Array.prototype as any).lastOne) Object.defineProperty(Array.prototype, 'lastOne', { value: () => 1 })"],
    ["a name of its own that hides a built-in", "const f = (Number: any): void => { Number.isInteger = 1 }\nexport const a = f"],
    // (With a constructor in a list of the project, it could be the object.)
    ["an object that nobody knows, where no constructor went out of sight", "export const a = (o: any, k: string, v: unknown): void => { o[k] = v; o.prototype[k] = v }"],
    ["an object with a name that the checker cannot be asked about", 'export const a = (o: { readonly "\\uD800": number }): number => o["\\uD800"]'],
  ])("%s is another object", async (_, b) => {
    const root = project({ "a.ts": USERS, "b.ts": `${b}\n` })
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.filter((o) => o.decl.startsWith("v:a.ts")).map((o) => o.status)).toEqual(Array(5).fill("extracted"))
  })
  // (The price of a rule that asks no type: such a write can go to each built-in object, and what reads any member may read that one.)
  it.each([
    ["abs", ["f1", "f5"]],
    ["nobodyReads", ["f5"]],
  ])("`%s` on the prototype of a value that has a class by its type is that member of any built-in, and on that of one that the class made it is an entry", async (name, users) => {
    const of = async (b: string) => {
      const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": USERS, "b.ts": `class C { n = 1 }\n${b}\n` }) })
      return [outcomes.filter((o) => o.decl.startsWith("v:a.ts") && o.status === "refused").map((o) => o.decl.slice("v:a.ts#".length)), realmEntries(program).flatMap(({ id }) => /^a:realm\.1\.(f\d)\.unshown$/.exec(id)?.[1] ?? []).toSorted()]
    }
    const ALL = ["f1", "f2", "f3", "f4", "f5"]
    expect(await of(`export const put = (c: C): void => { (Object.getPrototypeOf(c) as any).${name} = 1 }`)).toEqual([users, ALL.filter((user) => !users.includes(user))])
    expect(await of(`const c = new C()\n;(Object.getPrototypeOf(c) as any).${name} = 1\nexport const a = c`)).toEqual([[], ALL])
  })
  it.each([
    ["by an import of another name", 'import { held as h } from "./c.ts"\nh.abs = 1'],
    ["through the module as an object", 'import * as c from "./c.ts"\nc.held.abs = 1'],
    ["by the result of an imported function", 'import { give } from "./c.ts"\ngive().abs = 1'],
  ])("a built-in that another module holds is written %s", async (_, b) => {
    const root = project({ "a.ts": `${abs.use}\n`, "b.ts": `${b}\nexport {}\n`, "c.ts": "export const held: any = Math\nexport const give = (): any => Math\n" })
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.find((o) => o.decl === "v:a.ts#f")).toMatchObject({ status: "refused", codes: ["TSL-E244"] })
  })
  it("a constructor is refused for the fields of its class, not for the methods", async () => {
    const a = `export class A { size(): number { return Math.abs(-1) } }
export class B { readonly n: number\n  constructor(n: number) { this.n = n }\n  size(): number { return Math.abs(-1) } }
export class C { readonly m: number = Math.abs(-1); readonly n: number\n  constructor(n: number) { this.n = n } }
export class D { readonly n: number\n  constructor(n: number) { this.n = Math.abs(n) } }
`
    const { outcomes } = await extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": a, "b.ts": "(Math as any).abs = 1\nexport {}\n" }) })
    expect(Object.fromEntries(outcomes.filter((o) => /^v:a\.ts/.test(o.decl)).map((o) => [o.decl.slice("v:a.ts#".length), o.status]))).toEqual({
      "A.constructor": "extracted", "A.size": "refused", "B.constructor": "extracted", "B.size": "refused", "C.constructor": "refused", "D.constructor": "refused",
    })
  })
  describe("a package", () => {
    const PACKAGE = {
      "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "main": "index.js", "types": "index.d.ts" }',
      "node_modules/pkg/index.js": "export const patch = (o) => void Object.keys(o).length\nexport const map = (f) => f(1)\nexport const any = patch\nexport const back = (o) => o\n",
      "node_modules/pkg/index.d.ts": "export declare function patch<T>(o: T): void\nexport declare function map<A, B>(f: (a: A) => B): B\nexport declare const any: any\nexport declare function back(o: unknown): any\n",
    }
    const asked = async (b: string, use: string) => {
      const root = project({ ...PACKAGE, "a.ts": `${use}\n`, "b.ts": `import { any, back, map, patch } from "pkg"\n// @ts-ignore\nimport { expect } from "@unknown/runner/expect"\n${b}\nexport const used = [any, back, map, patch, expect]\n` })
      const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
      const notes = realmEntries(program)
      return [outcomes.find((o) => o.decl === "v:a.ts#f")?.status, ...notes.map((a) => a.note)]
    }
    it.each<readonly [string, string]>([
      ...["patch(Math)", "any(Math)", "patch({ Math })", "patch(globalThis)"].map((b) => [b, abs.use] as const),
      ...["patch(String.prototype)", "patch(Object.prototype)"].map((b) => [b, trim.use] as const),
      ...["back(Number).isInteger = 1", "const held = back(Number); held.isInteger = 1", "patch((C: any) => { C.isInteger = 1 }); patch([Number])", "any(Number, (C: any) => { C.isInteger = 1 })"].map((b) => [b, isInteger.use] as const),
      // A function of the package calls built-ins too.
      ["Math.abs = (x) => x", 'import { any } from "pkg"\nexport const f = (x: number): number => { any(x); return x }'],
    ])("%s can change what is used", async (b, use) => {
      expect((await asked(b, use))[0]).toBe("refused")
    })
    it.each([
      ["patch(Number)", isInteger.use, "Number", "pkg"],
      ["any(Number)", isInteger.use, "Number", "pkg"],
      ["any(Number)", 'export const f = (s: string): number => Number(s)', "Number", "pkg"],
      ["patch(String)", trim.use, "String", "pkg"],
      ["expect(1).toBe(Number)", isInteger.use, "Number", "@unknown/runner"],
    ])("%s is assumed not to change it, and the report says so", async (b, use, owner, to) => {
      expect(await asked(b, use)).toEqual(["extracted", `v:a.ts#f uses \`${owner}\` in line 1, and b.ts:4 hands it to the package \`${to}\`, which is assumed not to change it (spec 007 §10)`])
    })
    // (`any` gives an `any` back, which nobody takes here.)
    it("a constructor does not come back where the result is dropped", async () => {
      expect((await asked("any(Number); const put = (o: any): void => { o.isInteger = 1 }", isInteger.use))[0]).toBe("extracted")
      expect((await asked("export const held = any(Number); const put = (o: any): void => { o.isInteger = 1 }", isInteger.use))[0]).toBe("refused")
    })
    it.each(["map(Number)", "map(Number.isInteger)", "patch(Math)", "patch(Number.EPSILON)", "patch(String)"])("%s says nothing of another one", async (b) => {
      expect(await asked(b, isInteger.use)).toEqual(["extracted"])
    })
    // The types can come from the TypeScript source of the package, which need not be the code that runs.
    describe("whose types are its source is not read either", () => {
      const manifest = (types: string) => `{ "name": "pkg", "version": "1.0.0", "type": "module", "main": "index.js", "types": "${types}" }`
      const told = async (types: string, text: string, b: string, use: string) => {
        const root = project({ "node_modules/pkg/package.json": manifest(types), [`node_modules/pkg/${types}`]: text, "a.ts": `${use}\n`, "b.ts": b })
        const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
        return [outcomes.find((o) => o.decl === "v:a.ts#f")?.status, ...program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith("a:realm.1.")).map((a) => a.note)]
      }
      it.each<readonly [body: string, call: string, use: Case, changes: boolean, status: string]>([
        ["(o) { o.abs = () => 7 }", "patch(Math)", abs, true, "refused"],
        ["(o) { o.trim = function () { return this } }", "patch(String.prototype)", trim, true, "refused"],
        ["(o) { return o }", "patch(Math).abs = () => 7", abs, true, "refused"],
        ["(o) { void Object.keys(o).length }", "patch(Math)", abs, false, "refused"],
        // The constructor is assumed to stay as it is, and the report says so.
        ["(o) { void o.name }", "patch(Number)", isInteger, false, "extracted"],
      ])("function patch%s, called as %s", async (body, call, { use, call: ask }, changes, status) => {
        const b = `import { patch } from "pkg"\n${call}\n`
        const root = project({ "node_modules/pkg/package.json": manifest("index.ts"), "node_modules/pkg/index.js": `export function patch${body}\n`, "a.ts": `${use}\n`, "b.ts": b })
        const at = (file: string) => JSON.stringify(pathToFileURL(join(root, file)).href)
        const run = `const { f } = await import(${at("a.ts")}); const before = ${ask}; await import(${at("b.ts")}); process.stdout.write(String(before !== ${ask}))`
        expect(runCommand(process.execPath, ["--no-warnings", "--input-type=module", "--eval", run]).stdout, "Node").toBe(String(changes))
        const declared = await told("index.d.ts", "export declare function patch(o: any): any\n", b, use)
        expect(declared[0]).toBe(status)
        const typed = body.replace("(o)", "(this: any, o: any): any").replace("function ()", "function (this: any)")
        expect(await told("index.ts", `export function patch${typed}\n`, b, use)).toEqual(declared)
        expect(await told("index.ts", `export const patch = function${typed}\n`, b, use)).toEqual(declared)
      })
      it.each([
        ["a key", '"max"', "(Math as any)[own] = () => 7", abs],
        ["a primitive", "1", "(Object.prototype as any).valueOf = own", { use: "export const S: { v: number } = { v: 1 }\nexport const f = (): number => S.v", call: "f()" }],
        ["an object", "{ n: 1 }", "export const held = [Number]\nown.isInteger = () => false", isInteger],
        ["a class", "class { }", "export const held = [String]\nown.prototype.includes = () => true", includes],
      ] as const)("%s that its source shows is not believed", async (_, own, write, { use }) => {
        const b = `import { own } from "pkg"\n${write}\n`
        expect(await told("index.ts", `export const own: any = ${own}\n`, b, use)).toEqual(["refused"])
        expect(await told("index.d.ts", "export declare const own: any\n", b, use)).toEqual(["refused"])
      })
    })
    // Under a type that does not say so.
    describe("can give a built-in object", () => {
      const files = (b: string, use: string) => ({
        "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "main": "index.js", "types": "index.d.ts" }',
        "node_modules/pkg/index.js": "export const own = Math\nexport const Text = String\nexport const all = globalThis\nexport const give = () => Math\nexport const later = async () => Math\nexport const holds = { own: Math, list: [Math] }\nexport const on = (f) => f(Math)\nexport const run = ({ f }) => f(Math)\nexport const keep = () => {}\nexport const list = Array.prototype\n",
        "node_modules/pkg/index.d.ts": "export declare const own: any\nexport declare const Text: any\nexport declare const all: any\nexport declare function give<T>(): T\nexport declare function later(): Promise<any>\nexport declare const holds: { own: unknown; list: any[] }\nexport declare function on(f: (o: any) => void): void\nexport declare function run(o: { f: (o: any) => void }): void\nexport declare function keep(o: unknown): void\nexport declare const list: any\n",
        "node_modules/pkg/global.d.ts": "declare const loose: any",
        "a.ts": `${use}\n`, "b.ts": `${b}\nexport {}\n`,
      })
      /** What is said of `f`: its status, and what it is assumed to take for granted. */
      const said = async (all: Readonly<Record<string, string>>) => {
        const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: project(all) })
        return [outcomes.find((o) => o.decl === "v:a.ts#f")?.status, ...realmEntries(program).filter((a) => a.id.startsWith("a:realm.1.f.")).map((a) => a.note)]
      }
      const math = (b: string) => [b, abs] as const
      it.each<readonly [string, Case]>([
        ...[
          'import { own } from "pkg"; own.abs = () => 7',
          'import { own as m } from "pkg"; m["abs"] = () => 7',
          'import * as pkg from "pkg"; pkg.own.abs = () => 7',
          'import { own } from "pkg"; Object.assign(own, { abs: () => 7 })',
          'import { own } from "pkg"; const put = (o: any): void => { o.abs = () => 7 }; put(own)',
          'import { own } from "pkg"; function put(n: number, ...os: any): void { os[0].abs = () => n }; put(7, own)',
          'import { own } from "pkg"; function put<T>(o: T): void { (o as any).abs = () => 7 }; put(own)',
          'import { own } from "pkg"; ((o: any): void => { o.abs = () => 7 })(own)',
          'import { own } from "pkg"; let o: any; o = own; o.abs = () => 7',
          'import { holds } from "pkg"; let o: any; ({ own: o } = holds); o.abs = () => 7',
          'import { holds } from "pkg"; const { own: o }: any = holds; o.abs = () => 7',
          'import { holds } from "pkg"; (holds.own as any).abs = () => 7',
          'import { holds } from "pkg"; for (const o of holds.list) o.abs = () => 7',
          'import { holds } from "pkg"; holds.list.forEach((o: any) => { o.abs = () => 7 })',
          'import { own } from "pkg"; const o: { readonly m: any; readonly n: number } = { m: own, n: 1 }; o.m.abs = () => 7',
          'import { own } from "pkg"; const o: any[] = [own]; o[0].abs = () => 7',
          'import { own } from "pkg"; const o: any = { ...{ own } }; o.own.abs = () => 7',
          'import { own } from "pkg"; const { o }: any = { o: own }; o.abs = () => 7',
          'import { own } from "pkg"; const o: any = own ?? {}; o.abs = () => 7',
          'import { own } from "pkg"; const o: any = own ? own : {}; o.abs = () => 7',
          'import { own } from "pkg"; const o: any = Object.freeze([own]); o[0].abs = () => 7',
          'import { give } from "pkg"; give<any>().abs = () => 7',
          'import { give } from "pkg"; const get = (): any => { return give() }; get().abs = () => 7',
          'import { give } from "pkg"; const get = (): any => give(); get().abs = () => 7',
          'import { later } from "pkg"; (await later()).abs = () => 7',
          '(await import("pkg")).own.abs = () => 7',
          'import { on } from "pkg"; on((o) => { o.abs = () => 7 })',
          'import { on } from "pkg"; const put = (o: any): void => { o.abs = () => 7 }; on(put)',
          'import { run } from "pkg"; run({ f: (o) => { o.abs = () => 7 } })',
          'import { run } from "pkg"; run({ f(o) { o.abs = () => 7 } })',
          'import { all } from "pkg"; all.Math = { abs: () => 7 }',
          'import { own } from "pkg"; own.__defineGetter__("abs", () => () => 7)',
          'import { own } from "pkg"; own.__defineSetter__("abs", () => 1); own.__defineGetter__("abs", () => () => 7)',
          'import { own } from "pkg"; own.__defineGetter__.call(own, "abs", () => () => 7)',
          'import { own } from "pkg"; const { __defineGetter__: d } = own; d.call(own, "abs", () => () => 7)',
          'import { holds } from "pkg"; const { own: { __defineGetter__: d } }: any = holds; d.call(holds.own, "abs", () => () => 7)',
          // A function of the library that writes, by another name.
          'import { own } from "pkg"; const go = (g: any): void => { g(own, { abs: () => 7 }) }; go(Object.assign)',
          'import { own } from "pkg"; [Object.assign].forEach((g) => { g(own, { abs: () => 7 }) })',
          'import { own } from "pkg"; const { assign } = Object; assign(own, { abs: () => 7 })',
          // Where nobody can say who made the value.
          'import { give } from "pkg"; (give<() => void>() as any).abs = () => 7',
          'import { give } from "pkg"; (give<{ readonly n: number }>() as any).abs = () => 7',
          'import { give } from "pkg"; give<Record<string, any>>()["abs"] = () => 7',
          'import { give } from "pkg"; Object.assign(give<Record<string, any>>(), { abs: () => 7 })',
          'import { own } from "pkg"; const run = (g: (o: any) => void): void => g(own); run((o) => { o.abs = () => 7 })',
          'import { own } from "pkg"; class H { o = own; go(): void { this.o.abs = () => 7 } }; new H().go()',
          'import { own } from "pkg"; class H { put(o: any): void { o.abs = () => 7 } }; new H().put(own)',
          'import { own } from "pkg"; class H { constructor() { return own } }; (new H() as any).abs = () => 7',
          'import { own } from "pkg"; const h = { get o(): any { return own } }; h.o.abs = () => 7',
          'import { own } from "pkg"; const h: any = {}; h.o = own; h.o.abs = () => 7',
          'import { own } from "pkg"; function* g(): Generator<any> { yield own }; for (const o of g()) o.abs = () => 7',
          'import { own } from "pkg"; try { throw own } catch (o: any) { o.abs = () => 7 }',
          'import { own } from "pkg"; function put(o: any): void { o.abs = () => 7 }; put.call(null, own)',
          'import { own } from "pkg"; function put(..._: any[]): void { (arguments[0] as any).abs = () => 7 }; put(own)',
          'import { own } from "pkg"; new WeakRef<any>(own).deref().abs = () => 7',
          'import { own } from "pkg"; const o: any = JSON.parse("[1]", () => own); o.abs = () => 7',
          'import { on } from "pkg"; on(function (this: any, o: any) { const own = this ?? o; own.abs = () => 7 })',
          'import { all } from "pkg"; const { Math: m } = all; m.abs = () => 7',
          'import { own } from "pkg"; const k: string = ["a", "bs"].join(""); own[k] = () => 7',
          'import { own } from "pkg"; Object.defineProperty(own, "abs", { value: () => 7 })',
          'import { own } from "pkg"; Reflect.set(own, "abs", () => 7)',
          'import { give } from "pkg"; const m: any = give(); m.abs = () => 7',
          'import { give } from "pkg"; (give() as any).abs = () => 7',
          'import { give } from "pkg"; (give<object>() as any).abs = () => 7',
          'import { give } from "pkg"; (give<{}>() as { abs: unknown }).abs = () => 7',
          'import { give } from "pkg"; function put<T extends {} | undefined>(): void { (give<T>() as any).abs = () => 7 }; put()',
        ].map(math),
        ['import { Text } from "pkg"; Text.prototype.trim = () => "x"', trim],
        // The library writes to what it makes.
        ...[
          "class L extends Array<number> { constructor() { super(); return list } }; L.from([1, 2, 3, 4])",
          "class L extends Array<number> { constructor() { super(); return list } }; const l: any = [1, 2, 3, 4]; l.constructor = L; l.map((n: number) => n)",
          "Array.from.call(function () { return list } as any, [1, 2, 3, 4] as any, undefined as any)",
          "Array.of.call(function () { return list } as any, 1, 2, 3, 4)",
          "const from: any = Array.from; from.call(function () { return list }, [1, 2, 3, 4])",
          "const { from }: any = Array; from.call(function () { return list }, [1, 2, 3, 4])",
          "new (new Proxy(Array, { construct: () => list }))(); (new Proxy(Array, { construct: () => list }) as any).from([1, 2, 3, 4])",
          "class L extends Array<number> { static get [Object.getOwnPropertySymbols(Array)[0]!](): any { return function () { return list } } }; const l = new L(); l.push(1, 2, 3, 4); l.map((n) => n)",
          "const make: any = { [Object.getOwnPropertySymbols(Array)[0]!]: function () { return list } }; const l: any = [1, 2, 3, 4]; l.constructor = make; l.map((n: number) => n)",
        ].map((b): readonly [string, Case] => [`import { list } from "pkg"; ${b}`, { use: "export const f = (xs: readonly number[]): number => xs[3] ?? 0", call: "f([])" }]),
      ])("%s", async (b, { use, call }) => {
        const all = files(b, use)
        const root = project(all)
        const at = (file: string) => JSON.stringify(pathToFileURL(join(root, file)).href)
        const run = `const { f } = await import(${at("a.ts")}); const before = ${call}; await import(${at("b.ts")}); process.stdout.write(String(before !== ${call}))`
        expect(runCommand(process.execPath, ["--no-warnings", "--input-type=module", "--eval", run]).stdout, "Node").toBe("true")
        const [status, ...notes] = await said(all)
        expect(status).toBe("extracted")
        expect(notes.length).toBeGreaterThan(0)
        for (const note of notes) expect(note).toMatch(NOTE_OF_F)
      })
      const note = (what: string, ...at: readonly string[]) => noteOf("v:a.ts#f", what, ...at)
      it("each function that uses the member names each write, through a constant too", async () => {
        const b = 'import { own } from "pkg"\nconst o: any = own\no.abs = () => 7\nObject.assign(o, { abs: 1 })\no.max = 1'
        expect(await said(files(b, abs.use))).toEqual(["extracted", note("uses `abs` of some built-in object in line 1", "b.ts:3:1 (reaches 1)", "b.ts:4:1 (reaches 1)")])
        expect(await said(files('import { own } from "pkg"; own.abs = 1', "const SEVEN = Math.abs(-7)\nexport const f = (): number => SEVEN"))).toEqual(["extracted", note("uses `SEVEN`, which uses `abs` of some built-in object in line 1", "b.ts:1:28 (reaches 2)")])
      })
      it("a list and a text have a length of their own, another object can lack one", async () => {
        const b = 'import { own } from "pkg"; own.length = 1'
        expect(await said(files(b, "export const f = (xs: readonly number[], s: string, p: readonly [number, number]): number => xs.length + s.length + p.length"))).toEqual(["extracted"])
        expect((await said(files(b, "export const f = (o: { readonly length?: number }): number => o.length ?? 0"))).slice(1)).toEqual([expect.stringMatching(/^v:a\.ts#f uses `length` /)])
      })
      it("a use is named by the member that is written, before any member", async () => {
        const b = 'import { own } from "pkg"; export const put = (k: string): void => { own[k] = 1 }; own.abs = 1'
        expect(await said(files(b, abs.use))).toEqual(["extracted", expect.stringMatching(/^v:a\.ts#f uses `abs` of /)])
      })
      it("the places that reach most come first", async () => {
        const use = "export const f = (n: number): number => Math.abs(n) + Math.max(n, 1)\nexport const g = (n: number): number => Math.max(n, 2)"
        expect(await said(files('import { own } from "pkg"\nown.abs = 1\nown.max = 1', use))).toEqual(["extracted", expect.stringContaining("could change: b.ts:3:1 (reaches 2); b.ts:2:1 (reaches 1)")])
      })
      it.each([
        ["used in another file", 'import { on } from "pkg"; on(() => 0)', 1],
        ["loaded there", 'void import("pkg")', 1],
        ["there for a name that it puts on the global object", '/// <reference path="./node_modules/pkg/global.d.ts" />\nexport const all: unknown[] = [loose]', 1],
        ["required there", 'declare const require: (name: string) => unknown\nexport const all: unknown[] = [require("pkg")]', 1],
        ["handed on there", 'export { own } from "pkg"', 1],
        ["there for its types alone", 'import type { own } from "pkg"; export type T = typeof own; export type { own as t } from "pkg"', 1],
      ])("a value that nobody knows is one where a package is %s", async (_, c, count) => {
        const [status, ...notes] = await said({ ...files("export const put = (o: any): void => { o.abs = () => 7 }", abs.use), "c.ts": `${c}\n` })
        expect([status, notes.length]).toEqual(["extracted", count])
      })
      it("such a value can be the global object, and one entry names each place that writes to one", async () => {
        const uses = async (b: string): Promise<string[]> => {
          const { program } = await extractTypeValid("tsconfig.json", { repoRoot: project(files(b, "export const f = (s: string): number => parseInt(s, 10)")) })
          return program.modules.flatMap((m) => m.assumptions).flatMap(({ id }) => (id.startsWith("a:realm.1.f.") ? [id] : [])).sort()
        }
        expect(await uses('import { all } from "pkg"; all.parseInt = () => 7')).toEqual(["a:realm.1.f.unshown"])
        expect(await uses('import { all } from "pkg"; const k: string = ["parse", "Int"].join(""); all[k] = () => 7')).toEqual(["a:realm.1.f.unshown"])
        expect(await uses('import { all } from "pkg"; all.parseInt = () => 7\nall.parseInt = () => 8')).toEqual(["a:realm.1.f.unshown"])
      })
      it("code on such a value can write module state", async () => {
        const state = "export const SEVENS: number[] = [7]\nexport const f = (): number => SEVENS.length"
        expect(await said(files('import { own } from "pkg"; own.abs = () => 7', state))).toEqual(["extracted", note("holds or reads module state", "b.ts:1:28 (reaches 2)")])
        // (It can be an object of Node, by which a module that is loaded later can be another one: T-P6-533.)
        for (const code of ["own.abs = 7", "own.label = () => 7"]) expect(await said(files(`import { own } from "pkg"; ${code}`, state))).toEqual(["extracted", note("holds or reads module state", "b.ts:1:28 (reaches 2)")])
        const plain = "export const S: { readonly v: number } = { v: 1 }\nexport const f = (): number => S.v"
        expect(await said(files('import { own } from "pkg"; own[Symbol.iterator] = () => 7', plain))).toEqual(["extracted", note("holds or reads module state", "b.ts:1:28 (reaches 2)")])
        // (Under any key, the read of `v` is a use, and the state itself uses nothing.)
        const { program } = await extractTypeValid("tsconfig.json", { repoRoot: project(files('import { own } from "pkg"; export const put = (k: string): void => { own[k] = () => 7 }', plain)) })
        expect(realmEntries(program).map(({ note }) => note)).toContainEqual(expect.stringMatching(/^v:a\.ts#S holds or reads module state, .*: b\.ts:1:70 /))
        expect(await said(files('import { own } from "pkg"; own.includes = () => true', "const L: number[] = [7]\nexport const o = (): boolean => L.includes(7)\nexport const f = (): number => L.length"))).toEqual(["extracted", expect.stringMatching(/^v:a\.ts#f holds or reads module state, .*: b\.ts:1:28 /)])
      })
      it("a parameter can be such a value, whatever its type says", async () => {
        const b = 'import { own } from "pkg"\nexport const all: unknown = own\nexport const g = (o: Date): void => { Object.assign(o, { max: 1 }) }'
        expect(await said(files(b, "export const f = (x: number): number => Math.max(x, 1)"))).toEqual(["extracted", note("uses `max` of some built-in object in line 1", "b.ts:3:39 (reaches 1)")])
      })
      it("a member that the function does not use says nothing of it", async () => {
        expect(await said(files('import { own } from "pkg"; own.abs = 1', isInteger.use))).toEqual(["extracted"])
      })
      it("nobody asks where the value comes from", async () => {
        expect(await said(files('import { own } from "pkg"; const make = (): any => ({ own }); make().abs = () => 7', abs.use))).toEqual(["extracted", expect.stringMatching(/^v:a\.ts#f uses `abs` of some built-in object in line 1, .*: b\.ts:1:\d+ \(reaches 1\)$/)])
      })
      it.each([
        ["a name that no built-in has", 'import { own } from "pkg"; own.label = () => 7'],
        ["an object that stands there", 'import { own } from "pkg"; const o: any = { own }; o.abs = () => 7'],
        ["a class", 'import { own } from "pkg"; class A { n = own }; (A as any).abs = 1'],
      ])("%s is not one", async (_, b) => {
        expect(await said(files(b, abs.use))).toEqual(["extracted"])
      })
      it.each([
        ["a value whose type says that it is another object", 'import { give } from "pkg"; give<{ abs: number }>().abs = 1'],
        ["one of two, whose types both say it", 'import { give } from "pkg"; const m = give<{ abs: number } | { abs: number; n: 1 } | null>(); if (m) m.abs = 1'],
        ["a field under one of its names", 'import { give } from "pkg"; const o = give<{ at: number; abs: number }>(); const put = (k: "at" | "abs"): void => { (o as any)[k] = 1 }; put("abs")'],
      ])("%s can be one", async (_, b) => {
        expect(await said(files(b, abs.use))).toEqual(["extracted", expect.stringMatching(NOTE_OF_F)])
      })
      // (The sweep of `lower-panic-fixtures.test.ts` compares no assumptions.)
      it("where the checker fails to answer, each function that has an entry keeps it or is refused", { timeout: 900_000 }, async () => {
        const use = "export const f = (n: number): number => Math.abs(n)\nexport const g = (n: number): boolean => Number.isInteger(n)\nexport const SEVENS: number[] = [7]\nexport const h = (): number => SEVENS.length\nconst CLOSED: number[] = [7]\nexport const l = (): boolean => CLOSED.includes(7)\nexport const m = (): number => CLOSED.length\nexport const p = (): number => parseInt(\"7\")\nconst SEVEN = Math.abs(-7)\nexport const k = (): number => SEVEN"
        const root = project(files('import { keep, own } from "pkg"\nown.abs = () => 7\nown.includes = () => true\nown.parseInt = () => 7\nkeep(Number)\nexport const put = (o: { n: number } | { m: number }, key: "abs" | "at"): void => { (o as any)[key] = 1 }', use))
        /** The read, and who asks for it: many reads go through one function. */
        const ASKED_BY = /(?:built-in-writes|built-in-source|built-in-unshown|shown-value|changed-built-in)\.ts:\d+:\d+/g
        /** With a failure at the read `at` of these files, and, if it recurs, at every later one from the same place. */
        const run = async (at?: number, recurs = false) => {
          const places: string[] = []
          probeNativeReads(() => {
            const [read, ...above] = (new Error().stack ?? "").match(ASKED_BY) ?? []
            const place = read === undefined ? undefined : `${read} of ${above.find((frame) => !frame.startsWith("built-in-source"))}`
            if (place === undefined) return
            places.push(place)
            if (at !== undefined && (places.length - 1 === at || (recurs && places.length > at && places[at] === place))) throw new Error("injected checker panic (T-P6-490)")
          })
          try {
            const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
            const entries = program.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith("a:realm.1.")).map((a) => a.id.slice("a:realm.1.".length).replace(/\d+$/, "n")).filter((id) => id !== "unshown")
            return { places, entries: new Set(entries), refused: new Set(outcomes.filter((o) => o.status === "refused").map((o) => o.decl.split("#")[1])) }
          } finally {
            probeNativeReads(undefined)
          }
        }
        const { places, entries } = await run()
        expect([...entries].sort()).toEqual(["CLOSED.unshown", "SEVEN.unshown", "SEVENS.unshown", "f.unshown", "g.Number.pkg", "g.unshown", "h.unshown", "k.unshown", "l.unshown", "m.unshown", "p.unshown"])
        const lost: string[] = []
        for (const place of new Set(places)) for (const [at, recurs] of [[places.indexOf(place), false], [places.lastIndexOf(place), false], [places.indexOf(place), true]] as const) {
          const got = await run(at, recurs)
          for (const entry of entries) if (!got.entries.has(entry) && !got.refused.has(entry.split(".")[0]!)) lost.push(`${entry}: read ${at}, ${place}${recurs ? ", and each later one" : ""}`)
        }
        expect(lost).toEqual([])
      })
      it("tempo keeps its functions, and each that uses a built-in or state has one entry", async () => {
        const { outcomes, program } = await extractProgram("fixtures/generality/tempo@e80e7f2/tsconfig.json", { repoRoot: join(import.meta.dirname, "../../..") })
        expect(outcomes.filter((o) => o.status === "extracted")).toHaveLength(69)
        const entries = realmEntries(program)
        expect(entries.map((a) => a.id)).toContain("a:realm.1.addDay.unshown")
        expect(entries.every((a) => /\/src\/ap\.ts:10:28 \(reaches 66\)/.test(a.note))).toBe(true)
        // Of the three others, two have nothing to do with built-ins or state, and one calls a function that says it.
        const noted = new Set(entries.map((a) => a.note.split(" ")[0]))
        expect(outcomes.filter((o) => o.status === "extracted" && !noted.has(o.decl)).map((o) => o.decl.split("#")[1])).toEqual(["specDate", "minsToOffset", "DAY"])
      }, 60_000)
    })
  })
  const declaresAgain = (b: string) => extractTypeValid("tsconfig.json", { repoRoot: project({ "a.ts": "export const f = (s: string): number => parseInt(s, 10)\n", "b.ts": b }) })
  it.each(["function parseInt(s: string, radix?: number): number { return 7 }", "namespace parseInt { export const a = 1 }"])("a script that declares the name again is no part of a project that is accepted (T-P6-563): %s", async (declaration) => {
    await expect(declaresAgain(`// @ts-ignore\n${declaration}\n`)).rejects.toThrow(/TSL-E011 Name shared between files: "parseInt" is declared in b\.ts/)
  })
  it("a module that declares the name again changes nothing", async () => {
    const { outcomes } = await declaresAgain("function parseInt(s: string, radix?: number): number { return 7 }\nexport const g = parseInt\n")
    expect(outcomes.find((o) => o.decl === "v:a.ts#f")?.status).toBe("extracted")
  })
})

/** Functions that use built-ins, most of them without a name. Each is closed. */
const READERS: Readonly<Record<string, string>> = {
  arithmetic: "() => { const n = 3; return (n + 2) * 7 % 5 > 1 && n !== 2 ? -n : n ** 2 }",
  text: '() => { const a = "ab"; return a + "c" + 1 + `${a}${2}${true}` }',
  forOfList: "() => { let n = 0; for (const x of [1, 2, 3]) { if (x === 3) break; n += x } return n }",
  forOfText: '() => { let s = ""; for (const c of "abc") s += c; return s }',
  forOfMap: '() => { let n = 0; for (const [k, v] of new Map([["a", 1]])) n += v + k.length; return n }',
  forOfSet: "() => { let n = 0; for (const v of new Set([1, 2])) n += v; return n }",
  spreadList: "() => { const xs = [1, 2]; return [0, ...xs].length }",
  spreadCall: "() => { const xs = [1, 2]; return Math.max(...xs) }",
  spreadRecord: "() => { const o = { a: 1 }; return { ...o, b: 2 }.b }",
  listPattern: "() => { const [a, , b = 4] = [1, 2]; return a + b }",
  assignedPattern: "() => { let a = 1, b = 2; [a, b] = [b, a]; return a - b }",
  recordPattern: "() => { const { a, b = 3 }: { a: number; b?: number } = { a: 1 }; return a + b }",
  optionalField: "() => { const o: { n?: number } = {}; return o.n ?? 5 }",
  dictionary: '() => { const o: Record<string, number> = { a: 1 }; const k = ["b"].concat([]).length > 0 ? "b" : "a"; return o[k] ?? 6 }',
  element: "() => { const xs = [1, 2]; const i = xs.length + 1; return xs[i] ?? 8 }",
  inOperator: '() => { const o: { a?: number } = {}; return "a" in o }',
  forIn: "() => { let s = 0; for (const k in { a: 1 }) s += k.length; return s }",
  textOfList: "() => `${[1, [2, 3]]}`",
  addedList: '() => [1, 2] + "x"',
  looseEqual: '() => ([1] as unknown) == "1"',
  compared: "() => new Date(3) < new Date(4)",
  negated: "() => -(new Date(3) as unknown as number)",
  stringOf: "() => String([1, null]) + String(new Date(0).getTime())",
  numberOf: '() => Number(["3"]) + Number("4")',
  computedKey: "() => { const k = [1] as unknown as string; return Object.keys({ [k]: 1 }).length }",
  joined: '() => [1, 2].map((x) => x * 2).filter((x) => x > 2).join("-")',
  sorted: "() => [10, 9, 1].toSorted().concat([5]).flat().length",
  sliced: "() => [1, 2, 3].slice(1).reduce((a, b) => a + b, 0)",
  flatMapped: "() => [1, 2].flatMap((x) => [x, x]).indexOf(2)",
  listFrom: "() => Array.from(new Set([1, 2])).length + Array.of(1).length + Array.from({ length: 2 }, (_, i) => i).length",
  entries: "() => Object.fromEntries(Object.entries({ a: 1 }).map(([k, v]) => [k, v + 1])).a ?? 0",
  grouped: '() => Object.keys(Object.groupBy([1, 2], (x) => (x > 1 ? "a" : "b"))).length',
  assigned: "() => Object.assign({}, { a: 2 }).a",
  json: '() => JSON.stringify({ a: [1, "x"], d: new Date(0) }, null, 1)',
  parsed: '() => (JSON.parse("[1,2]") as number[]).length',
  mapped: '() => { const m = new Map<string, number>(); m.set("a", 1); return (m.get("a") ?? 0) + m.size + (m.has("b") ? 1 : 0) }',
  mapFrom: '() => new Map([["a", 1], ["b", 2]]).size',
  setFrom: "() => new Set([1, 1, 2]).size + [...new Set([1]).union(new Set([2]))].length",
  replaced: '() => "aab".replace(/a/g, "c") + "aab".replaceAll("a", "d") + "b".replace("b", (x) => x + x)',
  matched: '() => (/(?<n>a)b/.exec("ab")?.groups?.n ?? "") + ("xay".match(/a/)?.index ?? 0) + "xa".search(/a/)',
  tested: '() => /^a/i.test("Ab")',
  matchAll: '() => [..."a1b2".matchAll(/\\d/g)].length',
  splitText: '() => "a-b".split("-").length + "a1b".split(/\\d/).length',
  cut: '() => "abc".slice(1).padStart(4, "x").toUpperCase().at(-1) ?? ""',
  numbers: "() => (3.14159).toFixed(2) + (255).toString(16) + Number.parseFloat('1.5')",
  dates: "() => new Date(0).toISOString() + new Date(2020, 1, 1).getMonth()",
  caught: '() => { try { throw new RangeError("no") } catch (e) { return e instanceof RangeError ? e.message : "" } }',
  instanceOf: "() => ([1] as unknown) instanceof Array",
  classes: "() => { class A { n = 1; get() { return this.n } } class B extends A { m = 2 } return new B().get() + new B().m }",
  generator: "() => { function* g() { yield 1; yield* [2, 3] } return [...g()].length }",
  tagged: '() => { const t = (s: TemplateStringsArray, ...v: number[]) => s.raw.length + v.length; return t`a${1}b` }',
  raw: "() => String.raw`a${1}b`",
  called: "() => { const f = (...xs: number[]) => xs.length; return f.call(null, 1, 2) + f.apply(null, [1]) + f.bind(null)(3) }",
  symbols: '() => { const s = Symbol("a"); return s.description ?? "" }',
  bigints: "() => (2n ** 70n).toString() + BigInt.asUintN(8, 257n)",
  chosen: '() => { const m: Record<string, (x: number) => number> = { abs: Math.abs }; return Object.values(m)[0]?.(-1) ?? 0 }',
}
/** What the realm of a reader is asked: whether the answer changes where the member is another one, and, for a name that the object does not
 * have, where it has one. */
const PROBE = `(readers, names) => {
  const { apply, defineProperty, deleteProperty, getOwnPropertyDescriptor, ownKeys, has } = Reflect
  const isObject = (v) => v !== null && (typeof v === "object" || typeof v === "function")
  const owners = []
  for (const key of ownKeys(globalThis)) {
    const value = typeof key === "string" && /^[A-Z]/.test(key) && key !== "WebAssembly" ? globalThis[key] : undefined
    if (!isObject(value)) continue
    owners[owners.length] = { owner: key, side: "static", object: value }
    if (typeof value === "function" && isObject(value.prototype)) owners[owners.length] = { owner: key, side: "instance", object: value.prototype }
  }
  const list = Reflect.getPrototypeOf([][Symbol.iterator]())
  owners[owners.length] = { owner: "ArrayIterator", side: "instance", object: list }
  owners[owners.length] = { owner: "Generator", side: "instance", object: Reflect.getPrototypeOf(function* () {}).prototype }
  const run = (f) => { try { const v = f(); return typeof v + ":" + (typeof v === "object" ? "o" : String_(v)) } catch (e) { return "throws " + (e === mark ? "mark" : "other") } }
  const mark = { mark: true }
  const String_ = String
  const want = {}
  for (const name in readers) want[name] = run(readers[name])
  const found = []
  const none = (o) => { const d = { __proto__: null }; for (const k of ownKeys(o)) d[k] = o[k]; return d }
  for (let i = 0; i < owners.length; i++) {
    const { owner, side, object } = owners[i]
    const own = ownKeys(object)
    const keys = []
    for (let j = 0; j < own.length; j++) keys[j] = own[j]
    for (let j = 0; j < names.length; j++) if (!has(object, names[j]) && owner !== "Math") keys[keys.length] = names[j]
    for (let j = 0; j < keys.length; j++) {
      const key = keys[j]
      const old = getOwnPropertyDescriptor(object, key)
      // (The length of Array.prototype, a list itself, takes only a length.)
      if ((old !== undefined && !old.configurable && !old.writable) || (key === "length" && Array.isArray(object))) continue
      const before = old === undefined ? undefined : none(old)
      // The names that every value may be asked for are given a value that throws where it is called, read or not.
      const other = none({ configurable: true, get() { throw mark }, set() { throw mark } })
      const changed = none({ value: () => { throw mark } })
      // Both lists are full before the change: a store into a list past its end asks the prototype.
      const hit = [], got = []
      for (const name in readers) got[(hit[hit.length] = name, hit.length - 1)] = ""
      const ok = before !== undefined && !before.configurable ? defineProperty(object, key, changed) : defineProperty(object, key, other)
      if (!ok) continue
      for (let k = 0; k < hit.length; k++) got[k] = run(readers[hit[k]])
      if (before === undefined) deleteProperty(object, key)
      else defineProperty(object, key, before)
      const member = typeof key === "symbol" ? "@@" + key.description.slice(7) : key
      for (let k = 0; k < hit.length; k++) if (got[k] !== want[hit[k]]) found[found.length] = { reader: hit[k], owner, side, member }
    }
  }
  return JSON.stringify(found)
}`

/** Whoever changes in Node when a member changes. */
function changedInNode(): readonly (Pick<BuiltInChange, "owner" | "side" | "member"> & { readonly reader: string })[] {
  const readers = Object.entries(READERS).map(([name, text]) => `${name}: ${text}`).join(",\n")
  const names = [...new Set([...READ_UNNAMED, ...catalogueRows().filter((row) => row.ref.placement === "instance").map((row) => row.ref.member), "n", "a", "b", "0", "1", "3"])]
  return JSON.parse(runInContext(`(${PROBE})(${stripTypeScriptTypes(`({${readers}})`)}, ${JSON.stringify(names)})`, createContext({}))) as never
}

describe("who uses a built-in", () => {
  it("is everything whose answer changes in Node when the member is another one", () => {
    const changed = changedInNode()
    // Neither the harness nor a reader stopped before it asked anything.
    expect(changed.length).toBeGreaterThan(150)
    const root = project({ "a.ts": Object.entries(READERS).map(([name, text]) => `export const ${name} = ${text}\n`).join("") })
    const missed = withProject({ tsconfig: "tsconfig.json", repoRoot: root }, ({ adapter, program, sourceFiles }) => {
      const inputs: ChangeInputs = { adapter, program, sourceFiles, repoRoot: root }
      const text = sourceFiles.find((file) => file.fileName.endsWith("a.ts"))!.text
      let at = 0
      const functions = Object.keys(READERS).map((name) => {
        const start = at
        at = text.indexOf("\n", at) + 1
        return { id: name, name, span: { file: "a.ts", start, end: at } }
      })
      const tsir = { modules: [{ functions, constants: [] }] } as unknown as TsirProgram
      const users = new Map<string, ReadonlySet<string>>()
      const usersFor = ({ owner, side, member }: (typeof changed)[number]): ReadonlySet<string> => {
        const key = `${owner} ${side} ${member}`
        if (!users.has(key)) users.set(key, new Set(usersOf(tsir, inputs, [{ owner, side, member, at: { file: "b.ts", start: 0, end: 0, line: 1, column: 1 } as never }]).map((u) => u.decl)))
        return users.get(key)!
      }
      return changed.filter((c) => !usersFor(c).has(c.reader)).map((c) => `${c.reader}: ${c.owner} ${c.side} ${c.member}`)
    })
    expect(missed).toEqual([])
  })
})

it("an assignment to the length, the name or the prototype of a constructor changes nothing in Node", () => {
  const owners = JSON.stringify([...new Set(catalogueRows().map((row) => row.ref.owner))])
  const code = `const C = globalThis; ${owners}.flatMap((o) => typeof C[o] !== "function" || !Object.hasOwn(C[o], "prototype") ? [] : ["length", "name", "prototype"].map((m) => { const old = C[o][m]; try { C[o][m] = {} } catch {} return [o, C[o][m] === old] }))`
  const seen = runInNewContext(code) as readonly (readonly [string, boolean])[]
  expect(seen.length).toBeGreaterThan(30)
  expect(seen.filter(([, isSame]) => !isSame)).toEqual([])
})
