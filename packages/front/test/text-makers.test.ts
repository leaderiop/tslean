import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { MAKERS, TextMakers } from "../src/lower/text-makers.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind, bindingKind, type Node } from "../src/tsapi.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { programConfig } from "./support/program-config.ts"

/* Whether a program can make the text "constructor" (T-P6-585). Node runs every program here and says which texts it made: where one has the
 * word, a place has to be found. */

const WORD = "constructor"

/** Each row pushes a text to `all`. `found`: the source text at the first place that can make the word; `undefined`: there is none. */
type Row = readonly [code: string, made: boolean, found: string | undefined]
const ROWS: Readonly<Record<string, Row>> = {
  // Texts and names in the source.
  "a text": [`all.push("constructor")`, true, `"constructor"`],
  "a part of a text": [`all.push("a constructor of it".slice(2, 13))`, true, `"a constructor of it"`],
  "a text in capitals": [`all.push("CONSTRUCTOR".toLowerCase())`, true, `"CONSTRUCTOR"`],
  "a text with a long s": [`all.push("con\\u017ftructor".toUpperCase().toLowerCase())`, true, `"con\\u017ftructor"`],
  "a part of a template": ["const x = 1; all.push(`${x}constructor`.slice(1))", true, "}constructor`"],
  "a name of a member": [`all.push(Object.keys({ constructor: 1 })[0]!)`, true, "constructor"],
  "a name of a function": [`const constructor = () => {}; all.push(constructor.name)`, true, "constructor"],
  "an expression": [`all.push(/constructor/.source)`, true, "/constructor/"],
  "a member that is read": [`all.push(typeof ({} as object).constructor)`, false, undefined],
  "a constructor of a class": [`class C { constructor() { all.push("a") } }; new C()`, false, undefined],
  "a type": [`type T = "constructor"; interface I { constructor: T }; const x = 1 as unknown as I; void x`, false, undefined],
  // Two texts put together.
  "a sum": [`const [a, b] = ["con", "structor"] as const; all.push(a + b)`, true, "a + b"],
  "a sum of texts in sight": [`all.push("con" + "structor")`, true, `"con" + "structor"`],
  "a sum of texts by name": [`const a = "con"; const b = "structor"; all.push(a + b)`, true, "a + b"],
  "a sum of three": [`const [a, b] = ["con", "tructor"] as const; all.push(a + "s" + b)`, true, `a + "s" + b`],
  "a sum on the right": [`const [a, b] = ["con", "tructor"] as const; all.push(a + ("s" + b))`, true, `a + ("s" + b)`],
  "a sum step by step": [`let a = ""; for (const x of ["con", "structor"]) a += x; all.push(a)`, true, "a += x"],
  "a sum with a part of the word": [`const [a, b] = ["con", "structor"] as const; all.push(a + ", " + b)`, false, undefined],
  "a sum with its end": [`const [a] = ["constructo"] as const; all.push(a + "r")`, true, `a + "r"`],
  "a sum with a number": [`const n = Number("1"); all.push(String(n + 1))`, false, undefined],
  "a template": ["const [a, b] = ['con', 'structor'] as const; all.push(`${a}${b}`)", true, "`${a}${b}`"],
  "a template with a text between": ["const [a, b] = ['con', 'structor'] as const; all.push(`${a} ${b}`)", false, undefined],
  "a template with nothing between, perhaps": ["const [a, b] = ['con', 'structor'] as const; const s = a.length > 9 ? ' ' : ''; all.push(`${a}${s}${b}`)", true, "`${a}${s}${b}`"],
  "a template with something between, always": ["const [a, b] = ['con', 'structor'] as const; const s = a.length > 9 ? ' ' : ', '; all.push(`${a}${s}${b}`)", false, undefined],
  "a template with what an arrow function gives": ["const [a, b] = ['con', 'structor'] as const; const f = (x: string): string => { if (x === 'a') return ' '; return `, ${x} ` }; all.push(`${a}${f(a)}${b}`)", false, undefined],
  "a template with what an arrow function gives through": ["const [a, b] = ['con', 'structor'] as const; const f = (x: string): string => { if (x === 'a') return ' '; return x }; all.push(`${f(a)}${b}`)", true, "`${f(a)}${b}`"],
  "a template with what a function in a function returns": ["const [a, b] = ['con', 'structor'] as const; const f = (x: string): string => { const g = () => { return ' ' }; void g; return x }; all.push(`${f(a)}${b}`)", true, "`${f(a)}${b}`"],
  "a constant that is given itself": ["const [a] = ['con'] as const; const f = (n: number): string => (n > 0 ? f(n - 1) : a); all.push(`${f(2)}${'structor'}`)", true, "`${f(2)}${'structor'}`"],
  // The library.
  "a join with nothing": [`all.push(["con", "structor"].join(""))`, true, "join"],
  "a join with a letter": [`all.push(["con", "tructor"].join("s"))`, true, "join"],
  "a join with a constant": [`const by = ""; all.push(["con", "structor"].join(by))`, true, "join"],
  "a join of a spread": [`all.push(["con", "structor"].join(...[""]))`, true, "join"],
  "a join with a comma": [`all.push(["con", "structor"].join(", "), ["con", "structor"].join())`, false, undefined],
  "a join by an access with a key": [`all.push(["con", "structor"]["join"](""))`, true, `"join"`],
  "a join under another name": [`const { join } = Array.prototype; all.push(join.call(["con", "structor"], ""))`, true, "join"],
  "a join under a name of its own": [`const { join: j } = Array.prototype; all.push(j.call(["con", "structor"], ""))`, true, "join"],
  "a join by an assignment": [`let j: any; ({ join: j } = Array.prototype); all.push(j.call(["con", "structor"], ""))`, true, "join"],
  "a join as a value": [`all.push(Reflect.apply(Array.prototype.join, ["con", "structor"], [""]))`, true, "join"],
  "a variable with that name": [`const join = (a: string): string => a; const raw = join("a"); all.push(raw)`, false, undefined],
  "a member with that name": [`const o = { raw: "a", join: 1 }; void o`, false, undefined],
  "a repeated text": [`all.push("ructorconst".repeat(2).slice(6, 17))`, true, "repeat"],
  "a repeated text without half of the word": [`all.push("  ".repeat(3), "abc".repeat(2))`, false, undefined],
  "a text of JSON with a gap": [`all.push(JSON.stringify([["uctor", true, null]], null, "ructorconst"))`, false, undefined],
  "a text of JSON": [`all.push(JSON.stringify({ con: "structor" }))`, false, undefined],
  "a text out of JSON": [String.raw`all.push(JSON.parse('"\\u0063onstructor"'))`, true, String.raw`'"\\u0063onstructor"'`],
  "a text out of JSON that is put together": [String.raw`all.push(JSON.parse('"' + "\\u00" + "63onstructor" + '"'))`, true, String.raw`"\\u00"`],
  "an expression with an escape": [String.raw`all.push(String(/[\u{10000}-\u{10FFFF}]/u.test("a")), String(/\u00e9/.test("a")))`, false, undefined],
  "a number with another base": [`all.push(46378484775525195n.toString(36))`, true, "toString"],
  "a number with another base, by call": [`all.push(BigInt.prototype.toString.call(46378484775525195n, 36))`, true, "toString"],
  "a number with another base, by apply": [`all.push(BigInt.prototype.toString.apply(46378484775525195n, [36]))`, true, "toString"],
  "the kind of an object": [`all.push(Object.prototype.toString.call([]), (1).toString())`, false, undefined],
  "the names of a prototype": [`class C {}; all.push(Object.getOwnPropertyNames(C.prototype)[0]!)`, true, "getOwnPropertyNames"],
  "a library of Node": [`all.push((await import("node:util")).format("%s%s", "con", "structor"))`, true, `"node:util"`],
  "a global by its name": [`all.push(atob("Y29uc3RydWN0b3I="))`, true, "atob"],
  "a global that writes bytes as letters": [String.raw`all.push(btoa("\x72\x89\xec\xb6\xbb\x9c\xb6\x8a\xec"))`, true, "btoa"],
  "a global that reads bytes": [`all.push(new TextDecoder().decode(new Uint8Array([99,111,110,115,116,114,117,99,116,111,114])))`, true, "TextDecoder"],
  "a global of Node that reads bytes": [`all.push((globalThis as any).Buffer.from([99,111,110,115,116,114,117,99,116,111,114]).toString())`, true, "Buffer"],
}

