import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { realmsApart } from "../../../tests/support/realms.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { fileOf, Source } from "../src/lower/built-in-source.ts"
import { TO_AN_ARGUMENT, TO_THE_RECEIVER, TO_WHAT_IT_MAKES, unshownWrites } from "../src/lower/built-in-unshown.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { ALTERED, COMPILED, ENDS, GOES_ON, MORE_TARGETS, READERS, SEEN, SHOWN_TARGETS, UNSHOWN } from "./support/shown-target-programs.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()
const realms = realmsApart()

/** T-P6-490 (EL-COMP-007 §10): a write is silent only where the source shows that the program made its target. */

const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }
const NAMES = [...READERS.matchAll(/function (\w+)/g)].map((m) => m[1]!)

/** What a reader is called with. */
const GIVEN: Readonly<Record<string, string>> = { rIdx: "[]", rLen: "{}", rX: "{}" }

const folders: string[] = []
afterAll(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true })
})

/** The readers whose answer in Node is another one after the program ran. */
function changedInNode(title: string, text: string): readonly string[] {
  const js = (code: string): string => stripTypeScriptTypes(code).replaceAll(/^\s*export (?=const|function|class)/gm, "")
  const answers = `[${NAMES.map((name) => `(() => { try { return String(${name}(${GIVEN[name] ?? `"abc"`})) } catch { return "throws" } })()`).join(", ")}]`
  // (The program can have changed the members of a list, so the answers are compared by index.)
  const code = `"use strict"\n${js(READERS)}\nconst before = ${answers}\ntry {\n${COMPILED[title]?.replace("export const go", "const go") ?? js(text)}\ngo()\n} catch { }\nconst after = ${answers}, out = { __proto__: null }\nfor (let i = 0; i < before.length; i++) out[i] = before[i] !== after[i]\nout`
  const seen = realms.answer(code) as Readonly<Record<number, boolean>>
  return NAMES.filter((_, i) => seen[i])
}

async function saidOf(text: string, files: Readonly<Record<string, string>> = {}): Promise<Readonly<Record<string, string>>> {
  const root = mkdtempSync(join(tmpdir(), "tslean-shown-target-"))
  folders.push(root)
  const compilerOptions = { target: "ES2024", lib: ["ESNext"], types: [], strict: true, noUncheckedIndexedAccess: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }
  for (const [name, one] of Object.entries({ "a.ts": READERS, "b.ts": `${text}\n`, ...files, "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts"] }) })) writeFileSync(join(root, name), one)
  const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
  const ids = program.modules.flatMap((m) => m.assumptions).map(({ id }) => id)
  return Object.fromEntries(NAMES.map((name) => {
    const { status } = outcomes.find((o) => o.decl === `v:a.ts#${name}`)!
    return [name, status !== "extracted" ? "refused" : ids.some((id) => id.startsWith(`a:realm.1.${name}.`)) ? "entry" : "silent"]
  }))
}

const LETTER: Readonly<Record<string, string>> = { refused: "R", entry: "E", silent: "-" }
describe("a write whose target the source does not show is never silent", () => {
  for (const [title, want, text, files] of [...SHOWN_TARGETS, ...MORE_TARGETS]) it(`${title}: ${want}`, async () => {
    const said = await saidOf(text, files)
    if (files === undefined) expect(changedInNode(title, text).filter((name) => said[name] === "silent")).toEqual([])
    expect(NAMES.map((name) => LETTER[said[name]!]).join("")).toBe(want)
  })
})

