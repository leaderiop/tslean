import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { abs, includes, isInteger, project, removeProjects, trim, type Case } from "./support/changed-built-in-project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { NOTE_OF_F, noteOf, realmEntries } from "./support/unshown-entry.ts"
import { sourceStack } from "./support/whole-stack.ts"

shareChecker()

/** T-P6-490 (EL-COMP-007 §10), the part of `changed-built-in.test.ts` about packages: a file of its own, so that no round waits for both (T-P6-785). */
removeProjects()

describe("a program whose other files do not change what is used", () => {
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
            const [read, ...above] = sourceStack().match(ASKED_BY) ?? []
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
        for (const place of new Set(places)) for (const [at, recurs] of [...[...new Set([places.indexOf(place), places.lastIndexOf(place)])].map((at) => [at, false] as const), [places.indexOf(place), true] as const]) {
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
})
