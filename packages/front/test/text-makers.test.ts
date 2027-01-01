import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { NODE_22_LACKS } from "@ts-lean/tsir/builtins"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { movedToAConstructor, type MovedToAConstructor } from "../src/compiler-options.ts"
import { isEsLibraryPath } from "../src/origin.ts"
import { GLOBALS, HARMLESS_MEMBERS, hasNoNewText, MEMBERS_OF_THE_REALM } from "../src/lower/text-harmless.ts"
import { TextMakers } from "../src/lower/text-makers.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError, SyntaxKind, bindingKind, type Node, type SourceFile } from "../src/tsapi.ts"
import { below } from "../../../tests/support/random.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { programConfig } from "./support/program-config.ts"

/* Whether a program can make the text "constructor" (T-P6-585). Node runs every program here and says which texts it made: where one has the
 * word, a place has to be found. */

const WORD = "constructor"

/** Each row pushes a text to `all`; `node`: Node makes the word with it. `answer`: "made", the source shows it, and the reads refuse; "open", it does not show that
 * it cannot, and the condition names the place; "cannot", every place is shown. `place` stands in the source of one of the places. */
type Row = readonly [code: string, node: boolean, answer: "made" | "open"] | readonly [code: string, node: boolean, answer: "made" | "open", place: string] | readonly [code: string, node: false, answer: "cannot"]
const ROWS: Readonly<Record<string, Row>> = {
  // Texts and names in the source.
  "a text": [`all.push("constructor")`, true, "made", `"constructor"`],
  "a part of a text": [`all.push("a constructor of it".slice(2, 13))`, true, "made", `"a constructor of it"`],
  "a text in capitals": [`all.push("CONSTRUCTOR".toLowerCase())`, true, "made", `"CONSTRUCTOR"`],
  "a text with a long s": [`all.push("con\\u017ftructor".toUpperCase().toLowerCase())`, true, "made", `"con\\u017ftructor"`],
  "a part of a template": ["const x = 1; all.push(`${x}constructor`.slice(1))", true, "made", "}constructor`"],
  "a name of a member": [`all.push(Object.keys({ constructor: 1 })[0]!)`, true, "made", "constructor"],
  "a name of a function": [`const constructor = () => {}; all.push(constructor.name)`, true, "made", "constructor"],
  "an expression": [`all.push(/constructor/.source)`, true, "made", "/constructor/"],
  "a member that is read": [`all.push(typeof ({} as object).constructor)`, false, "cannot"],
  "a constructor of a class": [`class C { constructor() { all.push("a") } }; new C()`, false, "open", "class C"],
  "a type": [`type T = "constructor"; interface I { constructor: T }; const x = 1 as unknown as I; void x`, false, "cannot"],
  // Two texts put together.
  "a sum": [`const [a, b] = ["con", "structor"] as const; all.push(a + b)`, true, "made", "a + b"],
  "a sum of texts in sight": [`all.push("con" + "structor")`, true, "made", `"con" + "structor"`],
  "a sum of texts by name": [`const a = "con"; const b = "structor"; all.push(a + b)`, true, "made", "a + b"],
  "a sum of three": [`const [a, b] = ["con", "tructor"] as const; all.push(a + "s" + b)`, true, "made", `a + "s" + b`],
  "a sum on the right": [`const [a, b] = ["con", "tructor"] as const; all.push(a + ("s" + b))`, true, "made", `a + ("s" + b)`],
  "a sum step by step": [`let a = ""; for (const x of ["con", "structor"]) a += x; all.push(a)`, true, "made", "a += x"],
  "a sum with a part of the word": [`const [a, b] = ["con", "structor"] as const; all.push(a + ", " + b)`, false, "cannot"],
  "a sum with its end": [`const [a] = ["constructo"] as const; all.push(a + "r")`, true, "made", `a + "r"`],
  "a sum with a number": [`const n = Number("1"); all.push(String(n + 1))`, false, "cannot"],
  "a template": ["const [a, b] = ['con', 'structor'] as const; all.push(`${a}${b}`)", true, "made", "`${a}${b}`"],
  "a template with a text between": ["const [a, b] = ['con', 'structor'] as const; all.push(`${a} ${b}`)", false, "cannot"],
  "a template with nothing between, perhaps": ["const [a, b] = ['con', 'structor'] as const; const s = a.length > 9 ? ' ' : ''; all.push(`${a}${s}${b}`)", true, "made", "`${a}${s}${b}`"],
  "a template with something between, perhaps": ["const [a, b] = ['con', 'structor'] as const; const s = a.length < 9 ? '' : ' '; all.push(`${a}${s}${b}`)", true, "made", "`${a}${s}${b}`"],
  "a template with something between, always": ["const [a, b] = ['con', 'structor'] as const; const s = a.length > 9 ? ' ' : ', '; all.push(`${a}${s}${b}`)", false, "cannot"],
  "a template with what an arrow function gives": ["const [a, b] = ['con', 'structor'] as const; const f = (x: string): string => { if (x === 'a') return ' '; return `, ${x} ` }; all.push(`${a}${f(a)}${b}`)", false, "cannot"],
  "a template with what an arrow function gives through": ["const [a, b] = ['con', 'structor'] as const; const f = (x: string): string => { if (x === 'a') return ' '; return x }; all.push(`${f(a)}${b}`)", true, "made", "`${f(a)}${b}`"],
  "a template with what a function in a function returns": ["const [a, b] = ['con', 'structor'] as const; const f = (x: string): string => { const g = () => { return ' ' }; void g; return x }; all.push(`${f(a)}${b}`)", true, "made", "`${f(a)}${b}`"],
  "a constant that is given itself": ["const [a] = ['con'] as const; const f = (n: number): string => (n > 0 ? f(n - 1) : a); all.push(`${f(2)}${'structor'}`)", true, "made", "`${f(2)}${'structor'}`"],
  // The library.
  "a join with nothing": [`all.push(["con", "structor"].join(""))`, true, "made", "join"],
  "a join with a letter": [`all.push(["con", "tructor"].join("s"))`, true, "made", "join"],
  "a join with a constant": [`const by = ""; all.push(["con", "structor"].join(by))`, true, "made", "join"],
  "a join of a spread": [`all.push(["con", "structor"].join(...[""]))`, true, "made", "join"],
  "a join with a comma": [`all.push(["con", "structor"].join(", "), ["con", "structor"].join())`, false, "cannot"],
  "a join by an access with a key": [`all.push(["con", "structor"]["join"](""))`, true, "made", `"join"`],
  "a join under another name": [`const { join } = Array.prototype; all.push(join.call(["con", "structor"], ""))`, true, "made", "join"],
  "a join under a name of its own": [`const { join: j } = Array.prototype; all.push(j.call(["con", "structor"], ""))`, true, "made", "join"],
  "a join by an assignment": [`let j: any; ({ join: j } = Array.prototype); all.push(j.call(["con", "structor"], ""))`, true, "made", "join"],
  "a join as a value": [`all.push(Reflect.apply(Array.prototype.join, ["con", "structor"], [""]))`, true, "made", "join"],
  "a variable with that name": [`const join = (a: string): string => a; const raw = join("a"); all.push(raw)`, false, "cannot"],
  "a member with that name": [`const o = { raw: "a", join: 1 }; void o`, false, "cannot"],
  "a repeated text": [`all.push("ructorconst".repeat(2).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text without half of the word": [`all.push("  ".repeat(3), "abc".repeat(2))`, false, "cannot"],
  "a repeated text that is put together": [`all.push(("uctor, con" + "str").repeat(2).slice(7, 18))`, true, "made", "repeat"],
  "a repeated text with the first letters": [`all.push("uctor, constr".repeat(2).slice(7, 18))`, true, "made", "repeat"],
  "a repeated text that is not in sight": [`const [a] = ["ructorconst"] as const; all.push(a.repeat(2).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text in a repeated text": [`const half = "str, con".repeat(2).slice(5, 11); all.push(("uctor, " + half).repeat(2).slice(7, 18))`, true, "made", "repeat"],
  "a repeated text of a caller": [`const f = (o?: { readonly gap?: string }): string => { const gap = o?.gap ?? "  "; return gap.repeat(3) }; all.push(f())`, false, "open", "repeat"],
  "a repeated text that the program gives by a member": [`const f = (o?: { readonly gap?: string }): string => { const gap = o?.gap ?? "  "; return gap.repeat(3) }; all.push(f({ gap: "ructorconst" }).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text that the program gives under a name with a capital": [`const f = (o: { readonly Gap: string }): string => o.Gap.repeat(3); all.push(f({ Gap: "ructorconst" }).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text under a long name that is put together": [`const o: any = {}; o["aNameThatIsLonger" + "ThanAllTheOtherNames"] = "ructorconst"; all.push(o.aNameThatIsLongerThanAllTheOtherNames.repeat(3).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text of a caller, or one of the program": [`const f = (o?: { readonly gap?: string }): string => (o?.gap ?? "ructorconst").repeat(3); all.push(f().slice(6, 17))`, true, "made", "repeat"],
  "a repeated text of a caller, under a name that the module exports": [`export const gap = 1; const f = (o?: { readonly gap?: string }): string => (o?.gap ?? "").repeat(3); all.push(f())`, false, "open", "repeat"],
  "a repeated text of a caller, under a name of a variable": [`let gap = 1; const n = gap; const f = (o?: { readonly gap?: string }): string => (o?.gap ?? "").repeat(n); all.push(f())`, false, "open", "repeat"],
  "a repeated text that is given itself": [`const f = () => { const s: any = s ?? ""; return s.repeat(2) }; void f`, false, "open", "repeat"],
  "a repeated text that the program assigns": [`const o: { gap?: string } = {}; o.gap = "ructorconst"; all.push(o.gap.repeat(3).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text under a name that is put together": [`const o: any = {}; o["ga" + "p"] = "ructorconst"; all.push(o.gap.repeat(3).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text under a name of a function": [`const gap = () => 1; const o: any = {}; o[gap.name] = "ructorconst"; all.push(o.gap.repeat(3).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text that the library gives back": [`all.push(Symbol("ructorconst").description!.repeat(3).slice(6, 17))`, true, "made", "repeat"],
  "a repeated text, one of two": [`const s = all.length === 0 ? "ructorconst" : ""; all.push(s.repeat(3).slice(6, 17)); const t = all.length > 0 ? "" : "x"; all.push(t.repeat(2))`, true, "made", "repeat"],
  "a repeated text, the second of two": [`const s = all.length > 0 ? "" : "ructorconst"; all.push(s.repeat(3).slice(6, 17))`, true, "made", "repeat"],
  "a member with that name that is written": [`const o: any = {}; o.constructor = 1; all.push(Object.keys(o)[0]!)`, true, "made", "constructor"],
  "a member with that name that is counted": [`const o: any = {}; o.constructor++; all.push(Object.keys(o)[0]!)`, true, "made", "constructor"],
  "a member with that name that is counted before": [`const o: any = {}; ++o.constructor; all.push(Object.keys(o)[0]!)`, true, "made", "constructor"],
  "the text of a function": [`class C { x; constructor() { this.x = 1 } }; const s = String(C); all.push(s)`, true, "made", "String(C)"],
  "the text of a function in a template": ["class C { x; constructor() { this.x = 1 } }; const s = `${C}`; all.push(s)", true, "made", "`${C}`"],
  "the text of a function in a sum": [`class C { x; constructor() { this.x = 1 } }; const s = C + ", "; all.push(s)`, true, "made", `C + ", "`],
  "the text of a function by toString": [`class C { x; constructor() { this.x = 1 } }; const s = C.toString(); all.push(s)`, true, "made", "C.toString()"],
  "the text of a function by the toString of functions": [`class C { x; constructor() { this.x = 1 } }; const s = Function.prototype.toString.call(C); all.push(s)`, true, "open", "class C"],
  "a cut text of an unknown value": [`class C { x; constructor() { this.x = 1 } }; const c: unknown = C; all.push(String(c).slice(0))`, true, "open", "class C"],
  "a letter of the text of an unknown value": [`class C { x; constructor() { this.x = 1 } }; const c: unknown = C; let s = ""; for (let i = 0; i < 40; i++) s = [s, String(c)[i]].join(","); all.push(s)`, false, "open", "class C"],
  "a cut message": [`try { (class {} as any)() } catch (e) { all.push((e as Error).message.slice(6, 17)) }`, true, "open", "catch (e)"],
  "a cut stack": [`all.push(new Error("a").stack!.slice(0, 5))`, false, "open", "stack"],
  "a cut kind of an unknown value": [`class C { x; constructor() { this.x = 1 } }; const c: unknown = C; all.push(Object.prototype.toString.call(c).slice(8, -1))`, false, "open", "class C"],
  "the text of a value that is no function": [`const n = [1][0]!; all.push(String(n).slice(0), String([1] as unknown))`, false, "cannot"],
  "a text of JSON with a gap": [`all.push(JSON.stringify([["uctor", true, null]], null, "ructorconst"))`, false, "cannot"],
  "a text of JSON": [`all.push(JSON.stringify({ con: "structor" }))`, false, "cannot"],
  "a text out of JSON": [String.raw`all.push(JSON.parse('"\\u0063onstructor"'))`, true, "made", String.raw`'"\\u0063onstructor"'`],
  "a text out of JSON that is put together": [String.raw`all.push(JSON.parse('"' + "\\u00" + "63onstructor" + '"'))`, true, "made", String.raw`"\\u00"`],
  "a text out of JSON that is put together after the stroke": [String.raw`all.push(JSON.parse('"\\' + 'u0063onstructor"'))`, true, "made", String.raw`'"\\'`],
  "an expression with an escape": [String.raw`all.push(String(/[\u{10000}-\u{10FFFF}]/u.test("a")), String(/\u00e9/.test("a")))`, false, "cannot"],
  "a number with another base": [`all.push(46378484775525195n.toString(36))`, true, "made", "toString"],
  "a number with another base, by call": [`all.push(BigInt.prototype.toString.call(46378484775525195n, 36))`, true, "open", "toString"],
  "a number with another base, by apply": [`all.push(BigInt.prototype.toString.apply(46378484775525195n, [36]))`, true, "open", "toString"],
  "a number with another base, by a bound function": [`all.push(BigInt.prototype.toString.bind(46378484775525195n)(36))`, true, "open", "toString"],
  "the text of a function that does not have the word": [`const f = () => 1; all.push(String(f), \`\${f}\`)`, false, "cannot"],
  "a comment before a function": [`/** Not a constructor. */ function f() { return 1 }; all.push(String(f))`, false, "cannot"],
  "a number with a base of a caller": [`export const f = (n: number, by: number): string => n.toString(by)`, false, "open", "toString"],
  "the kind of an object": [`all.push(Object.prototype.toString.call([]), (1).toString())`, false, "cannot"],
  "the names of a prototype": [`class C {}; all.push(Object.getOwnPropertyNames(C.prototype)[0]!)`, true, "open", "getOwnPropertyNames"],
  "a library of Node": [`all.push((await import("node:util")).format("%s%s", "con", "structor"))`, true, "open", `"node:util"`],
  "a library of Node under a name in two parts": [`all.push((await import("node:" + "util")).format("%s%s", "con", "structor"))`, true, "open", `"node:" + "util"`],
  "a file of data": [`all.push((await import("data:application/json,%22%63onstructor%22", { with: { type: "json" } })).default)`, true, "open", `"data:application/json,%22%63onstructor%22"`],
  "a list in the language of a country": [`all.push(new Intl.ListFormat("zh", { type: "unit" }).format(["con", "structor"]))`, true, "open", "Intl"],
  "the own names of an object": [`class C {}; all.push(String(Reflect.ownKeys(C.prototype)[0]))`, true, "open", "Reflect"],
  "the descriptions of an object": [`class C {}; all.push(Object.entries(Object.getOwnPropertyDescriptors(C.prototype))[0]![0])`, true, "open", "getOwnPropertyDescriptors"],
  "a text of the source with an escape": [String.raw`all.push("\u0063onstructor")`, true, "made", String.raw`"\u0063onstructor"`],
  "a name of the source with an escape": [String.raw`const o = { \u0063onstructor: 1 }; all.push(Object.keys(o)[0]!)`, true, "made", String.raw`\u0063onstructor`],
  "a name by a text in brackets": [String.raw`const o = { ["\x63onstructor"]: 1 }; all.push(Object.keys(o)[0]!)`, true, "made", String.raw`"\x63onstructor"`],
  "the raw text of a template": ["all.push(String.raw`con${'structor'}`)", true, "made", "raw"],
  "a tag of the program": ["const t = (s: TemplateStringsArray, x: string): string => s[0]! + x; all.push(t`con${'structor'}`)", true, "made", "s[0]! + x"],
  "a tag of the program that puts a text between, refused too": ["const t = (s: TemplateStringsArray, x: string): string => s[0]! + ', ' + x; all.push(t`con${'structor'}`)", false, "made", "`con${'structor'}`"],
  "letters in the other order": [`all.push([..."rotcurtsnoc"].reverse().join(""))`, true, "open", "join"],
  "letters in order": [`all.push([..."1r2o"].sort().join(""), [..."constructor"].sort().join(""))`, false, "made", "join"],
  "a text of wide letters": [`all.push("\uff43onstructor".normalize("NFKC"))`, true, "made", "normalize"],
  "a text of an address": [`all.push(decodeURIComponent("%63onstructor"))`, true, "made", "decodeURIComponent"],
  "a text of codes": [`all.push(String.fromCharCode(99) + ", ", String.fromCharCode(99, 111, 110, 115, 116, 114, 117, 99, 116, 111, 114))`, true, "made", "fromCharCode"],
  "what a symbol says": [`all.push(Symbol("constructor").description!)`, true, "made", `"constructor"`],
  "the name of a class": [`const o = { constructor: class {} }; all.push(o.constructor.name)`, true, "made", "constructor"],
  "the text of an expression": [`all.push(new RegExp("con" + "structor").source)`, true, "made", `"con" + "structor"`],
  "a query of an address": [`all.push(new URLSearchParams("a=%63onstructor").get("a")!)`, true, "open", "URLSearchParams"],
  "a global that gives no text": [`console.assert(true); setTimeout(() => {}, 0); all.push(String(crypto.subtle === undefined))`, false, "open", "crypto"],
  "numbers of the library": [`all.push(String(Math.max(1, 2)))`, false, "cannot"],
  "a variable with the name of a global": [`const crypto = [all.length === 0 ? "con" : "", "structor"]; all.push(crypto.join(""))`, true, "made", "join"],
  "a global in an object": [`const o = { URLSearchParams }; all.push(new o.URLSearchParams("a=%63onstructor").get("a")!)`, true, "open", "URLSearchParams"],
  "a member of an object of the host": [`const { aborted: a } = new AbortController().signal; all.push(String(a))`, false, "open", "AbortController"],
  "a library of Node that is handed on": [`export { format } from "node:util"`, false, "open", `"node:util"`],
  "a global by the global object": [`all.push(new ((globalThis as any).URLSearchParams)("a=%63onstructor").get("a")!)`, true, "open", "globalThis"],
  "a global by its name": [`all.push(atob("Y29uc3RydWN0b3I="))`, true, "made", "atob"],
  "a global that writes bytes as letters": [String.raw`all.push(btoa("\x72\x89\xec\xb6\xbb\x9c\xb6\x8a\xec"))`, true, "made", "btoa"],
  "a global that reads bytes": [`all.push(new TextDecoder().decode(new Uint8Array([99,111,110,115,116,114,117,99,116,111,114])))`, true, "open", "TextDecoder"],
  "a global of Node that reads bytes": [`all.push((globalThis as any).Buffer.from([99,111,110,115,116,114,117,99,116,111,114]).toString())`, true, "open", "globalThis"],
  "a global of which a harmless member is read": [`all.push(String(crypto.randomUUID().length))`, false, "cannot"],
  "a global whose other member is read": [`all.push(typeof console.Console)`, false, "open", "console"],
  "a list that a program changes": [`const xs = ["a"]; xs[0] = "structor"; const [a] = ["con"]; all.push("con" + xs[0])`, true, "made", `"con" + xs[0]`],
  "a list that a caller changes": [`export const xs = ["a"]; export const f = (): string => "con" + xs[0]`, false, "open", `"con" + xs[0]`],
  "a list that a caller changes, given to a function": [`export const xs = ["a"]; export const f = (): string => "con".concat(xs[0]!)`, false, "open", "concat"],
  "a member of a later library": [`export const f = (o: { ofALaterLibrary(): string }): string => o.ofALaterLibrary()`, false, "open", "ofALaterLibrary"],
  "a name of which the checker does not say what it is": [`const notSaid = 1; void notSaid`, false, "made", "notSaid"],
  "a function that gives itself in eight ways": ["const f = (n: number): string => { switch (n) { case 1: return f(0); case 2: return f(1); case 3: return f(2); case 4: return f(3); default: return ' ' } }; const t = (a: string, b: string): string => `${a}${f(1)}${b}`; void t", false, "open", "`${a}${f(1)}${b}`"],
  "a sum of a caller": [`export const f = (a: string, b: string): string => a + b`, false, "open", "a + b"],
  "a member under a key of a caller": [`export const f = (o: { [k: string]: unknown }, k: string): unknown => o[k]`, false, "open", "o[k]"],
  "a store under a key of a caller": [`export const f = (o: { [k: string]: unknown }, k: string): void => { o[k] = 1 }`, false, "cannot"],
  "a member under a key of a caller, in a pattern": [`export const f = (o: { [k: string]: unknown }, k: string): unknown => { const { [k]: v } = o; return v }`, false, "open", "[k]: v"],
  "the first element of a list": [`export const f = (xs: readonly string[]): string => xs[0]!`, false, "cannot"],
  "an element of a list": [`const xs = ["a", "b"]; for (let i = 0; i < 2; i++) all.push(xs[i]!)`, false, "cannot"],
  "what was thrown, by a promise": [`all.push(await Promise.reject(new Error("a")).then(() => "", (e) => String(e)))`, false, "open", "then"],
  "what was thrown, by a promise that is given a list": [`const [a, b] = [(): string => "", (e: unknown): string => String(e)]; all.push(await Promise.reject(new Error("a")).then(...([a, b] as [typeof a, typeof b])))`, false, "open", "then"],
  "what a promise gives": [`all.push(await Promise.resolve("a").then((a) => a))`, false, "cannot"],
  "what was thrown, not named": [`try { JSON.stringify(1n) } catch { all.push("a") }`, false, "cannot"],
  "a target of a construction": [`class E extends Error { override readonly name = new.target.name }; void E`, false, "cannot"],
  // The programs of the review of b0dde982f, which each made the word and were accepted without a word of it.
  "a function under a name in two parts": [String.raw`all.push(["con", "structor"][("jo" + "in") as "join"](""))`, true, "made", `"jo" + "in"`],
  "a function under a name in two parts, through a parameter": [String.raw`const m = ["con", "structor"]; const by = (k: "join"): string => m[k](""); all.push(by(("jo" + "in") as "join"))`, true, "open", `m[k]`],
  "letters by a function under a name in two parts": [String.raw`all.push(String[("fromChar" + "Code") as "fromCharCode"](99,111,110,115,116,114,117,99,116,111,114))`, true, "made", `fromChar`],
  "a function under the name of a member": [String.raw`const m = ["con", "structor"]; all.push(m[Object.keys({ join: 1 })[0] as "join"](""))`, true, "made", `Object.keys`],
  "a function under the name of a field": [String.raw`class J { join = 1 }; const m = ["con", "structor"]; all.push(m[Object.keys(new J())[0] as "join"](""))`, true, "open", `Object.keys`],
  "a function under the name of a function": [String.raw`const join = (): number => 1; const m = ["con", "structor"]; all.push(m[join.name as "join"](""))`, true, "open", `join.name`],
  "a function under a name in capitals": [String.raw`const m = ["con", "structor"]; all.push(m["JOIN".toLowerCase() as "join"](""))`, true, "made", `"JOIN"`],
  "a function under a cut name": [String.raw`const m = ["con", "structor"]; all.push(m["to join".slice(3) as "join"](""))`, true, "made", `"to join"`],
  "a base under a name in two parts": [String.raw`all.push((46378484775525195n)[("toStr" + "ing") as "toString"](36))`, true, "made", `"toStr"`],
  "a function by Reflect.get": [String.raw`all.push(Reflect.apply(Reflect.get(Array.prototype, "jo" + "in"), ["con", "structor"], [""]))`, true, "made", `Reflect`],
  "a function by Reflect.get, with a list": [String.raw`all.push(Reflect.apply((Reflect.get as any)(...[Array.prototype, "join"], 0), ["con", "structor"], [""]))`, true, "open", `Reflect`],
  "a function by its description, by Reflect": [String.raw`const d: any = Reflect.getOwnPropertyDescriptor(Array.prototype, "jo" + "in"); all.push(d.value.call(["con", "structor"], ""))`, true, "made", `Reflect`],
  "a function by its description": [String.raw`const d: any = Object.getOwnPropertyDescriptor(Array.prototype, "jo" + "in"); all.push(d.value.call(["con", "structor"], ""))`, true, "made", `getOwnPropertyDescriptor`],
  "a function under a symbol": [String.raw`for (const y of Object.getOwnPropertySymbols(RegExp.prototype)) if (String(y).startsWith("Symbol(Symbol.rep")) all.push(Reflect.apply(Reflect.get(RegExp.prototype, y), /x/, ["conxstructor", ""]) as string)`, true, "open", `getOwnPropertySymbols`],
  "a class by toLocaleString": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = D.toLocaleString(); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a class by new String": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = new String(D).trim(); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a class in a list, by String": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = String([D]); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a class in a list, by join": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = [D].join(); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a class in a list, by toString": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = [D].toString(); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a class that describes a symbol": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = Symbol(D as any).description!; const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a class as a message": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = new Error(D as any).message; const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a class as a key": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = Object.keys({ [D as any]: 1 })[0]!; const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a class that is trimmed": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const s = String.prototype.trim.call(D); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", `class D`],
  "a comment in a function that is trimmed": [String.raw`const f = () => { /*constructor*/ }; all.push(String.prototype.trim.call(f).split("*")[1]!)`, true, "open", `/*constructor*/`],
  "a comment in a function that is an address": [String.raw`const f = () => { /*constructor*/ }; all.push(encodeURI(f as any).split("*")[1]!)`, true, "open", `/*constructor*/`],
  "a part of an unknown value": [String.raw`class D { readonly v; constructor() { this.v = 1 } }; const d: unknown = D; all.push(/cons?..uctor/.exec(String(d))![0])`, true, "open", `class D`],
  "a part of a message": [String.raw`try { (class {} as any)() } catch (e) { all.push(/cons?..uctor/.exec((e as Error).message)![0]) }`, true, "open", `catch (e)`],
  "a stroke out of a text": [String.raw`const b = "\\n"[0]!; all.push(JSON.parse('"' + b + 'u0063onstructor"'))`, true, "made", `JSON.parse`],
  "a stroke out of a text of JSON": [String.raw`all.push(JSON.parse('"' + JSON.stringify('"')[1] + 'u0063onstructor"'))`, true, "open", `JSON`],
  "a stroke out of an expression": [String.raw`all.push(JSON.parse('"' + /\d/.source[0] + 'u0063onstructor"'))`, true, "open", `JSON`],
  "bytes as the letters of a key": [String.raw`const key = await crypto.subtle.importKey("raw", new Uint8Array([0x72,0x89,0xec,0xb6,0xbb,0x9c,0xb6,0x8a,0xec]), { name: "HMAC", hash: "SHA-256" }, true, ["sign"]); all.push((await crypto.subtle.exportKey("jwk", key)).k!.slice(0, 11))`, true, "open", `crypto`],
  // The prototype that a literal gives, and functions of the program in place of those of the library.
  "a literal with a prototype, by join": [`all.push([{ __proto__: ["con"] }, "structor"].join(""))`, true, "made", "join"],
  "a literal with a prototype, in a template": ["all.push(`${String({ __proto__: [\"con\"] })}structor`)", true, "made", "structor`"],
  "a literal with a prototype in quotes, by concat": [`all.push("".concat({ "__proto__": ["con"] } as never, "structor"))`, true, "made", "concat"],
  "a method of the library that the program replaces": [`const { trim } = String.prototype; (String.prototype as any).trim = () => ["con"]; const s = "x".trim() + "structor"; String.prototype.trim = trim; all.push(s)`, true, "made", `"x".trim() + "structor"`],
  "a static function that the program replaces": [`const { fromCharCode } = String; (String as any).fromCharCode = () => "con"; const s = String.fromCharCode(1) + "structor"; String.fromCharCode = fromCharCode; all.push(s)`, true, "made", `"structor"`],
  // What was thrown, given to a class of the program.
  "a promise class of the program, by try": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; (Promise as any).try.call(F, () => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "try"],
  "a promise class of the program, by a pattern": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; const { try: t } = Promise as any; t.call(F, () => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "Promise"],
  "a promise class of the program, by race": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; (F as any).resolve = (x: unknown) => x; (Promise as any).race.call(F, [{ then: () => new (1 as any)() }]); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "race"],
  "a function that inherits from Promise": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; Object.setPrototypeOf(F, Promise); (F as any).try(() => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "Promise"],
  "a function that inherits from what a promise names": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; Object.setPrototypeOf(F, Promise.resolve(1).constructor); (F as any).try(() => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "constructor"],
  "a function that inherits from the value of Promise": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; Object.setPrototypeOf(F, Promise.valueOf()); (F as any).try(() => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "Promise"],
  "a function that inherits from the species of Promise": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; Object.setPrototypeOf(F, Promise[Symbol.species]); (F as any).try(() => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "Promise"],
  "a function that inherits from the value of Promise, under a name": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; const key = "valueOf"; Object.setPrototypeOf(F, Promise[key]()); (F as any).try(() => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "Promise"],
  "the class of a timer as a key": [`const s = Object.keys({ [setImmediate(() => 1).constructor as any]: 1 })[0]!; const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", "constructor"],
  "the class of a timer as a key that is read": [`let s = ""; const o = { get(k: any): any { s = String(k); return this } }; void o.get(setImmediate(() => 1).constructor); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", "constructor"],
  "a class that is given Promise when it is made": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; new (class { constructor(p: unknown) { Object.setPrototypeOf(F, p as object) } })(Promise); (F as any).try(() => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "Promise"],
  "a member that a literal has from its prototype": [`all.push(({ __proto__: { a: "con" } } as any).a + "structor")`, true, "made", `.a + "structor"`],
  "a text as the prototype of a literal, which is ignored": [`const { toString } = Object.prototype; Object.prototype.toString = () => "con"; const s = ({ __proto__: "x" } as any).__proto__ + "structor"; Object.prototype.toString = toString; all.push(s)`, true, "made", `.__proto__ + "structor"`],
  "a class that is asked whether Promise is one": [`let out = ""; const F = function (this: unknown, ex: any) { ex(() => 1, (e: Error) => { out = e.message }) }; class Q { static [Symbol.hasInstance](x: unknown): boolean { Object.setPrototypeOf(F, x as object); return true } }; void ((Promise as unknown) instanceof Q); (F as any).try(() => new (1 as any)()); const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", "Promise"],
  "a subclass of Promise": [`class P<T> extends Promise<T> {}; void P`, false, "open", "Promise"],
  "promises that nobody replaces": [`const p = new Promise<string>((done) => done("con")); void Promise.all([p, Promise.resolve(1)]); void Promise.race([p]); void Promise["any"]([p]); all.push(String(p instanceof Promise), String(p.constructor === Promise), p.constructor.name)`, false, "cannot"],
  "the class of a timer": [`const s = String(setImmediate(() => 1).constructor); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", "constructor"],
  "the class of a timer by toString": [`const s = setImmediate(() => 1).constructor.toString(); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", "constructor"],
  "the class of a timer under a key": [`const s = setImmediate(() => 1).constructor[("to" + "String") as "toString"](); const i = s.indexOf("tructor(") - 4; all.push(s.slice(i, i + 11))`, true, "open", "constructor"],
  // Methods of the program that Node calls with a function of its own, or with an error.
  "a method that console calls": [`let out = ""; class C {}; const log = process.stdout.write; process.stdout.write = () => true; console.log({ [Symbol.for("nodejs.util.inspect.custom")]: (_d: number, _o: unknown, inspect: any) => { out = inspect(C.prototype, { showHidden: true }); return "" } }); process.stdout.write = log; const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", `for`],
  "a method that console calls, by a name in parts": [`let out = ""; class C {}; const key = ["nodejs", "util", "inspect", "custom"].join("."); const log = process.stdout.write; process.stdout.write = () => true; console.log({ [Symbol.for(key)]: (_d: number, _o: unknown, inspect: any) => { out = inspect(C.prototype, { showHidden: true }); return "" } }); process.stdout.write = log; const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", `for`],
  "a method that console calls, by a pattern": [`let out = ""; class C {}; const { for: f } = Symbol; const log = process.stdout.write; process.stdout.write = () => true; console.log({ [f("nodejs.util.inspect.custom")]: (_d: number, _o: unknown, inspect: any) => { out = inspect(C.prototype, { showHidden: true }); return "" } }); process.stdout.write = log; const i = out.indexOf("tructor") - 4; all.push(out.slice(i, i + 11))`, true, "open", `for: f`],
  "a symbol of the program": [`all.push(String(Symbol.for("a/b").description))`, false, "cannot"],
  "a function that gets each error, under a name in parts": [`let out = ""; (Error as any)["prepare" + "StackTrace"] = (e: Error) => { out ||= e.message; return "" }; const p: any = new Promise(() => new (1 as any)()); p.then(() => 1, () => 1); void new Error("x").stack; delete (Error as any)["prepare" + "StackTrace"]; all.push(out)`, false, "open", `"prepare" + "StackTrace"`],
  "a function that gets each error, under a name that a function completes": [`const hook = (s: string): string => s + "StackTrace"; (Object.getPrototypeOf(TypeError) as any)[hook("prepare")] = (e: Error) => { all.push(e.message); return "" }; void new Error("x").stack; delete (Error as any)[hook("prepare")]`, false, "open", `s + "StackTrace"`],
  "a function that gets each error, under a name that no place shows": [`const o: any = {}; const full = (c: string): string => c + "epareStackTrace"; o[full(String.fromCharCode(112, 114))] = 1; all.push(Object.keys(o)[0]!)`, false, "open", `c + "epareStackTrace"`],
  "a first letter that no place shows": [`const full = (c: string): string => c + "onstructor"; all.push(full(String.fromCharCode(99)))`, true, "open", `c + "onstructor"`],
  "one letter for two in a comment of a function": [`const f = (): number => /* con\ufb06ructor */ 1; const s = String(f).toUpperCase().toLowerCase(); const i = s.indexOf("tructor") - 4; all.push(s.slice(i, i + 11))`, true, "made", "String(f)"],
  "a text of each error": [`let out = ""; (Error as any).prepareStackTrace = (e: Error) => { out ||= e.message; return "" }; const p = Promise.reject(new Error("a")); p.then(() => 1, () => 1); void new Error("x").stack; all.push(out)`, false, "open", `prepareStackTrace`],
  "the address of a module": [String.raw`all.push((import.meta as any).resolve("./con\tstructor").split("/").at(-1))`, true, "open", `import.meta`],
  "a global under a text": [String.raw`all.push(new globalThis["URLSearchParams"]("a=%63onstructor").get("a")!)`, true, "open", `globalThis`],
  "the last match, twice": [String.raw`;/ructorconst/.test("ructorconst"); all.push((RegExp as any).lastMatch.repeat(2).slice(6, 17))`, true, "made", `repeat`],
  "the first group, twice": [String.raw`;/(.*)/.exec("ructorconst"); all.push(RegExp.$1.repeat(2).slice(6, 17))`, true, "made", `repeat`],
  "a text under a name of 33 letters": [String.raw`const [a, b] = ["abcdefghijklmnop", "rstuvwxyzabcdefg"] as const; const o: any = {}; o[a + "q" + b] = "ructorconst"; all.push(o.abcdefghijklmnopqrstuvwxyzabcdefg.repeat(2).slice(6, 17))`, true, "made", `repeat`],
  "a text under a name of 34 letters": [String.raw`const [a, b] = ["abcdefghijklmnop", "rstuvwxyzabcdefgh"] as const; const o: any = {}; o[a + "q" + b] = "ructorconst"; all.push(o.abcdefghijklmnopqrstuvwxyzabcdefgh.repeat(2).slice(6, 17))`, true, "made", `repeat`],
  "bytes as letters": [`const u: any = new Uint8Array([0x72,0x89,0xec,0xb6,0xbb,0x9c,0xb6,0x8a,0xec]); all.push(u.toBase64 === undefined ? "a" : u.toBase64())`, "toBase64" in Uint8Array.prototype, "open", "toBase64"],
}

type Found = ReadonlyMap<string, { readonly made: readonly string[]; readonly open: readonly string[] }>
const root = mkdtempSync(join(tmpdir(), "tsl-text-makers-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** Runs the finder over each program. */
async function find(programs: Readonly<Record<string, string>>, folder: string, moved: readonly MovedToAConstructor[] = []): Promise<{ readonly at: string; readonly names: readonly string[]; readonly found: Found }> {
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
    // As `module-init.ts` asks it: by what the source writes, never by a type.
    const stringKeys = (key: Node): readonly string[] | undefined => {
      const at = key as Node & { readonly text?: string; readonly expression?: Node }
      if (at.kind === SyntaxKind.AsExpression || at.kind === SyntaxKind.ParenthesizedExpression) return stringKeys(at.expression!)
      if (at.kind === SyntaxKind.StringLiteral) return [at.text!]
      if (at.kind === SyntaxKind.NumericLiteral) return []
      const symbol = at.kind === SyntaxKind.Identifier ? adapter.symbolAt(at) : undefined
      const { initializer } = ((symbol === undefined ? [] : adapter.declarationsOf(symbol))[0] ?? {}) as { readonly initializer?: Node }
      return initializer?.kind === SyntaxKind.NumericLiteral ? [] : undefined
    }
    const isGlobal = (name: Node): boolean => {
      if (name.getText() === "notSaid") throw new CheckerPanicError("getSymbolAtLocation")
      const symbol = name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? adapter.shorthandValueSymbol(name.parent) : adapter.symbolAt(name)
      const declared = symbol === undefined ? [] : adapter.declarationsOf(symbol)
      return declared.length === 0 || declared.some((at) => (at.getSourceFile() as SourceFile).isDeclarationFile)
    }
    const isOfLibrary = (name: Node): boolean => {
      const symbol = adapter.symbolAt(name)
      return name.getText() === "ofALaterLibrary" || (symbol !== undefined && adapter.declarationPaths(symbol).some(isEsLibraryPath))
    }
    const isFunction = (node: Node): boolean => {
      const type = adapter.typeAt(node)
      return type !== undefined && adapter.callSignatures(type).length + adapter.constructSignatures(type).length > 0
    }
    // The rows load data and modules of Node only. (Which file a name comes to is asked in `keys-that-a-caller-decides.test.ts`.)
    const isOfCode = (): boolean => true
    const { made, open } = TextMakers.find([file], { isOfCode, constantAt, stringKeys, isGlobal, isOfLibrary, isFunction, movedToAConstructor: new Set(moved) })
    const text = (node: Node): string => file.text.slice(node.pos, node.end).trim()
    return [name, { made: made.map(text), open: open.map(text) }]
  })))
  return { at, names, found }
}

/** Runs the finder and Node over each program: its places, and the texts that it made. */
async function both(programs: Readonly<Record<string, string>>, folder: string): Promise<{ readonly found: Found; readonly made: ReadonlyMap<string, readonly string[]> }> {
  const { at, names, found } = await find(programs, folder)
  // Node 22 has no `Promise.try`: there the rows run what the standard says of it (ECMA-262 §27.2.4.8).
  const script = `Promise.try ??= function (f, ...args) { return new this((resolve, reject) => { try { resolve(f(...args)) } catch (e) { reject(e) } }) }; const out = []; for (let i = 0; i < ${names.length}; i++) out.push((await import(${JSON.stringify(pathToFileURL(at).href)} + "/p" + i + ".ts")).all.map(String)); console.log(JSON.stringify(out))`
  const { stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", script], { maxBuffer: 1 << 28 })
  if (stdout === "") throw new Error(stderr)
  const texts = JSON.parse(stdout) as readonly (readonly string[])[]
  return { found, made: new Map(names.map((name, i) => [name, texts[i]!])) }
}

describe("the places that can make the word", () => {
  let result: Awaited<ReturnType<typeof both>>
  beforeAll(async () => { result = await both(Object.fromEntries(Object.entries(ROWS).map(([name, [code]]) => [name, code])), "rows-") }, 60_000)
  it.each(Object.entries(ROWS))("%s", (name, [, node, answer, place]) => {
    expect(result.made.get(name)!.some((text) => text.includes(WORD))).toBe(node)
    const { made, open } = result.found.get(name)!
    expect(made.length > 0 ? "made" : open.length > 0 ? "open" : "cannot", JSON.stringify({ made, open })).toBe(answer)
    if (place !== undefined) expect((answer === "made" ? made : open).some((text) => text.includes(place)), JSON.stringify({ made, open })).toBe(true)
  })
})

it("a file of data and a library of Node are found where Node cannot run the import", async () => {
  const programs: Readonly<Record<string, readonly [code: string, open: string]>> = {
    data: [`import d from "./d.json"; all.push(String(d))`, `"./d.json"`],
    old: [`import util = require("node:util"); all.push(util.format("%s%s", "con", "structor"))`, `"node:util"`],
    bytes: [`import * as w from "./w.wasm"; all.push(Object.keys(w)[0]!)`, `"./w.wasm"`],
    addon: [`import { createRequire } from "./x.node"; all.push(String(createRequire))`, `"./x.node"`],
    // `package.json` says what these are.
    named: [`import { inspect } from "#u"; all.push(inspect(1))`, `"#u"`],
    typed: [`import d from "./d" with { type: "json" }; all.push(d.w)`, `with { type: "json" }`],
    later: [`const d = await import("./d", { with: { type: "json" } }); all.push(d.default.w)`, `await import("./d", { with: { type: "json" } })`.slice(6)],
  }
  const { found } = await find(Object.fromEntries(Object.entries(programs).map(([name, [code]]) => [name, code])), "loaded-")
  for (const [name, [, open]] of Object.entries(programs)) expect([name, found.get(name)!.made, found.get(name)!.open[0]]).toEqual([name, [], open])
})

it("a class is found where the compiler can write its constructor", async () => {
  const programs = {
    field: `class F { readonly v = 1 }; void F`, private: `class F { #m(): void {} m(): void { this.#m() } }; void F`, accessor: `class F { accessor v = 1 }; void F`,
    decorator: `const d = (v: any, _c: any): any => v; class F { @d m(): void {} }; void F`, none: `class F { m(): void {} }; void F`,
  }
  const found = async (moved: readonly MovedToAConstructor[]): Promise<readonly string[]> => [...(await find(programs, "fields-", moved)).found].filter(([, { open }]) => open.some((text) => text.startsWith("class F"))).map(([name]) => name)
  expect(await found([])).toEqual([])
  expect(await found(["field"])).toEqual(["field", "accessor"])
  expect(await found(["private"])).toEqual(["private"])
  expect(await found(["decorator"])).toEqual(["decorator"])
})

it("the target and the options say for what the compiler writes a constructor", () => {
  const moved = (options: object): readonly MovedToAConstructor[] => [...movedToAConstructor({ getCompilerOptions: () => options })]
  expect(moved({})).toEqual(["field", "private", "decorator"])
  expect(moved({ target: 7, useDefineForClassFields: true })).toEqual(["field", "private", "decorator"])
  expect(moved({ target: 9 })).toEqual(["decorator"])
  expect(moved({ target: 9, useDefineForClassFields: false })).toEqual(["field", "decorator"])
  expect(moved({ target: 99 })).toEqual([])
  expect(moved({ target: 99, useDefineForClassFields: false })).toEqual(["field", "decorator"])
})

it("a form that nobody has looked at is open", () => {
  for (const kind of [SyntaxKind.JsxElement, SyntaxKind.JsxText, SyntaxKind.WithStatement, SyntaxKind.MetaProperty, SyntaxKind.CallExpression, SyntaxKind.Count]) expect(hasNoNewText(kind), SyntaxKind[kind]).toBe(false)
})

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
  // Forms that do not name the function that makes the text (the review of b0dde982f), in every second program.
  const [a, b] = [WORD.slice(0, cut), WORD.slice(cut)].map((part) => JSON.stringify(part))
  const key = (name: string): string => { const at = 1 + next(name.length - 1); return `(${JSON.stringify(name.slice(0, at))} + ${JSON.stringify(name.slice(at))})` }
  const strange: readonly (() => string)[] = [
    () => `([${text()}, ${text()}] as any)[${key("join")}]("")`,
    () => `([${text()}, ${text()}] as any)[Object.keys({ join: 1 })[0]!](${text()})`,
    () => `(${text()} as any)[${key("concat")}](${text()})`,
    () => `Reflect.apply(Reflect.get(Array.prototype, ${key("join")}), [${text()}, ${text()}], [""])`,
    () => `cutOut(${["String", "new String", "encodeURI", "String.prototype.trim.call", "Object.prototype.toLocaleString.call"][next(5)]}(K as any) + "")`,
    () => `cutOut(String([K]))`,
    () => `[{ __proto__: [${text()}] }, ${text()}].join("")`,
    () => `((Promise as any).try.call(function (ex: any) { ex(() => 1, (e: Error) => all.push(cutOut(e.message))) }, () => (K as any)()), ${text()})`,
    () => `cutOut(Symbol(K as any).description!)`,
    () => `(/(.*)/.exec(${text()}), RegExp.$1).repeat(2)`,
    () => `(/.*/.exec(${text()}), (RegExp as any)["$&"] + ${text()})`,
    () => `new URLSearchParams("a=" + ${a} + "&b=" + ${b}).toString().replace("&b=", "").slice(2)`,
    () => `new globalThis["URLSearchParams"]("a=%63onstructor").get("a")!`,
    () => `(JSON.parse('"' + JSON.stringify('"')[1] + 'u0063' + ${JSON.stringify(WORD.slice(1, 1 + next(10)))} + '"') as string)`,
    () => `((() => { try { return (K as any)() } catch (e) { return cutOut(String(e)) } })() as string)`,
  ]
  const isStrange = next(2) === 0
  const lines = [
    ...(isStrange ? [`class K { readonly v; constructor() { this.v = 1 } }`, `const cutOut = (s: string): string => { const i = s.indexOf("tructor(") - 3; return i < 0 ? s.slice(6, 17) : s.slice(i, i + 10) }`] : []),
    `const f = (x: string): string => { if (x.length > ${next(6)}) return ${JSON.stringify(pool[next(pool.length)])}; return ${["x", '`, ${x}`', '`${x} `', '" and "'][next(4)]} }`,
    `const g = (x: string): string => ${["x", "x.slice(1)", '`(${x})`', '""'][next(4)]}`,
  ]
  for (let i = 0; i < 7; i++) {
    const value = isStrange && next(3) === 0 ? strange[next(strange.length)]!() : forms[next(forms.length)]!()
    const name = `t${i}`
    lines.push(next(4) === 0 ? `let ${name}: string = ${value}; ${name} += ${text()}` : `const ${name}: string = ${value}`, `all.push(${name})`)
    names.push(name)
  }
  return lines.join("\n")
}

describe("programs that a generator writes", () => {
  it("make no word where no place is found", async () => {
    const next = below(Number(process.env.TSL_TEXT_SEED ?? 585))
    const programs = Object.fromEntries(Array.from({ length: Number(process.env.TSL_TEXT_PROGRAMS ?? 600) }, (_, i) => [String(i), programOf(next)]))
    const { found, made } = await both(programs, "generated-")
    const count = { made: 0, silent: 0 }
    for (const [name, code] of Object.entries(programs)) {
      const isMade = made.get(name)!.some((text) => text.includes(WORD))
      const { made: shown, open } = found.get(name)!
      const isFound = shown.length + open.length > 0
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

/** Harmless members that the script above does not run, and why each is harmless. */
const NOT_RUN: Readonly<Record<string, string>> = {
  ["__proto__"]: "it gives an object", arguments: "strict code throws there", caller: "strict code throws there",
  groups: "what `match` gives, which is run", index: "what `match` gives, which is run", indices: "what `match` gives, which is run",
}

describe("the functions of the library", () => {
  let result: { readonly found: readonly string[]; readonly tried: readonly string[] }
  beforeAll(() => {
    const { stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", LIBRARY])
    if (stdout === "") throw new Error(stderr)
    result = JSON.parse(stdout) as typeof result
  }, 120_000)

  it("that give the word where they are given none are not harmless", () => {
    // `parse` is that of `Date`: `JSON` has a row of its own among the globals.
    expect(result.found.filter((name) => HARMLESS_MEMBERS.has(name))).toEqual(["parse"])
    expect(result.found.filter((name) => GLOBALS.has(name))).toEqual([])
    expect(result.found.length).toBeGreaterThan(15)
  })
  it("that count as harmless have all been run with parts of the word", () => {
    // Node 22 cannot run what it does not have; Node 26 runs those.
    const lacked = "try" in Promise ? [] : NODE_22_LACKS.map((path) => path.split(".").at(-1)!)
    expect([...HARMLESS_MEMBERS].filter((name) => MEMBERS_OF_THE_REALM.has(name) && !result.tried.includes(name) && !lacked.includes(name)).sort()).toEqual(Object.keys(NOT_RUN).sort())
  })
  it("are known by name where the engine has them", () => {
    expect(["join", "catch", "stack", "getOwnPropertyNames", "$1", "lastMatch", "fromCharCode", "raw", "next"].filter((name) => !MEMBERS_OF_THE_REALM.has(name))).toEqual([])
    expect(["_tag", "constructor", "someName"].filter((name) => MEMBERS_OF_THE_REALM.has(name))).toEqual([])
  })
  it("are known by name too where only a newer engine has them, so that Node 22 and Node 26 give one answer; those of `Temporal` are names of a program (T-P6-830)", () => {
    expect(["toBase64", "fromHex", "escape", "getOrInsert", "try", "isError"].filter((name) => !MEMBERS_OF_THE_REALM.has(name))).toEqual([])
    expect(["Temporal", "year", "@@dispose"].filter((name) => MEMBERS_OF_THE_REALM.has(name))).toEqual([])
  })
})