type Found = ReadonlyMap<string, readonly string[]>
const root = mkdtempSync(join(tmpdir(), "tsl-text-makers-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** Runs the finder and Node over each program: its places, and the texts that it made. */
async function both(programs: Readonly<Record<string, string>>, folder: string): Promise<{ readonly found: Found; readonly made: ReadonlyMap<string, readonly string[]> }> {
  const at = mkdtempSync(join(root, folder))
  const names = Object.keys(programs)
  names.forEach((name, i) => writeFileSync(join(at, `p${i}.ts`), `export const all: string[] = []\n${programs[name]}\n`))
  writeFileSync(join(at, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["*.ts"] }))
  const found = await withProject({ repoRoot: at, tsconfig: join(at, "tsconfig.json") }, ({ adapter, sourceFiles }) => new Map(names.map((name, i) => {
    const file = sourceFiles.find(({ fileName }) => fileName.endsWith(`/p${i}.ts`))!
    const constantAt = (name: Node): readonly Node[] | undefined => {
      const symbol = name.kind === SyntaxKind.Identifier ? adapter.symbolAt(name) : undefined
      const [declaration] = symbol === undefined ? [] : adapter.declarationsOf(symbol)
      const { initializer } = (declaration ?? {}) as { readonly initializer?: Node }
      return declaration?.kind === SyntaxKind.VariableDeclaration && bindingKind(declaration.parent!) === "const" && initializer !== undefined ? [initializer] : undefined
    }
    return [name, new TextMakers([file], { constantAt, isOfHost: () => false }).find().map((node) => file.text.slice(node.pos, node.end).trim())]
  })))
  const script = `const out = []; for (let i = 0; i < ${names.length}; i++) out.push((await import(${JSON.stringify(pathToFileURL(at).href)} + "/p" + i + ".ts")).all.map(String)); console.log(JSON.stringify(out))`
  const { stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", script], { maxBuffer: 1 << 28 })
  if (stdout === "") throw new Error(stderr)
  const texts = JSON.parse(stdout) as readonly (readonly string[])[]
  return { found, made: new Map(names.map((name, i) => [name, texts[i]!])) }
}

describe("the places that can make the word", () => {
  let result: Awaited<ReturnType<typeof both>>
  beforeAll(async () => { result = await both(Object.fromEntries(Object.entries(ROWS).map(([name, [code]]) => [name, code])), "rows-") }, 60_000)
  it.each(Object.entries(ROWS))("%s", (name, [, made, found]) => {
    expect(result.made.get(name)!.some((text) => text.includes(WORD))).toBe(made)
    const places = result.found.get(name)!
    if (found === undefined) expect(places).toEqual([])
    else expect(places).toContain(found)
  })
})

/** A number below `n`, the same in each run. */
function generator(seed: number): (n: number) => number {
  let state = seed
  return (n) => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0
    return (state >>> 8) % n
  }
}

/** Texts out of two parts of the word and what stands beside them, cut and put together in the ways of the language and the library. */
function programOf(next: (n: number) => number): string {
  const cut = 1 + next(WORD.length - 1)
  const cut2 = cut + next(WORD.length - cut)
  const pool = [WORD.slice(0, cut), WORD.slice(cut, cut2), WORD.slice(cut2), ", ", "", "x", "-s", "r ", WORD.slice(cut) + WORD.slice(0, cut), WORD.slice(0, cut).toUpperCase(), `${WORD.slice(cut2)}-${WORD.slice(0, cut)}`]
  const names: string[] = []
  const text = (): string => (names.length > 0 && next(3) > 0 ? names[next(names.length)]! : JSON.stringify(pool[next(pool.length)]))
  const hole = (): string => (next(2) === 0 ? `\${${text()}}` : pool[next(pool.length)]!)
  const forms: readonly (() => string)[] = [
    text, text,
    () => `${text()} + ${text()}`,
    () => `${text()} + ${text()} + ${text()}`,
    () => `\`${hole()}${hole()}${hole()}\``,
    () => `[${text()}, ${text()}].join(${text()})`,
    () => `[${text()}, ${text()}].join(${JSON.stringify([", ", "-", " ", "s", ""][next(5)])})`,
    () => `${text()}.slice(${next(6)}, ${next(14)})`,
    () => `(${text()}.split(${JSON.stringify(["-", ", ", "x", "s"][next(4)])})[${next(2)}] ?? "")`,
    () => `${text()}.repeat(${next(3)})`,
    () => `(all.length % 2 === ${next(2)} ? ${text()} : ${text()})`,
    () => `f(${text()})`,
    () => `g(${text()})`,
    () => `${text()}.toLowerCase()`,
    () => `JSON.stringify([${text()}, ${text()}])`,
    () => `Object.keys({ [${text()}]: 1 })[0]!`,
    () => `${text()}.trim()`,
  ]
  const lines = [
    `const f = (x: string): string => { if (x.length > ${next(6)}) return ${JSON.stringify(pool[next(pool.length)])}; return ${["x", '`, ${x}`', '`${x} `', '" and "'][next(4)]} }`,
    `const g = (x: string): string => ${["x", "x.slice(1)", '`(${x})`', '""'][next(4)]}`,
  ]
  for (let i = 0; i < 7; i++) {
    const value = forms[next(forms.length)]!()
    const name = `t${i}`
    lines.push(next(4) === 0 ? `let ${name}: string = ${value}; ${name} += ${text()}` : `const ${name}: string = ${value}`, `all.push(${name})`)
    names.push(name)
  }
  return lines.join("\n")
}

describe("programs that a generator writes", () => {
  it("make no word where no place is found", async () => {
    const next = generator(Number(process.env.TSL_TEXT_SEED ?? 585))
    const programs = Object.fromEntries(Array.from({ length: Number(process.env.TSL_TEXT_PROGRAMS ?? 400) }, (_, i) => [String(i), programOf(next)]))
    const { found, made } = await both(programs, "generated-")
    const count = { made: 0, silent: 0 }
    for (const [name, code] of Object.entries(programs)) {
      const isMade = made.get(name)!.some((text) => text.includes(WORD))
      const isFound = found.get(name)!.length > 0
      if (isMade && !isFound) expect.fail(`${code}\nmakes ${JSON.stringify(made.get(name))}`)
      if (isMade) count.made += 1
      if (!isFound) count.silent += 1
    }
    // The test says something only where both kinds are there.
    expect(count.made).toBeGreaterThan(20)
    expect(count.silent).toBeGreaterThan(20)
  }, 120_000)
})

/** Every function of the library, called with parts of the word. */
const LIBRARY = `
const word = ${JSON.stringify(WORD)}
const texts = ["con", "structor", "constr", "uctor", "", "s", ", ", "ructorconst", '"\\\\u0063onstructor"', "%63onstructor", "\\uff43onstructor", "Y29uc3RydWN0b3I=", "NFKC"]
const lists = [["con", "structor"], ["con", "tructor"], [["con", "structor"], 1], { raw: ["con", "structor"] }, { raw: ["con", "tructor"] }]
const codes = [...word].map((c) => c.charCodeAt(0))
class C { m() {} }
const values = [...texts, ...lists, 0, 1, 2, 3, 36, 11, codes, null, undefined, {}, C, C.prototype, /s/, /(con)(structor)?/g, () => "structor", new Map([["con", "structor"]]), new Set(["con", "structor"]), Symbol.iterator, new Date(0), 1n]
const second = [...texts, ...lists, 2, 36]
const has = (x, depth = 0) => typeof x === "string" ? x.includes(word) : typeof x === "object" && x !== null && depth < 3 && (Array.isArray(x) ? x.some((y) => has(y, depth + 1)) : Object.entries(x).some(([k, v]) => k.includes(word) || has(v, depth + 1)))
const found = new Set()
const isTried = new Set()
const tryIt = (name, f, self, args) => { isTried.add(name); try { let r = Reflect.apply(f, self, args); if (typeof r?.next === "function") r = [...r]; if (has(r)) found.add(name) } catch {} }
const skip = new Set(["eval", "Function", "constructor", "fetch", "gc", "print", "queueMicrotask", "structuredClone"])
const owners = Object.getOwnPropertyNames(globalThis).filter((n) => /^[A-Z]/.test(n) && !skip.has(n) && !["Atomics", "WebAssembly", "Iterator", "Promise"].includes(n)).flatMap((n) => { try { return [globalThis[n], globalThis[n]?.prototype] } catch { return [] } }).filter((o) => o != null)
const own = (o) => Object.getOwnPropertyNames(o).filter((n) => !skip.has(n))
const isEs = (n) => ["String", "Array", "Object", "Number", "BigInt", "Boolean", "Symbol", "RegExp", "Date", "Map", "Set", "JSON", "Reflect", "Math", "Error", "Intl"].some((o) => globalThis[o] === n || globalThis[o].prototype === n)
// What a method runs on, new for each call; a static one gets its class.
const selves = [...["con", "ructorconst", "\\uff43onstructor"].map((t) => () => t), ...lists.map((l) => () => Array.isArray(l) ? [...l] : { ...l }), () => 36, () => 1n, () => class { m() {} }, () => ({}), () => /(con)(structor)?/g, () => new Map([["con", "structor"]]), () => new Set(["con", "structor"])]
for (const owner of owners.filter(isEs)) for (const name of own(owner)) {
  const f = Object.getOwnPropertyDescriptor(owner, name).value
  if (typeof f !== "function" || /^(set|define|freeze|seal|prevent|assign|delete)/.test(name)) continue
  for (const self of typeof owner === "function" || owner === JSON || owner === Reflect || owner === Math || owner === Intl ? [() => owner] : selves) {
    tryIt(name, f, self(), [])
    for (const a of values) { tryIt(name, f, self(), [a]); for (const b of second) tryIt(name, f, self(), [a, b]) }
  }
  tryIt(name, f, owner, codes); tryIt(name, f, owner, [["x"], null, "constructor".slice(0, 0)])
}
for (const name of ["atob", "btoa", "decodeURI", "decodeURIComponent", "encodeURI", "encodeURIComponent", "escape", "unescape", "parseInt", "parseFloat", "String", "Number"]) for (const a of values) tryIt(name, globalThis[name], undefined, [a])
console.log(JSON.stringify({ found: [...found].sort(), tried: isTried.size }))
process.exit(0)
`

describe("the functions of the library", () => {
  it("that give the word where they are given none are all in the list", () => {
    const { stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", LIBRARY])
    if (stdout === "") throw new Error(stderr)
    const { found, tried } = JSON.parse(stdout) as { readonly found: readonly string[]; readonly tried: number }
    expect(tried).toBeGreaterThan(200)
    // What `JSON.parse` can read as a letter stands in a text of the source, which is found itself.
    expect(found.filter((name) => !MAKERS.has(name))).toEqual(["parse"])
    // These have rows of their own.
    expect([...MAKERS].filter((name) => !found.includes(name)).sort()).toEqual(["Buffer", "TextDecoder", "btoa", "toString"])
  }, 120_000)
})