/** Runs each function of the library on objects that say what is written to them, and gives `owner member place` for each that writes. */
const WRITERS = `(() => {
  const found = new Set()
  const settle = async (value) => { try { await value } catch { } }
  const owners = [["ArrayIterator", Reflect.getPrototypeOf([][Symbol.iterator]())]]
  for (const key of Reflect.ownKeys(globalThis)) {
    const value = typeof key === "string" && key !== "globalThis" ? globalThis[key] : undefined
    if (value === null || (typeof value !== "object" && typeof value !== "function")) continue
    owners.push([key, value])
    if (typeof value === "function" && value.prototype) owners.push([key, value.prototype])
  }
  const targets = [() => ({ 0: 2, 1: 1, length: 2 }), () => [2, 1], () => ({ global: true, flags: "g", exec: () => null, lastIndex: 1 }), () => function () {}]
  const lists = [[], ["a"], ["a", 1], ["a", { value: 1 }], [0, 1], [{ a: 1 }], [(a, b) => a - b], [{ a: { value: 1 } }], [0, 0, 1], [[1, 2]], [0, 1, 2]]
  for (const [owner, holder] of owners) for (const key of Reflect.ownKeys(holder)) {
    const { value: f } = Reflect.getOwnPropertyDescriptor(holder, key)
    // (It answers with a promise that nobody waits for.)
    if (typeof f !== "function" || key === "fromAsync") continue
    const watch = (target, place) => {
      const says = (does) => (to, ...rest) => { found.add(owner + " " + String(key) + " " + place); return Reflect[does](to, ...rest.slice(0, does === "set" ? 2 : rest.length)) }
      return new Proxy(target, { set: says("set"), defineProperty: says("defineProperty"), deleteProperty: says("deleteProperty"), setPrototypeOf: says("setPrototypeOf") })
    }
    const run = (on, args) => { try { settle(Reflect.apply(f, on, args)) } catch { } }
    for (const make of targets) for (const args of lists) {
      run(watch(make(), "this"), args)
      run(holder, [watch(make(), "first"), ...args])
      run(holder, ["a", watch(make(), "later"), ...args])
      run(holder, [{}, "a", 1, watch(make(), "receiver")])
      run(function () { return watch(make(), "made") }, args)
    }
  }
  return [...found]
})()`
it("the functions of the library that write to what they get, or to what they are called on, are these", () => {
  const found = (realms.answer(WRITERS) as string[]).map((one) => one.split(" ") as [owner: string, member: string, place: string])
  // The three of RegExp write `lastIndex`, which no prototype has. A frozen object keeps its members.
  const at = (...places: readonly string[]) => new Set(found.filter(([owner, member, place]) => places.includes(place) && owner !== "RegExp" && !["freeze", "seal"].includes(member)).map(([, member]) => member))
  expect(at("this")).toEqual(TO_THE_RECEIVER)
  expect(at("later")).toEqual(new Set())
  // (`fromAsync` is not run.)
  expect(new Set([...at("made"), "fromAsync"])).toEqual(TO_WHAT_IT_MAKES)
  expect([...at("first", "receiver")].filter((member) => !TO_AN_ARGUMENT.has(member))).toEqual([])
  expect(at("first").size).toBeGreaterThan(5)
})

/** What is found in each line, a file of its own. */
const found = (lines: readonly string[], isAltered: boolean, isSeen: boolean, end = "export {}"): readonly string[] => {
  const root = mkdtempSync(join(tmpdir(), "tslean-unshown-"))
  folders.push(root)
  lines.forEach((line, i) => writeFileSync(join(root, `r${i}.ts`), `declare const own: any\ndeclare const k: string\nconst f = (): number => 7\nvoid [k, f, own]\n;${line}\n${end}\n`))
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["*.ts"] }))
  return withProject({ tsconfig: "tsconfig.json", repoRoot: root }, ({ adapter, program, sourceFiles }) => {
    const writes = unshownWrites(new Source({ adapter, program, sourceFiles, repoRoot: root }), isAltered, () => isSeen)
    const by = Map.groupBy(writes, ({ at }) => Number(/r(\d+)\.ts$/.exec(fileOf(at).fileName)![1]))
    return lines.map((_, i) => [...new Set((by.get(i) ?? []).map(({ member = "*", takesCode }) => `${member}${takesCode ? "!" : ""}`))].sort().join(" "))
  })
}
describe("the writes whose target is not shown, line by line", () => {
  const lines = [...UNSHOWN, ...SEEN, ...ALTERED].map(([line]) => line)
  it("where the project changes no built-in", () => {
    expect(found(lines, false, false).map((what, i) => [lines[i], what])).toEqual([...UNSHOWN, ...SEEN, ...ALTERED].map(([line, what]) => [line, what]))
  })
  it("where the write is refused already", () => {
    const seen = SEEN.map(([line]) => line)
    expect(found(seen, false, true).map((what, i) => [seen[i], what])).toEqual(SEEN.map(([line, , what]) => [line, what]))
  })
  it("where the project puts code on a built-in object", () => {
    const altered = ALTERED.map(([line]) => line)
    expect(found(altered, true, true).map((what, i) => [altered[i], what])).toEqual(ALTERED.map(([line, , what]) => [line, what]))
  })
})

/** An object that the program has made still has what it inherits, so a function of the library that writes can be taken out of it. Every way to do that, from every
 * such object, is run in Node, and where it changed the target something is found. */
