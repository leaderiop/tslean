import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { GIVE_BACK, MAKERS, TextMakers } from "../src/lower/text-makers.ts"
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
  "a template with something between, perhaps": ["const [a, b] = ['con', 'structor'] as const; const s = a.length < 9 ? '' : ' '; all.push(`${a}${s}${b}`)", true, "`${a}${s}${b}`"],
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
  "a repeated text that is put together": [`all.push(("uctor, con" + "str").repeat(2).slice(7, 18))`, true, "repeat"],
  "a repeated text with the first letters": [`all.push("uctor, constr".repeat(2).slice(7, 18))`, true, "repeat"],
  "a repeated text that is not in sight": [`const [a] = ["ructorconst"] as const; all.push(a.repeat(2).slice(6, 17))`, true, "repeat"],
  "a repeated text in a repeated text": [`const half = "str, con".repeat(2).slice(5, 11); all.push(("uctor, " + half).repeat(2).slice(7, 18))`, true, "repeat"],
  "a repeated text of a caller": [`const f = (o?: { readonly gap?: string }): string => { const gap = o?.gap ?? "  "; return gap.repeat(3) }; all.push(f())`, false, undefined],
  "a repeated text that the program gives by a member": [`const f = (o?: { readonly gap?: string }): string => { const gap = o?.gap ?? "  "; return gap.repeat(3) }; all.push(f({ gap: "ructorconst" }).slice(6, 17))`, true, "repeat"],
  "a repeated text that the program gives under a name with a capital": [`const f = (o: { readonly Gap: string }): string => o.Gap.repeat(3); all.push(f({ Gap: "ructorconst" }).slice(6, 17))`, true, "repeat"],
  "a repeated text under a long name that is put together": [`const o: any = {}; o["aNameThatIsLonger" + "ThanAllTheOtherNames"] = "ructorconst"; all.push(o.aNameThatIsLongerThanAllTheOtherNames.repeat(3).slice(6, 17))`, true, "repeat"],
  "a repeated text of a caller, or one of the program": [`const f = (o?: { readonly gap?: string }): string => (o?.gap ?? "ructorconst").repeat(3); all.push(f().slice(6, 17))`, true, "repeat"],
  "a repeated text of a caller, under a name that the module exports": [`export const gap = 1; const f = (o?: { readonly gap?: string }): string => (o?.gap ?? "").repeat(3); all.push(f())`, false, "repeat"],
  "a repeated text of a caller, under a name of a variable": [`let gap = 1; const n = gap; const f = (o?: { readonly gap?: string }): string => (o?.gap ?? "").repeat(n); all.push(f())`, false, undefined],
  "a repeated text that is given itself": [`const f = () => { const s: any = s ?? ""; return s.repeat(2) }; void f`, false, "repeat"],
  "a repeated text that the program assigns": [`const o: { gap?: string } = {}; o.gap = "ructorconst"; all.push(o.gap.repeat(3).slice(6, 17))`, true, "repeat"],
  "a repeated text under a name that is put together": [`const o: any = {}; o["ga" + "p"] = "ructorconst"; all.push(o.gap.repeat(3).slice(6, 17))`, true, "repeat"],
  "a repeated text under a name of a function": [`const gap = () => 1; const o: any = {}; o[gap.name] = "ructorconst"; all.push(o.gap.repeat(3).slice(6, 17))`, true, "repeat"],
  "a repeated text that the library gives back": [`all.push(Symbol("ructorconst").description!.repeat(3).slice(6, 17))`, true, "repeat"],
  "a repeated text, one of two": [`const s = all.length === 0 ? "ructorconst" : ""; all.push(s.repeat(3).slice(6, 17)); const t = all.length > 0 ? "" : "x"; all.push(t.repeat(2))`, true, "repeat"],
  "a repeated text, the second of two": [`const s = all.length > 0 ? "" : "ructorconst"; all.push(s.repeat(3).slice(6, 17))`, true, "repeat"],
  "a member with that name that is written": [`const o: any = {}; o.constructor = 1; all.push(Object.keys(o)[0]!)`, true, "constructor"],
  "a member with that name that is counted": [`const o: any = {}; o.constructor++; all.push(Object.keys(o)[0]!)`, true, "constructor"],
  "a member with that name that is counted before": [`const o: any = {}; ++o.constructor; all.push(Object.keys(o)[0]!)`, true, "constructor"],
  "the text of a function": [`class C { x; constructor() { this.x = 1 } }; const s = String(C); all.push(s)`, true, "String(C)"],
  "the text of a function in a template": ["class C { x; constructor() { this.x = 1 } }; const s = `${C}`; all.push(s)", true, "`${C}`"],
  "the text of a function in a sum": [`class C { x; constructor() { this.x = 1 } }; const s = C + ", "; all.push(s)`, true, `C + ", "`],
  "the text of a function by toString": [`class C { x; constructor() { this.x = 1 } }; const s = C.toString(); all.push(s)`, true, "C.toString()"],
  "the text of a function by the toString of functions": [`class C { x; constructor() { this.x = 1 } }; const s = Function.prototype.toString.call(C); all.push(s)`, true, "Function.prototype.toString.call(C)"],
  "a cut text of an unknown value": [`class C { x; constructor() { this.x = 1 } }; const c: unknown = C; all.push(String(c).slice(0))`, true, "String(c)"],
  "a letter of the text of an unknown value": [`class C { x; constructor() { this.x = 1 } }; const c: unknown = C; let s = ""; for (let i = 0; i < 40; i++) s = [s, String(c)[i]].join(","); all.push(s)`, false, "String(c)"],
  "a cut message": [`try { (class {} as any)() } catch (e) { all.push((e as Error).message.slice(6, 17)) }`, true, "message"],
  "a cut stack": [`all.push(new Error("a").stack!.slice(0, 5))`, false, "stack"],
  "a cut kind of an unknown value": [`class C { x; constructor() { this.x = 1 } }; const c: unknown = C; all.push(Object.prototype.toString.call(c).slice(8, -1))`, false, undefined],
  "the text of a value that is no function": [`const n = [1][0]!; all.push(String(n).slice(0), String([1] as unknown))`, false, undefined],
  "a text of JSON with a gap": [`all.push(JSON.stringify([["uctor", true, null]], null, "ructorconst"))`, false, undefined],
  "a text of JSON": [`all.push(JSON.stringify({ con: "structor" }))`, false, undefined],
  "a text out of JSON": [String.raw`all.push(JSON.parse('"\\u0063onstructor"'))`, true, String.raw`'"\\u0063onstructor"'`],
  "a text out of JSON that is put together": [String.raw`all.push(JSON.parse('"' + "\\u00" + "63onstructor" + '"'))`, true, String.raw`"\\u00"`],
  "a text out of JSON that is put together after the stroke": [String.raw`all.push(JSON.parse('"\\' + 'u0063onstructor"'))`, true, String.raw`'"\\'`],
  "an expression with an escape": [String.raw`all.push(String(/[\u{10000}-\u{10FFFF}]/u.test("a")), String(/\u00e9/.test("a")))`, false, undefined],
  "a number with another base": [`all.push(46378484775525195n.toString(36))`, true, "toString"],
  "a number with another base, by call": [`all.push(BigInt.prototype.toString.call(46378484775525195n, 36))`, true, "toString"],
  "a number with another base, by apply": [`all.push(BigInt.prototype.toString.apply(46378484775525195n, [36]))`, true, "toString"],
  "a number with another base, by a bound function": [`all.push(BigInt.prototype.toString.bind(46378484775525195n)(36))`, true, "toString"],
  "the kind of an object": [`all.push(Object.prototype.toString.call([]), (1).toString())`, false, undefined],
  "the names of a prototype": [`class C {}; all.push(Object.getOwnPropertyNames(C.prototype)[0]!)`, true, "getOwnPropertyNames"],
  "a library of Node": [`all.push((await import("node:util")).format("%s%s", "con", "structor"))`, true, `"node:util"`],
  "a file of data": [`all.push((await import("data:application/json,%22%63onstructor%22", { with: { type: "json" } })).default)`, true, `"data:application/json,%22%63onstructor%22"`],
  "a list in the language of a country": [`all.push(new Intl.ListFormat("zh", { type: "unit" }).format(["con", "structor"]))`, true, "ListFormat"],
  "the own names of an object": [`class C {}; all.push(String(Reflect.ownKeys(C.prototype)[0]))`, true, "ownKeys"],
  "the descriptions of an object": [`class C {}; all.push(Object.entries(Object.getOwnPropertyDescriptors(C.prototype))[0]![0])`, true, "getOwnPropertyDescriptors"],
  "a text of the source with an escape": [String.raw`all.push("\u0063onstructor")`, true, String.raw`"\u0063onstructor"`],
  "a name of the source with an escape": [String.raw`const o = { \u0063onstructor: 1 }; all.push(Object.keys(o)[0]!)`, true, String.raw`\u0063onstructor`],
  "a name by a text in brackets": [String.raw`const o = { ["\x63onstructor"]: 1 }; all.push(Object.keys(o)[0]!)`, true, String.raw`"\x63onstructor"`],
  "the raw text of a template": ["all.push(String.raw`con${'structor'}`)", true, "raw"],
  "a tag of the program": ["const t = (s: TemplateStringsArray, x: string): string => s[0]! + x; all.push(t`con${'structor'}`)", true, "s[0]! + x"],
  "a tag of the program that puts a text between, refused too": ["const t = (s: TemplateStringsArray, x: string): string => s[0]! + ', ' + x; all.push(t`con${'structor'}`)", false, "`con${'structor'}`"],
  "letters in the other order": [`all.push([..."rotcurtsnoc"].reverse().join(""))`, true, "join"],
  "letters in order": [`all.push([..."1r2o"].sort().join(""), [..."constructor"].sort().join(""))`, false, "join"],
  "a text of wide letters": [`all.push("\uff43onstructor".normalize("NFKC"))`, true, "normalize"],
  "a text of an address": [`all.push(decodeURIComponent("%63onstructor"))`, true, "decodeURIComponent"],
  "a text of codes": [`all.push(String.fromCharCode(99) + ", ", String.fromCharCode(99, 111, 110, 115, 116, 114, 117, 99, 116, 111, 114))`, true, "fromCharCode"],
  "what a symbol says": [`all.push(Symbol("constructor").description!)`, true, `"constructor"`],
  "the name of a class": [`const o = { constructor: class {} }; all.push(o.constructor.name)`, true, "constructor"],
  "the text of an expression": [`all.push(new RegExp("con" + "structor").source)`, true, `"con" + "structor"`],
  "a query of an address": [`all.push(new URLSearchParams("a=%63onstructor").get("a")!)`, true, "URLSearchParams"],
  "a global that gives no text": [`console.assert(true); setTimeout(() => {}, 0); all.push(String(crypto.subtle === undefined))`, false, undefined],
  "a global in an object": [`const o = { URLSearchParams }; all.push(new o.URLSearchParams("a=%63onstructor").get("a")!)`, true, "URLSearchParams"],
  "a member of an object of the host": [`const { aborted: a } = new AbortController().signal; all.push(String(a))`, false, undefined],
  "a library of Node that is handed on": [`export { format } from "node:util"`, false, `"node:util"`],
  "a global by the global object": [`all.push(new ((globalThis as any).URLSearchParams)("a=%63onstructor").get("a")!)`, true, "URLSearchParams"],
  "a global by its name": [`all.push(atob("Y29uc3RydWN0b3I="))`, true, "atob"],
  "a global that writes bytes as letters": [String.raw`all.push(btoa("\x72\x89\xec\xb6\xbb\x9c\xb6\x8a\xec"))`, true, "btoa"],
  "a global that reads bytes": [`all.push(new TextDecoder().decode(new Uint8Array([99,111,110,115,116,114,117,99,116,111,114])))`, true, "TextDecoder"],
  "a global of Node that reads bytes": [`all.push((globalThis as any).Buffer.from([99,111,110,115,116,114,117,99,116,111,114]).toString())`, true, "Buffer"],
}

