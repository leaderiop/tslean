import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { createContext, runInContext } from "node:vm"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { fileOf, Source } from "../src/lower/built-in-source.ts"
import { TO_AN_ARGUMENT, TO_THE_RECEIVER, TO_WHAT_IT_MAKES, unshownWrites } from "../src/lower/built-in-unshown.ts"
import { ALTERED, COMPILED, MORE_TARGETS, READERS, SEEN, SHOWN_TARGETS, UNSHOWN } from "./support/shown-target-programs.ts"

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
  const seen = runInContext(code, createContext({})) as Readonly<Record<number, boolean>>
  return NAMES.filter((_, i) => seen[i])
}

async function saidOf(text: string, files: Readonly<Record<string, string>> = {}): Promise<Readonly<Record<string, string>>> {
  const root = mkdtempSync(join(tmpdir(), "tslean-shown-target-"))
  folders.push(root)
  const compilerOptions = { target: "ES2024", lib: ["ESNext"], types: [], strict: true, noUncheckedIndexedAccess: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }
  for (const [name, one] of Object.entries({ "a.ts": READERS, "b.ts": `${text}\n`, ...files, "tsconfig.json": JSON.stringify({ compilerOptions, include: ["*.ts"] }) })) writeFileSync(join(root, name), one)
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
  const found = (runInContext(WRITERS, createContext({})) as string[]).map((one) => one.split(" ") as [owner: string, member: string, place: string])
  // The three of RegExp write `lastIndex`, which no prototype has. A frozen object keeps its members.
  const at = (...places: readonly string[]) => new Set(found.filter(([owner, member, place]) => places.includes(place) && owner !== "RegExp" && !["freeze", "seal"].includes(member)).map(([, member]) => member))
  expect(at("this")).toEqual(TO_THE_RECEIVER)
  expect(at("later")).toEqual(new Set())
  // (`fromAsync` is not run.)
  expect(new Set([...at("made"), "fromAsync"])).toEqual(TO_WHAT_IT_MAKES)
  expect([...at("first", "receiver")].filter((member) => !TO_AN_ARGUMENT.has(member))).toEqual([])
  expect(at("first").size).toBeGreaterThan(5)
})

describe("the writes whose target is not shown, line by line", () => {
  /** What is found in each line, a file of its own. */
  const found = (lines: readonly string[], isAltered: boolean, isSeen: boolean): readonly string[] => {
    const root = mkdtempSync(join(tmpdir(), "tslean-unshown-"))
    folders.push(root)
    lines.forEach((line, i) => writeFileSync(join(root, `r${i}.ts`), `declare const own: any\ndeclare const k: string\nconst f = (): number => 7\nvoid [k, f, own]\n;${line}\nexport {}\n`))
    writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ESNext", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["*.ts"] }))
    return withProject({ tsconfig: "tsconfig.json", repoRoot: root }, ({ adapter, program, sourceFiles }) => {
      const writes = unshownWrites(new Source({ adapter, program, sourceFiles, repoRoot: root }), isAltered, () => isSeen)
      const by = Map.groupBy(writes, ({ at }) => Number(/r(\d+)\.ts$/.exec(fileOf(at).fileName)![1]))
      return lines.map((_, i) => [...new Set((by.get(i) ?? []).map(({ member = "*", takesCode }) => `${member}${takesCode ? "!" : ""}`))].sort().join(" "))
    })
  }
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