describe("a function of the library out of an object that the program has made", () => {
  type Taken = readonly [holder: string, setup: string, functions: "to an argument" | "to the receiver" | "to what it makes" | "code"]
  const INHERITS: readonly Taken[] = [
    ["C", "class C extends Object {}", "to an argument"], ["C", "class C extends own.Obj {}", "to an argument"], ["C", "class B extends Object {}; class C extends B {}", "to an argument"],
    ["C", "class C { static assign = f; static set = f; static defineProperty = f }; delete (C as any).assign; delete (C as any).set; delete (C as any).defineProperty; Object.setPrototypeOf(C, own.Obj)", "to an argument"],
    ["o", "const o: any = { __proto__: Object }", "to an argument"], ["o", "const o: any = { __proto__: Reflect }", "to an argument"], ["o", "const o: any = { __proto__: own.Obj }", "to an argument"],
    ["o", "const o: any = { __proto__: { __proto__: own.Obj } }", "to an argument"], ["o", "const o: any = {}; Object.setPrototypeOf(o, own.Obj)", "to an argument"], ["o", "const o: any = {}; o.__proto__ = own.Obj", "to an argument"],
    ["o", "const o: any = { assign: f, ...own.fns }", "to an argument"], ["o", "const o: any = Object.fromEntries(Object.entries(own.fns))", "to an argument"],
    ["o", "const o: any = { __proto__: own.Obj, assign: f, defineProperty: f }; delete o.assign; delete o.defineProperty", "to an argument"],
    ["o", "const o: any = { __proto__: own.Obj, assign: f, defineProperty: f }; Reflect.deleteProperty(o, \"assign\"); Reflect.deleteProperty(o, \"defineProperty\")", "to an argument"],
    ["o", "const o: any = { __proto__: own.Obj, assign: f, defineProperty: f }; for (const key of [\"assign\", \"defineProperty\"]) delete o[key]", "to an argument"],
    ["C", "class C extends Object { static assign = f; static defineProperty = f }; delete (C as any).assign; delete (C as any).defineProperty", "to an argument"],
    ["C", "class C extends Object { assign(): number { return 7 }; defineProperty(): number { return 7 }; static other = f }", "to an argument"], ["C", "class A {}; const B: any = !own.none ? Object : A; class C extends B {}", "to an argument"],
    ["C", "class C extends Object { declare static assign: any; declare static defineProperty: any }", "to an argument"], ["C", "class C extends own.Obj { declare static assign: any; declare static defineProperty: any }", "to an argument"],
    ["C", "class B extends own.Obj { declare static assign: any; declare static defineProperty: any }; class C extends B {}", "to an argument"],
    ["g", "const g: any = (): number => 1; Object.setPrototypeOf(g, own.Obj)", "to an argument"],
    ["l", "const l: any = [1]", "to the receiver"], ["l", "const l: any = [1]; l.push(2)", "to the receiver"], ["l", "const l: any = Object.keys({ a: 1 })", "to the receiver"], ["l", "const l: any = new Array(2)", "to the receiver"],
    ["l", "class L extends Array {}; const l: any = new L()", "to the receiver"], ["l", "const l: any = { __proto__: [] }", "to the receiver"],
    ["C", "class C extends Array {}", "to what it makes"], ["C", "class C extends own.Arr {}", "to what it makes"],
    ["o", "const o: any = { __proto__: Object }", "code"], ["o", "const o: any = { __proto__: f }", "code"], ["o", "const o: any = { __proto__: own.Obj }", "code"],
    ["o", "const o: any = {}; Object.setPrototypeOf(o, f)", "code"], ["o", "const o: any = {}; o.__proto__ = f", "code"], ["o", "const o: any = {}; o[own.proto] = f", "code"],
    ["o", "const o: any = {}; Object.assign(o, { [\"__proto__\"]: f })", "code"], ["C", "class C {}", "code"], ["g", "const g: any = (): number => 1", "code"], ["l", "const l: any = [1]; Object.setPrototypeOf(l, f)", "code"],
  ]
  /** The program says itself what the function is, or the object can have none. */
  const DECLARES: readonly Taken[] = [
    ["C", "class C { static assign = f; static set = f; static defineProperty = f }", "to an argument"], ["C", "class C {}", "to an argument"], ["C", "class C extends Object { static assign(): number { return 7 }; static set(): number { return 7 }; static defineProperty(): number { return 7 } }", "to an argument"],
    ["C", "class B { static assign = f; static set = f; static defineProperty = f }; class C extends B {}", "to an argument"],
    ["o", "const o: any = { assign: f, set: f, defineProperty: f }", "to an argument"], ["o", "const o: any = { __proto__: { }, ...own.fns, assign: f, set: f, defineProperty: f }", "to an argument"],
    ["o", "class C { assign = f; set = f; defineProperty = f }; const o: any = new C()", "to an argument"], ["o", "const o: any = new Map()", "to an argument"],
    ["o", "const o: any = { push: f, fill: f }", "to the receiver"], ["C", "class C { static from = f; static of = f }", "to what it makes"],
    ["l", "const l: any = [1]", "to an argument"], ["l", "const l: any = [1]", "code"], ["m", "const m: any = new Map()", "code"],
    ["o", "const q: any = { zz: 1 }; delete q.zz; const o: any = { __proto__: { }, assign: f, set: f, defineProperty: f }", "to an argument"],
  ]
  /** The program between `setup` and the end, for each target, function and way. */
  const written = ([holder, setup, functions]: Taken): readonly string[] => {
    if (functions === "code") return ["o.constructor(x)()", "new o.constructor(x)()", "o[\"constructor\"](x)()", "o[k](x)()", "const h: any = o.constructor; h(x)()", "const { constructor: h }: any = o; h(x)()", "((h: any) => h(x)())(o.constructor)", "o.constructor.call(null, x)()", "Reflect.apply(o.constructor, null, [x])()"]
      .map((way) => `${setup}; ${way.replace(/^\(/, "void (").replaceAll(/\bo\b(?=[.[;)])/g, holder).replace(/\(x\)|\bx\b/, (one) => one.replace("x", "\"Number.zz = 1\""))}`)
    const uses: readonly (readonly [name: string, on: string, args: string])[] = functions === "to an argument" ? ["own.t", "Number", "Object", "String"].flatMap((t): (readonly [string, string, string])[] => [["assign", holder, `${t}, { zz: f }`], ["defineProperty", holder, `${t}, "zz", { value: f }`], ["set", holder, `${t}, "zz", f`]])
      : functions === "to the receiver" ? [["push", "own.t", "5"], ["fill", "own.t", "5, 0, 1"]] : [["from", "function () { return own.t }", "[5]"], ["of", "function () { return own.t }", "5"]]
    return uses.flatMap(([name, on, args]) => [
      ...(functions === "to an argument" ? [`${holder}.${name}(${args})`, `${holder}["${name}"](${args})`, `const h: any = ${holder}.${name}; h(${args})`, `const { ${name}: h }: any = ${holder}; h(${args})`, `((h: any) => h(${args}))(${holder}.${name})`, `const t = [${holder}.${name}]; t[0](${args})`] : []),
      `${holder}.${name}.call(${on}, ${args})`, `${holder}["${name}"].call(${on}, ${args})`, `${holder}.${name}.apply(${on}, [${args}])`, `Reflect.apply(${holder}.${name}, ${on}, [${args}])`, `${holder}.${name}.bind(${on})(${args})`,
      `const h: any = ${holder}.${name}; h.call(${on}, ${args})`, `const { ${name}: h }: any = ${holder}; h.call(${on}, ${args})`, `((h: any) => h.call(${on}, ${args}))(${holder}.${name})`,
    ].map((way) => `${setup}; ${way.replace(/^\(/, "void (")}`))
  }
  /** Is one of the targets another one after the line ran in Node? For each line. */
  const changes = (lines: readonly string[]): readonly unknown[] => realms.answers(lines.map((line) => `"use strict"; const own = { Obj: Object, Arr: Array, t: [], fns: { assign: Object.assign, defineProperty: Object.defineProperty, set: Reflect.set }, proto: "__proto__" }, k = "constructor", f = () => 7
try { ${stripTypeScriptTypes(`{ ${line} }`)} } catch { }
Reflect.ownKeys(own.t).length !== 1 || [Number, Object, String].some((one) => "zz" in one)`))

  it("is found wherever Node changes the target", () => {
    // (A member that is deleted somewhere counts in the whole project.)
    const isDeleting = ([, setup]: Taken): boolean => setup.includes("delete")
    const groups = [INHERITS.filter((taken) => !isDeleting(taken)), ...INHERITS.filter(isDeleting).map((taken) => [taken])].map((group) => group.flatMap(written))
    const lines = groups.flat()
    const what = groups.flatMap((group) => found(group, false, false))
    const changed = changes(lines), changing = new Set(lines.filter((_, i) => changed[i]))
    expect(changed.filter(Boolean).length).toBeGreaterThan(300)
    expect(INHERITS.filter((taken) => !written(taken).some((line) => changing.has(line)))).toEqual([])
    expect(lines.filter((_, i) => changed[i] && what[i] === "")).toEqual([])
  })
  it("is none where the program says what it is", () => {
    const lines = DECLARES.flatMap(written).filter((line) => !line.includes("const {") && !line.includes("{ push: h }"))
    const what = found(lines, false, false)
    const changed = changes(lines)
    expect(lines.filter((_, i) => changed[i] !== false)).toEqual([])
    expect(lines.map((line, i) => [line, what[i]]).filter(([, one]) => one !== "")).toEqual([])
  })
  // (Node does not run the second one; what tsc makes of it has no such member.)
  it.each(["class C extends Object { static assign: any }", "class C extends own.Obj { declare static readonly assign = 1 }"])("is found for a static that can be no field: %s", (setup) => {
    expect(found([`${setup}; (C as any).assign(Number, { a: 1 })`], false, false)).toEqual(["a!"])
  })
  it("ends for a class that extends itself", () => {
    expect(found(["class C extends (C as any) {}; (C as any).assign(Number, { a: 1 })"], false, false)).toEqual(["a!"])
  })
  // The object that is written is the one that the program made.
  it.each([["l.push.apply(l, [1])", ""], ["l.push.call(l, 1)", ""], ["l.push.call(...own)", "an index! length"], ["l.push.call()", "an index! length"], ["l.push.bind(l)", ""], ["own.push.call(l, 1)", ""], ["own.push.call(own, 1)", "an index! length"]])("const l = [1]; l.push(2); %s: %s", (line, what) => {
    expect(found([`const l: any = [1]; l.push(2); ${line}`], false, false)).toEqual([what])
  })
})