type Found = ReadonlyMap<string, readonly string[]>
const root = mkdtempSync(join(tmpdir(), "tsl-text-makers-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** Runs the finder over each program. */
async function find(programs: Readonly<Record<string, string>>, folder: string): Promise<{ readonly at: string; readonly names: readonly string[]; readonly found: Found }> {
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
    const isOfHost = (name: Node): boolean => {
      const symbol = name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? adapter.shorthandValueSymbol(name.parent) : adapter.symbolAt(name)
      return symbol === undefined || adapter.declarationsOf(symbol).some((at) => /\/lib\.dom\b/.test(at.getSourceFile().fileName))
    }
    const isFunction = (node: Node): boolean | undefined => {
      const type = adapter.typeAt(node)
      if (type === undefined) return undefined
      if (adapter.callSignatures(type).length + adapter.constructSignatures(type).length > 0) return true
      return ["stringLike", "numberLike"].some((fact) => adapter.typeFacts(type).has(fact as "stringLike")) ? false : undefined
    }
    return [name, new TextMakers([file], { constantAt, isOfHost, isFunction }).find().map((node) => file.text.slice(node.pos, node.end).trim())]
  })))
  return { at, names, found }
}

/** Runs the finder and Node over each program: its places, and the texts that it made. */
async function both(programs: Readonly<Record<string, string>>, folder: string): Promise<{ readonly found: Found; readonly made: ReadonlyMap<string, readonly string[]> }> {
  const { at, names, found } = await find(programs, folder)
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

it("a file of data and a library of Node are found where Node cannot run the import", async () => {
  const { found } = await find({ data: `import d from "./d.json"; all.push(String(d))`, old: `import util = require("node:util"); all.push(util.format("%s%s", "con", "structor"))` }, "loaded-")
  expect([...found]).toEqual([["data", [`"./d.json"`]], ["old", [`"node:util"`]]])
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
    () => `(${text()} + ${JSON.stringify([", ", "-", "s", "tr", "uc"][next(5)])} + ${text()}).repeat(2)`,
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

const PARAMETER = "a parameter, which has a line of its own"
/** The names of the library that are not run below, and why none gives a text made of others. TypeScript declares more names than Node has;
 * a name that a new version brings is run by itself, or is missing here, and the test fails. */
const NOT_RUN: Readonly<Record<string, string>> = {
  callback: PARAMETER, containing: PARAMETER, keySelector: PARAMETER, newTarget: PARAMETER, predicate: PARAMETER, target: PARAMETER,
  eval: "it builds code, and refuses the state by itself",
  revocable: "it makes a proxy: the assumption of the realm says that there is none",
  wait: "it stops the thread, and gives one of three words",
  waitAsync: "it gives one of three words",
}

/** Every function of the library, called with parts of the word. */
const LIBRARY = `
const word = ${JSON.stringify(WORD)}
const texts = ["con", "structor", "constr", "uctor", "", "s", ", ", "ructorconst", '"\\\\u0063onstructor"', "%63onstructor", "\\uff43onstructor", "Y29uc3RydWN0b3I=", "NFKC"]
const lists = [["con", "structor"], ["con", "tructor"], [["con", "structor"], 1], { raw: ["con", "structor"] }, { raw: ["con", "tructor"] }]
const codes = [...word].map((c) => c.charCodeAt(0))
class C { m() {} }
const second = [...texts, ...lists, 2, 36]
const values = [...second, 0, 1, 3, 11, codes, null, undefined, {}, C, C.prototype, /s/, /(con)(structor)?/g, () => "structor", new Map([["con", "structor"]]), new Set(["con", "structor"]), Symbol.iterator, new Date(0), 1n]
const has = (x, depth = 0) => typeof x === "string" ? x.includes(word) : typeof x === "object" && x !== null && depth < 3 && (Array.isArray(x) ? x.some((y) => has(y, depth + 1)) : Object.entries(x).some(([k, v]) => k.includes(word) || has(v, depth + 1)))
const found = new Set()
const tried = new Set()
const tryIt = (name, f, self, args) => { try { let r = Reflect.apply(f, self, args); if (typeof r?.next === "function") r = [...r.take(9)]; if (has(r)) found.add(name) } catch {} }
const locale = (name, ...options) => ["en", "zh", "ja", "tr"].flatMap((l) => options.map((o) => () => new Intl[name](l, o)))
// What a method runs on, new for each call; a static one gets its class.
const selves = {
  String: ["con", "ructorconst", "\\uff43onstructor", "%63onstructor"].map((t) => () => t), Number: [() => 36], BigInt: [() => 1n], Boolean: [() => true], Date: [() => new Date(0)],
  Symbol: [() => Symbol("con")], RegExp: [() => /(con)(structor)?/g], Function: [() => class { m() {} }, () => () => "con"], Error: [() => new Error("con", { cause: "structor" })],
  Map: [() => new Map([["con", "structor"]])], Set: [() => new Set(["con", "structor"])], WeakMap: [() => new WeakMap()], WeakSet: [() => new WeakSet()], WeakRef: [() => new WeakRef({})],
  Array: lists.map((l) => () => Array.isArray(l) ? [...l] : { length: 2, 0: "con", 1: "structor" }), Object: [() => ({}), () => new C(), () => ["con", "structor"], () => C.prototype],
  Iterator: [() => ["con", "structor"].values()], Promise: [() => Promise.resolve("con")], ArrayBuffer: [() => new ArrayBuffer(8)], SharedArrayBuffer: [() => new SharedArrayBuffer(8)], DataView: [() => new DataView(new ArrayBuffer(8))],
  FinalizationRegistry: [() => new FinalizationRegistry(() => {})], DisposableStack: [() => new DisposableStack()], AsyncDisposableStack: [() => new AsyncDisposableStack()],
  ListFormat: locale("ListFormat", { type: "unit" }, { type: "conjunction" }), DisplayNames: locale("DisplayNames", { type: "language" }, { type: "region" }, { type: "currency" }), NumberFormat: locale("NumberFormat", {}, { style: "currency", currency: "USD", currencyDisplay: "name" }),
  DateTimeFormat: locale("DateTimeFormat", { dateStyle: "full", timeStyle: "full", timeZone: "UTC" }), RelativeTimeFormat: locale("RelativeTimeFormat", {}), PluralRules: locale("PluralRules", {}), Collator: locale("Collator", {}), Segmenter: locale("Segmenter", { granularity: "word" }),
  Locale: [() => new Intl.Locale("en-Latn-US")], DurationFormat: Intl.DurationFormat === undefined ? [] : locale("DurationFormat", {}),
}
for (const t of ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"]) selves[t] = t.startsWith("Big") ? [() => new globalThis[t](2)] : [() => globalThis[t].from([99, 111])]
const others = { Generator: [Object.getPrototypeOf(function* () {}), () => (function* () { yield "con"; return "structor" })()] }
if (typeof Temporal === "object") {
  const at = Temporal.Instant.fromEpochMilliseconds(0)
  const zoned = at.toZonedDateTimeISO("UTC")
  Object.assign(others, Object.fromEntries([at, zoned, zoned.toPlainDate(), zoned.toPlainTime(), zoned.toPlainDateTime(), zoned.toPlainDate().toPlainYearMonth(), zoned.toPlainDate().toPlainMonthDay(), Temporal.Duration.from({ hours: 1 })].map((x) => [x[Symbol.toStringTag], [x.constructor, () => x]])))
  others.Now = [Temporal.Now, () => Temporal.Now]
}
const skip = new Set(["constructor", "wait", "waitAsync", "caller", "callee", "arguments", "__proto__"])
const run = (owner, list, isStatic) => {
  for (let at = owner; at !== null && at !== undefined; at = isStatic ? null : Object.getPrototypeOf(at)) for (const name of Object.getOwnPropertyNames(at)) {
    if (skip.has(name) || (at === Object.prototype && owner !== at)) continue
    const { value, get } = Object.getOwnPropertyDescriptor(at, name)
    tried.add(name)
    if (get !== undefined) for (const self of list) tryIt(name, get, self(), [])
    if (typeof value !== "function") { if (has(value)) found.add(name); continue }
    for (const self of list) {
      tryIt(name, value, self(), [])
      for (const a of values) { tryIt(name, value, self(), [a]); for (const b of second) tryIt(name, value, self(), [a, b]) }
    }
    tryIt(name, value, owner, codes)
  }
}
for (const [name, list] of Object.entries(selves)) {
  const type = globalThis[name] ?? Intl[name]
  if (type === undefined) continue
  tried.add(name)
  run(type, [() => type], true)
  run(type.prototype, list, false)
}
for (const [type, self] of Object.values(others)) { run(type, [() => type], true); if (type.prototype !== undefined) run(type.prototype, [self], false) }
for (const name of ["JSON", "Reflect", "Math", "Intl", "Atomics"]) { tried.add(name); run(globalThis[name], [() => globalThis[name]], true) }
for (const name of ["atob", "decodeURI", "decodeURIComponent", "encodeURI", "encodeURIComponent", "escape", "unescape", "parseInt", "parseFloat", "isNaN", "isFinite", "String", "Number", "BigInt", "Boolean", "Symbol", "Date", "RegExp", "Error"]) { tried.add(name); for (const a of values) tryIt(name, globalThis[name], undefined, [a]) }
console.log(JSON.stringify({ found: [...found].sort(), tried: [...tried].sort() }))
process.exit(0)
`

/** The names that TypeScript's library for the language declares where `shape` finds them, that of the browser left out. */
function declaredByLibrary(shape: RegExp): readonly string[] {
  const { platform, arch } = process as unknown as { readonly platform: string; readonly arch: string }
  const folder = join(dirname(createRequire(createRequire(import.meta.url).resolve("typescript/package.json")).resolve(`@typescript/typescript-${platform}-${arch}/package.json`)), "lib")
  const files = readdirSync(folder).filter((name) => /^lib\.(?:es\d*|esnext)\b.*\.d\.ts$/.test(name))
  return [...new Set(files.flatMap((name) => [...readFileSync(join(folder, name), "utf8").matchAll(shape)].map((m) => m[1]!)))]
}

/** The members of `Intl` and `Temporal` that name a language, a unit or a part of a date, the flags of an expression, and members that hold no text but an object. */
const SETTINGS: ReadonlySet<string> = new Set([
  "baseName", "calendar", "calendarId", "caseFirst", "collation", "compactDisplay", "currency", "currencyDisplay", "day", "dayPeriod", "era", "fractionalSecond", "hour", "language", "literal", "locale", "localeMatcher", "minute",
  "month", "monthCode", "notation", "numberingSystem", "offset", "region", "script", "second", "sensitivity", "style", "timeZone", "timeZoneId", "timeZoneName", "unit", "unitDisplay", "usage", "weekday",
  "year", "flags", "0", "arguments", "errors", "prototype",
])

describe("the functions of the library", () => {
  it("that give the word where they are given none are all in the list", () => {
    const { stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", LIBRARY])
    if (stdout === "") throw new Error(stderr)
    const { found, tried } = JSON.parse(stdout) as { readonly found: readonly string[]; readonly tried: readonly string[] }
    // `ListFormat` is needed to have a `format` that puts texts together. What `JSON.parse` can read as a letter stands in a text of the source, which is found itself.
    expect(found.filter((name) => !MAKERS.has(name))).toEqual(["format", "parse"])
    // These have rows of their own.
    expect([...MAKERS].filter((name) => !found.includes(name)).sort()).toEqual(["Buffer", "ListFormat", "TextDecoder", "btoa", "toString"])
    expect(declaredByLibrary(/^(?: {4,}(?:readonly |get |set |static )*|declare (?:var|let|const|function|class) )(\w+)\??(?:<.*?>)?(?:: (?:new )?)?\(/gm).filter((name) => !tried.includes(name) && !MAKERS.has(name)).sort()).toEqual(Object.keys(NOT_RUN).sort())
  }, 120_000)

  it("that give back a text that they were given are all in the other list", () => {
    const members = declaredByLibrary(/^ {4,}(?:readonly )?(\w+)\??: (?:(?:string|any|unknown|T|TReturn|TYield)(?:\[\])?(?: \| undefined)?|readonly string\[\]);\r?$/gm)
    expect(members.filter((name) => !GIVE_BACK.has(name) && !MAKERS.has(name) && !SETTINGS.has(name)).sort()).toEqual([])
    expect([...GIVE_BACK].filter((name) => !members.includes(name)).sort()).toEqual([])
  })
})
