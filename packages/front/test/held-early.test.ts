import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { heldEarlyAssumptions } from "../src/held-early.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-640: the model reads a module's constant as its value; in Node a function that is called before the line of the constant has run, or
 * after the loading has thrown above it, finds none. Each such function has an entry. Every program is compiled and run in Node: `limit` is
 * 2, so a call that answers anything else is one that the entry has to speak of. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
const KINDS = {
  commonjs: [{ module: "commonjs", moduleResolution: "bundler" }, "{}"],
  es: [{ module: "esnext", moduleResolution: "bundler" }, '{ "type": "module" }'],
} as const
type Kind = keyof typeof KINDS
const NODE = { module: "nodenext", moduleResolution: "nodenext" }
const at = (kind: Kind, files: Files): string => write(files, KINDS[kind][0], KINDS[kind][1])

function write(files: Files, options: object, manifest: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-held-early-"))
  scratch.push(dir)
  const compilerOptions = { target: "es2024", lib: ["ES2024"], strict: true, types: [], outDir: "out", allowImportingTsExtensions: true, rewriteRelativeImportExtensions: true, ...options }
  const config = { "tsconfig.json": programConfig({ compilerOptions, include: ["**/*.ts", "**/*.mts", "**/*.cts"] }), "package.json": manifest }
  for (const [name, text] of Object.entries({ ...config, ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

/** The entry of each declaration that has one, and every declaration that is extracted. */
async function judged(dir: string) {
  const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const entries = program.modules.flatMap(({ path, assumptions }) => assumptions.filter(({ id }) => id.startsWith("a:held-early.")).map(({ id, note }) => [`${path}#${id.slice("a:held-early.".length, -".1".length)}`, note] as const))
  return {
    entries: Object.fromEntries(entries),
    extracted: outcomes.filter(({ status }) => status === "extracted").map(({ decl }) => decl.slice("v:".length)),
    refused: outcomes.filter(({ status }) => status === "refused").map(({ decl }) => decl.slice("v:".length)),
    messages: program.diagnostics.map(({ code, message }) => `${code} ${message}`),
  }
}

/** What `run` prints, with `load` for one of the program's files, which gives nothing where the loading throws, and `answer` for a call. */
function node(dir: string, run: string): string {
  outputOf(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "-p", dir])
  const load = 'const load = async (name) => { try { const { default: whole, ...m } = await import("./" + name + ".js"); return { ...whole, ...m } } catch { return undefined } }'
  const answer = "const answer = (f) => { try { return String(f()) } catch (error) { return error.name } }"
  writeFileSync(join(dir, "out", "run.mjs"), `${load}\n${answer}\nconsole.log(await (${run})(load, answer))\n`)
  return outputOf(process.execPath, [join(dir, "out", "run.mjs")]).trim()
}

/** `keep` holds on to a function, `call` calls it at once. Neither names one of the program's. */
const HOLDER = `export const kept: (() => number)[] = []
export const seen: string[] = []
export const keep = (f: () => number): void => { kept.push(f) }
export const call = (f: () => number): void => { try { seen.push(String(f())) } catch (error) { seen.push((error as Error).name) } }
`
const IMPORT = 'import { keep, call } from "./holder.ts"\nexport const used = [keep, call].length\n'
const THROWS = 'const boom = (n: number): number => { if (n > 0) throw new Error("x"); return n }\n'
const LIMIT = "export const limit: number = 2\n"
const SEEN = 'async (load) => { await load("a"); return (await load("holder")).seen.join() }'
const KEPT = 'async (load, answer) => { await load("a"); return answer((await load("holder")).kept[0]) }'
const THROUGH_B = 'async (load, answer) => { await load("a"); return answer((await load("b")).h) }'

interface Row {
  readonly files: Files
  readonly run: string
  /** What Node answers, by the kind of the modules; a kind that is missing is not asked. */
  readonly node: { readonly [kind in Kind]?: string }
  /** Which declarations have the entry; `g` of `a.ts` when it is left out. */
  readonly held?: readonly string[]
}
const one = (a: string): Files => ({ "holder.ts": HOLDER, "a.ts": IMPORT + a })
const G = "export const g = (): number => limit\n"
/** A constant above `limit` runs what is handed to it. */
const used = (a: string, f: string): Files => ({ "a.ts": `const use = (f: () => number): number => f()\n${a}export const early: number = use(${f})\n${LIMIT}` })
const EARLY = 'async (load) => { const a = await load("a"); return a === undefined ? "does not load" : String(a.early) }'
const LOADS = { commonjs: "undefined", es: "does not load" } as const
/** An exported constant is a member of `exports` under CommonJS, which has no error for one that is not there. */
const BOTH = { commonjs: "undefined", es: "ReferenceError" } as const

const HELD: Readonly<Record<string, Row>> = {
  "a file of the cycle, after a constant threw": { files: { "a.ts": `import { one } from "./b.ts"\n${G}export const k = (): number => one\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n' }, run: THROUGH_B, node: { commonjs: "undefined" } },
  "a file of the cycle, after an imported module threw": { files: { "a.ts": `import { one } from "./b.ts"\nimport { bad } from "./c.ts"\nexport function g(): number { return limit }\nexport const k = (): number => one + bad\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n', "c.ts": `${THROWS}export const bad: number = boom(1)\n` }, run: THROUGH_B, node: { commonjs: "undefined" } },
  "a list, before a constant throws": { files: one(`${G}keep(g)\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`), run: KEPT, node: BOTH },
  "a list, before a statement throws": { files: one(`${G}keep(g)\n${THROWS}boom(1)\n${LIMIT}`), run: KEPT, node: BOTH },
  "a list, before a static field throws": { files: one(`${G}keep(g)\n${THROWS}export class K { static readonly bad: number = boom(1) }\n${LIMIT}`), run: KEPT, node: BOTH },
  "a file of the cycle that kept it, before the throw": { files: { "holder.ts": HOLDER, "a.ts": `import "./b.ts"\nexport function g(): number { return limit }\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`, "b.ts": 'import { g } from "./a.ts"\nimport { keep } from "./holder.ts"\nkeep(g)\n' }, run: KEPT, node: BOTH },
  "an `import()` that failed and was caught": { files: { ...one(`${G}keep(g)\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`), "m.ts": 'export const start = async (): Promise<void> => { try { await import("./a.ts") } catch { return } }\n' }, run: 'async (load, answer) => { await (await load("m")).start(); return answer((await load("holder")).kept[0]) }', node: BOTH },
  "a statement that calls it": { files: one(`${G}call(g)\n${LIMIT}`), run: SEEN, node: BOTH },
  "a closure that calls it, above its own line": { files: one(`keep(() => g())\n${G}${THROWS}export const bad: number = boom(1)\n${LIMIT}`), run: KEPT, node: BOTH },
  "a constant that calls it": { files: used(G, "g"), run: EARLY, node: LOADS },
  "a file of the cycle that calls it": { files: { "holder.ts": HOLDER, "a.ts": `import "./b.ts"\nexport function g(): number { return limit }\n${LIMIT}`, "b.ts": 'import { g } from "./a.ts"\nimport { call } from "./holder.ts"\ncall(g)\n' }, run: SEEN, node: BOTH },
  "a `function` declaration, whose value stands above it": { files: one(`call(g)\n${LIMIT}export function g(): number { return limit }\n`), run: SEEN, node: BOTH },
  "a method of an instance": { files: used("export class C { m(): number { return limit } }\n", "() => new C().m()"), run: EARLY, node: LOADS, held: ["a.ts#C.constructor", "a.ts#C.m"] },
  "an accessor": { files: used("export class C { get v(): number { return limit } }\n", "() => new C().v"), run: EARLY, node: LOADS, held: ["a.ts#C.constructor", "a.ts#C.v"] },
  "a member of an object": { files: used("export const o = { m: (): number => limit }\n", "o.m"), run: EARLY, node: LOADS, held: ["a.ts#o"] },
  "an element of a list": { files: one(`${G}export const fs = [g]\nfor (const f of fs) call(f)\n${LIMIT}`), run: SEEN, node: BOTH, held: ["a.ts#fs", "a.ts#g"] },
  "a closure that a function returns": { files: one(`export const g = (): (() => number) => () => limit\ncall(g())\n${LIMIT}`), run: SEEN, node: BOTH },
  "a default argument": { files: one(`export const g = (n: number = limit): number => n\ncall(() => g())\n${LIMIT}`), run: SEEN, node: BOTH },
  "a third file that exports it again": { files: { "holder.ts": HOLDER, "a.ts": `import "./b.ts"\nexport function g(): number { return limit }\n${LIMIT}`, "c.ts": 'export { g } from "./a.ts"\n', "b.ts": 'import { g } from "./c.ts"\nimport { call } from "./holder.ts"\ncall(() => g())\n' }, run: SEEN, node: BOTH },
  "a function that it calls": { files: one(`export const h = (): number => limit\nexport const g = (): number => h()\ncall(g)\n${LIMIT}`), run: SEEN, node: BOTH, held: ["a.ts#g", "a.ts#h"] },
  "a file of the cycle that calls it before another import of its file has run": { files: { "holder.ts": HOLDER, "a.ts": 'import "./b.ts"\nimport { limit } from "./d.ts"\nexport function g(): number { return limit }\n', "b.ts": 'import { g } from "./a.ts"\nimport { call } from "./holder.ts"\ncall(() => g())\n', "d.ts": LIMIT }, run: SEEN, node: { commonjs: "ReferenceError", es: "ReferenceError" } },
  "an import below the code": { files: { "holder.ts": HOLDER, "x.ts": LIMIT, "a.ts": `${IMPORT}${G}call(g)\nimport { limit } from "./x.ts"\n` }, run: SEEN, node: { commonjs: "ReferenceError" } },
  "an import below the code, and a `function` declaration below that": { files: { "holder.ts": HOLDER, "x.ts": LIMIT, "a.ts": `${IMPORT}call(g)\nimport { limit } from "./x.ts"\nexport function g(): number { return limit }\n` }, run: SEEN, node: { commonjs: "ReferenceError" } },
  "a member of `exports`": { files: one(`declare const exports: { readonly g: () => number }\n${G}call(() => exports.g())\n${LIMIT}`), run: SEEN, node: { commonjs: "undefined" } },
  "`this` of the module": { files: one(`${G}call(() => (this as unknown as { readonly g: () => number }).g())\n${LIMIT}`), run: SEEN, node: { commonjs: "undefined" } },
  "an object that names it": { files: one(`${G}const o = { g }\nfor (const f of [o.g]) call(f)\n${LIMIT}`), run: SEEN, node: BOTH },
  "a decorator": { files: one(`const tag = (f: () => number) => (_: unknown, __: unknown): void => call(f)\n${G}@tag(g) class K {}\n${LIMIT}`), run: SEEN, node: BOTH },
  "a static block": { files: one(`${G}class K { static { call(g) } }\n${LIMIT}`), run: SEEN, node: BOTH },
  "a class that is extended": { files: one(`const base = (f: () => number) => { call(f); return class {} }\n${G}class K extends base(g) {}\n${LIMIT}`), run: SEEN, node: BOTH },
  "an accessor that is read": { files: one(`${G}const o = { get v(): number { call(g); return 1 } }\nexport const w = o.v\n${LIMIT}`), run: SEEN, node: BOTH },
  "an object that becomes a text": { files: one(`${G}const o = { toString(): string { call(g); return "" } }\nexport const w = "x" + o\n${LIMIT}`), run: SEEN, node: BOTH },
  "the module as a whole": { files: { "holder.ts": HOLDER, "a.ts": `import "./b.ts"\nexport function g(): number { return limit }\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nimport { call } from "./holder.ts"\nconst use = (m: { readonly g: () => number }): void => call(() => m.g())\nuse(a)\n' }, run: SEEN, node: BOTH },
  "a value that is no constant but a class": { files: { "a.ts": "const use = (f: () => number): number => f()\nexport const g = (): number => new K(2).n\nexport const early: number = use(g)\nexport class K { readonly n: number\nconstructor(n: number) { this.n = n } }\n" }, run: EARLY, node: { commonjs: "does not load", es: "does not load" } },
}

const cases = Object.entries(HELD).flatMap(([name, row]) => (Object.keys(row.node) as Kind[]).map((kind) => [name, kind, row] as const))

describe("a function that can run before a value it reads is there has an entry", () => {
  it.each(cases)("%s (%s)", async (_, kind, { files, run, node: answers, held = ["a.ts#g"] }) => {
    const dir = at(kind, files)
    expect(node(dir, run)).toBe(answers[kind])
    // Where Node surely takes the files for ES modules, only what can happen without a throw is left on a cycle.
    for (const place of [dir, ...(kind === "es" ? [write(files, NODE, KINDS.es[1])] : [])]) {
      const { entries, extracted } = await judged(place)
      expect(Object.keys(entries).filter((name) => held.includes(name)).sort()).toEqual(held.filter((name) => extracted.includes(name)))
      expect(held.filter((name) => extracted.includes(name))).not.toEqual([])
    }
  })

  it("the entry names the first value that can be missing and the code that comes before it", async () => {
    const { entries } = await judged(at("es", one(`export const g = (): number => limit + more\ncall(g)\n${LIMIT}export const more: number = 3\n`)))
    expect(entries).toEqual({ "a.ts#g": "no code of `g` runs before each value that it reads at module level is there (EL-COMP-007 §9, ASSUMED): `limit` (a.ts:5:14) has none until its line has run, and the code at a.ts:4:1 can run before that and has a way to `g`. In Node such a run finds `undefined`, or throws a `ReferenceError`" })
  })
  it("the entry of a file of the cycle names the throw", async () => {
    const { entries } = await judged(at("commonjs", HELD["a file of the cycle, after a constant threw"]!.files))
    expect(entries["a.ts#g"]).toContain("`limit` (a.ts:6:14) has none until its line has run, and never has one when the loading throws before that; a file whose imports lead back to a.ts still has a way to `g` then.")
  })
})

describe("a cycle that loads code of a package, which can throw", () => {
  it.each([["a package", "pkg", true], ["a module of Node", "node:path", false]] as const)("%s", async (_, name, isHeld) => {
    const { entries, extracted } = await judged(at("commonjs", {
      "a.ts": `import { one } from "./b.ts"\nimport "${name}"\n${G}export const k = (): number => one\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n',
      "node.d.ts": 'declare module "node:path" { export const sep: string }\n',
      "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "types": "index.d.ts", "main": "index.js" }', "node_modules/pkg/index.d.ts": "export {}\n", "node_modules/pkg/index.js": 'throw new Error("x")\n',
    }))
    expect(extracted).toContain("a.ts#g")
    expect(Object.hasOwn(entries, "a.ts#g")).toBe(isHeld)
  })
})

describe("a constant whose own line hands on the function that reads the value", () => {
  const effect = (order: string): Files => ({ "a.ts": `import { Effect } from "effect"\n${order}` })
  const g = "export const g = Effect.sync(() => limit)\n"
  const linked = (files: Files): string => {
    const dir = at("es", files)
    mkdirSync(join(dir, "node_modules"))
    symlinkSync(resolve("node_modules/effect"), join(dir, "node_modules/effect"))
    return dir
  }
  it.each([["above the value", g + LIMIT, true], ["below it", LIMIT + g, false]] as const)("%s", async (_, order, isHeld) => {
    const { entries, extracted } = await judged(linked(effect(order)))
    expect(extracted).toContain("a.ts#g")
    expect(Object.hasOwn(entries, "a.ts#g")).toBe(isHeld)
  })
})

describe("which declarations have it", () => {
  it("each instance of a generic function", async () => {
    const { entries } = await judged(at("es", one(`export function g<T>(xs: readonly T[]): number { return xs.length + limit }\nexport const n = (): number => g([1])\nexport const s = (): number => g(["a"])\ncall(n)\ncall(s)\n${LIMIT}`)))
    expect(Object.keys(entries).sort()).toEqual(["a.ts#g__num", "a.ts#g__str", "a.ts#n", "a.ts#s"])
  })
  it("not a constant that only names such a function, or that hands one on beside a function of its own: it rests on the entry of the function", async () => {
    const { entries, extracted } = await judged(at("es", { "a.ts": `const use = (f: () => number): number => f()\n${G}export const first = g\nuse(first)\nexport const beside = { m: (): number => 1, k: use(g) }\n${LIMIT}` }))
    expect(extracted).toEqual(expect.arrayContaining(["a.ts#g", "a.ts#first", "a.ts#beside"]))
    expect(Object.keys(entries)).toEqual(["a.ts#g"])
  })
  it("where the checker cannot say what a name means, every function that is above a value", async () => {
    const dir = at("es", one(`${G}export const h = (): number => 1\n${LIMIT}call(h)\n`))
    const tsconfig = join(dir, "tsconfig.json")
    const { program, outcomes } = await extractTypeValid(tsconfig, { repoRoot: dir })
    expect(outcomes.filter(({ status }) => status === "extracted")).not.toEqual([])
    const names = (fails: boolean): readonly string[] => withProject({ repoRoot: dir, tsconfig }, (project) => {
      const adapter = new Proxy(project.adapter, { get: (target, key, receiver) => (fails && key === "symbolsAt" ? () => { throw new CheckerPanicError("symbolsAt") } : (Reflect.get(target, key, receiver) as unknown)) })
      return [...heldEarlyAssumptions(program, { ...project, adapter }, dir).values()].flat().map(({ id }) => id)
    })
    expect(names(false)).toEqual([])
    expect(names(true)).toEqual(expect.arrayContaining(["a:held-early.g.1", "a:held-early.h.1"]))
  })
})

describe("no entry", () => {
  const NONE: Readonly<Record<string, Row>> = {
    "a throw, and nobody has the function": { files: one(`${G}${THROWS}export const bad: number = boom(1)\n${LIMIT}`), run: 'async (load) => String(await load("a"))', node: { commonjs: "undefined", es: "undefined" } },
    "the value stands above the function": { files: one(`${LIMIT}${G}call(g)\n`), run: SEEN, node: { commonjs: "2", es: "2" } },
    "an import below the code, which ES modules load first": { files: { "holder.ts": HOLDER, "x.ts": LIMIT, "a.ts": `${IMPORT}${G}call(g)\nimport { limit } from "./x.ts"\n` }, run: SEEN, node: { es: "2" } },
    "the function is handed out below the value": { files: one(`${G}${LIMIT}call(g)\n`), run: SEEN, node: { commonjs: "2", es: "2" } },
    "the throw stands below the value": { files: one(`${LIMIT}${G}keep(g)\n${THROWS}export const bad: number = boom(1)\n`), run: KEPT, node: { commonjs: "2", es: "2" } },
    "a cycle where nothing can throw": { files: { "a.ts": `import { one } from "./b.ts"\nimport { bad } from "./c.ts"\nexport function g(): number { return limit }\nexport const k = (): number => one + bad\nexport const text: string = "x"\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n', "c.ts": "export const bad: number = 1\n" }, run: THROUGH_B, node: { commonjs: "2", es: "2" } },
    "a throw in a file that imports itself alone": { files: { "a.ts": `import * as self from "./a.ts"\n${G}export const k = (): number => self.g()\n${THROWS}export const bad: number = boom(1)\n${LIMIT}` }, run: 'async (load) => String(await load("a"))', node: { commonjs: "undefined", es: "undefined" } },
    "a class that only extends another": { files: one(`export class B { m(): number { return limit } }\nexport class D extends B {}\n${LIMIT}`), run: 'async (load) => String(new (await load("a")).D().m())', node: { commonjs: "2", es: "2" } },
  }
  it.each(Object.entries(NONE).flatMap(([name, row]) => (Object.keys(row.node) as Kind[]).map((kind) => [name, kind, row] as const)))("%s (%s)", async (_, kind, { files, run, node: answers }) => {
    const dir = at(kind, files)
    expect(node(dir, run)).toBe(answers[kind])
    const { entries, extracted } = await judged(dir)
    expect(Object.keys(entries)).toEqual([])
    expect(extracted).not.toEqual([])
  })
})

describe("whether a file of the cycle is an ES module takes the entry away only where it is sure", () => {
  const files = HELD["a file of the cycle, after a constant threw"]!.files
  it("ES modules of a cycle all fail with the throw, so nobody gets to what they export", () => {
    expect(node(write(files, { ...NODE, rewriteRelativeImportExtensions: true }, '{ "type": "module" }'), 'async (load) => `${await load("a")} ${await load("b")}`')).toBe("undefined undefined")
  })
  const nested = Object.fromEntries(Object.entries(files).map(([name, text]) => [`in/${name}`, text]))
  const withEnding = (ending: string): Files => Object.fromEntries(Object.entries(files).map(([name, text]) => [name.replace(/\.ts$/, ending), text.replaceAll(/"\.\/(\w)\.ts"/g, `"./$1${ending}"`)]))
  const mts = withEnding(".mts")
  it.each([
    ["the nearest package.json says so", files, NODE, '{ "type": "module" }', false],
    ["it says CommonJS", files, NODE, '{ "type": "commonjs" }', true],
    ["it says nothing", files, NODE, "{}", true],
    ["it says what Node does not know", files, NODE, '{ "type": "modul" }', true],
    ["it cannot be read", files, NODE, "{", true],
    ["one that stands nearer says CommonJS", { ...files, ...nested, "in/package.json": "{}" }, NODE, '{ "type": "module" }', true],
    ["the one above says so", { ...files, ...nested }, NODE, '{ "type": "module" }', false],
    ["the ending says so", mts, NODE, "{}", false],
    ["the ending says CommonJS, whatever the package.json says", withEnding(".cts"), NODE, '{ "type": "module" }', true],
    ["TypeScript does not read the package.json", files, KINDS.es[0], '{ "type": "module" }', true],
    ["TypeScript writes CommonJS, whatever the ending says", mts, KINDS.commonjs[0], "{}", true],
    ["one file of the two is none", { ...mts, "a.mts": mts["a.mts"]!.replace("b.mts", "b.ts"), "b.ts": mts["b.mts"]! }, NODE, "{}", true],
    ["TypeScript writes CommonJS, whatever the package.json says", files, KINDS.commonjs[0], '{ "type": "module" }', true],
  ] as const)("%s", async (_, program, options, manifest, isHeld) => {
    const { entries, extracted } = await judged(write(program, options, manifest))
    const g = ["in/a.ts#g", "a.mts#g", "a.cts#g", "a.ts#g"].find((name) => extracted.includes(name))
    expect(g).toBeDefined()
    expect(Object.hasOwn(entries, g!)).toBe(isHeld)
  })
})

describe("a module whose loading always throws is refused", () => {
  const g = "export const g = (): number => 2\n"
  it.each([["bare", "throw new Error('x')\n"], ["in a block", "{ throw new Error('x') }\n"]])("%s", async (_, thrown) => {
    const dir = at("es", { "a.ts": g + thrown, "b.ts": 'import { g } from "./a.ts"\nexport const h = (): number => 1\nexport const k = (): number => g()\n', "c.ts": "export const c = (): number => 3\n" })
    expect(node(dir, 'async (load) => `${await load("a")} ${await load("b")} ${(await load("c")).c()}`')).toBe("undefined undefined 3")
    const { extracted, refused, messages } = await judged(dir)
    expect(extracted).toEqual(["c.ts#c"])
    expect(refused).toEqual(expect.arrayContaining(["a.ts#g", "b.ts#h", "b.ts#k"]))
    for (const each of ["a.ts, so g", "b.ts, so h", "b.ts, so k"]) expect(messages.filter((message) => message.startsWith("TSL-E242") && message.includes("(a.ts:2:") && message.includes(`always ends the loading of ${each} is never there`))).toHaveLength(1)
  })
  const LOADED: readonly (readonly [name: string, files: Files, kind?: Kind])[] = [
    ["one that a condition stands before", { "a.ts": `${g}if (g() > 5) throw new Error("x")\n` }],
    ["one in a function", { "a.ts": `${g}export const f = (): never => { throw new Error("x") }\n` }],
    ["one in a module that is loaded beside it, and whose end nobody waits for", { "a.ts": `${g}import("./t.ts").catch(() => 0)\n`, "t.ts": 'export const t: number = 1\nthrow new Error("x")\n' }],
    ["one in a module that a function loads with `require`", { "a.ts": `declare const require: (name: string) => unknown\n${g}export const later = (): unknown => require("./t.ts")\n`, "t.ts": 'export const t: number = 1\nthrow new Error("x")\n' }, "commonjs"],
    ["one in a module that a function loads", { "a.ts": `${g}export const later = async (): Promise<unknown> => import("./t.ts")\n`, "t.ts": 'export const t: number = 1\nthrow new Error("x")\n' }],
    ["one in a module that only types are taken from", { "a.ts": `${g}export type T = number\n`, "t.ts": 'export type T = number\nthrow new Error("x")\n', "b.ts": 'import type { T } from "./t.ts"\nexport const h = (n: T): T => n\n' }],
  ]
  it.each(LOADED.map(([name, files, kind]) => [name, files, kind ?? "es"] as const))("not %s", async (_, files, kind) => {
    const dir = at(kind, files)
    expect(node(dir, 'async (load) => String((await load("a")).g())')).toBe("2")
    const { extracted } = await judged(dir)
    expect(extracted).toEqual(expect.arrayContaining(["a.ts#g", ...("b.ts" in files ? ["b.ts#h"] : [])]))
  })
})