/** T-P6-574: `own[k]` can be a function of the library that writes. Where its value ends, nobody runs it on anything. */
describe("a member under a key that nobody knows", () => {
  it("is nothing where its value ends", () => {
    expect(found(ENDS, false, false).map((what, i) => [ENDS[i], what])).toEqual(ENDS.map((line) => [line, expect.not.stringContaining("*!")]))
  })
  it("is found where somebody gets it", () => {
    expect(found(GOES_ON, false, false).map((what, i) => [GOES_ON[i], what])).toEqual(GOES_ON.map((line) => [line, expect.stringContaining("*!")]))
  })
  it("is found everywhere where a conversion runs code of the project", () => {
    const converted = ENDS.filter((line) => /Math|Number|String|Boolean|isNaN|parseInt|filter|const v = own\[k\]; void `/.test(line))
    expect(found(converted, true, false).map((what, i) => [converted[i], what])).toEqual(converted.map((line) => [line, expect.stringContaining("*!")]))
  })
  it("is found where a script gives it a name, which every other script sees", () => {
    const lines = ["let v = own[k]; void !v", "var v = own[k]; void !v"]
    // (Of the same names in two scripts the checker sees one, so each is a program of its own.)
    expect(lines.map((line) => found([line], false, false, ""))).toEqual(lines.map(() => ["*!"]))
    expect(found(["{ let v = own[k]; void !v }"], false, false, "")).toEqual([""])
  })
  /** Each line runs with each value of the library as `own` and each name that one of them has as `k`, and then every built-in object is as it was. */
  it.each(ENDS.filter((line) => !line.includes("(own[k] = 1)")))("changes nothing in Node: %s", (line) => {
    const changed = realms.answer(`(() => {
      const owners = [Object, Function, Array, Math, Reflect, JSON, Map, Object.prototype, Function.prototype, Array.prototype, Map.prototype, String.prototype, RegExp.prototype, Promise.prototype]
      const state = () => owners.flatMap((o) => Reflect.ownKeys(o).map((key) => { const d = Reflect.getOwnPropertyDescriptor(o, key); return [o, key, d.value, d.get, d.set] }).concat([[o, "proto", Reflect.getPrototypeOf(o)]])).flat()
      const f = () => 7, before = state()
      const names = new Set(owners.flatMap((o) => Object.getOwnPropertyNames(o)))
      for (const own of [...owners, {}, [1], () => 1, "a", /a/]) for (const k of names) { try { (() => { ${stripTypeScriptTypes(line)} })() } catch { } }
      const after = state()
      return before.length !== after.length || before.some((one, i) => !Object.is(one, after[i]))
    })()`)
    expect(changed).toBe(false)
  })
})
