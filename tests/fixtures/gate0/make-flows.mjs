/** Writes tests/fixtures/gate0/programs3/f*.ts: each way in which a value flows into a wider type (FLOWS), for each mismatch that TypeScript allows (KINDS). Closed
 * functions: no caller, no cast. `node tests/fixtures/gate0/make-flows.mjs` */
import fs from "node:fs"
import path from "node:path"
const out = path.join(import.meta.dirname, "programs3")
// S: type of the value, V: the value, T: the wider type, O: another value of T, SINK: body of `snk(o: T): string`, PRE: declarations
const KINDS = {
  list: { S: "readonly number[]", V: "[1]", T: "Sized", O: "{ length: 5 }", PRE: "interface Sized { readonly length: number }", SINK: "return String(Array.isArray(o))" },
  fn: { S: "(a: number) => number", V: "(a: number): number => a", T: "Sized", O: "{ length: 5 }", PRE: "interface Sized { readonly length: number }", SINK: "return typeof o" },
  text: { S: "string", V: '"ab"', T: "Sized", O: "{ length: 5 }", PRE: "interface Sized { readonly length: number }", SINK: "return typeof o" },
  objlist: { S: "readonly number[]", V: "[1]", T: "object", O: "{}", PRE: "", SINK: "return String(Array.isArray(o))" },
  unk: { S: "Sm", V: "{ b: 1, a: 2 }", T: "unknown", O: "1", PRE: "interface Sm { readonly a: number; readonly b: number }", SINK: 'return typeof o === "object" && o !== null ? Object.keys(o).join() : "-"' },
  unkwide: { S: "Sm", V: "wide()", T: "unknown", O: "1", PRE: "interface Sm { readonly a: number }\nconst wide = (): Sm => { const r = { b: 1, a: 2 }; return r }", SINK: 'return typeof o === "object" && o !== null ? Object.keys(o).join() : "-"' },
  unkundef: { S: "Sm", V: "{ a: undefined }", T: "unknown", O: "1", PRE: "interface Sm { readonly a?: number | undefined }", SINK: 'return typeof o === "object" && o !== null ? String(Object.hasOwn(o, "a")) : "-"' },
  wide: { S: "Bg", V: '{ a: 1, b: "x" }', T: "Sm", O: "{ a: 2 }", PRE: "interface Sm { readonly a: number }\ninterface Bg { readonly a: number; readonly b: string }", SINK: "return JSON.stringify(o)" },
  hidden: { S: "Sm", V: "raw()", T: "Op", O: "{ a: 2 }", PRE: 'interface Sm { readonly a: number }\ninterface Op { readonly a: number; readonly b?: number }\nconst raw = (): Sm => { const r = { a: 1, b: "x" }; return r }', SINK: "return typeof o.b" },
  wideopt: { S: "Bg", V: '{ a: 1, c: "x" }', T: "Op", O: "{ a: 2 }", PRE: "interface Bg { readonly a: number; readonly c: string }\ninterface Op { readonly a: number; readonly b?: number }", SINK: 'return typeof o.b + String(o.b === undefined)' },
  undefkey: { S: "Un", V: "{ a: 0, b: undefined }", T: "U", O: "{ a: 2 }", PRE: "interface Un { readonly a: number; readonly b: undefined }\ntype U = { readonly a: number } | { readonly b: string }", SINK: 'return String("b" in o)' },
  hidkey: { S: "Sm", V: "raw()", T: "U", O: "{ a: 2 }", PRE: 'interface Sm { readonly a: number }\ntype U = { readonly a: number } | { readonly b: string }\nconst raw = (): Sm => { const r = { a: 1, b: "x" }; return r }', SINK: 'return String("b" in o)' },
  voids: { S: "() => number", V: "(): number => 5", T: "() => void", O: "(): void => {}", PRE: "", SINK: "const r: unknown = o(); return typeof r" },
  arity: { S: "(a: number, b?: number) => number", V: "(a: number, b?: number): number => a + (b ?? 0)", T: "(a: number) => number", O: "(a: number): number => a", PRE: "", SINK: "const r = [5, 5].map(o); return String(r[1])" },
  order: { S: "Ba", V: "{ b: 1, a: 2 }", T: "Ab", O: "{ a: 2, b: 3 }", PRE: "interface Ab { readonly a: number; readonly b: number }\ninterface Ba { readonly b: number; readonly a: number }", SINK: "return Object.keys(o).join()" },
  tag: { S: "Tg", V: 'mk("Q")', T: "Un", O: '{ t: "B" }', PRE: 'interface Tg { readonly t: "A"; readonly v: number }\ntype Un = { readonly t: "A"; readonly v: number } | { readonly t: "B" }\ninterface Mk { go(t: string): Tg }\nconst of = (t: "A"): Tg => ({ t, v: 1 })\nconst mk = (t: string): Tg => { const m: Mk = { go: of }; const g = m.go; return g(t) }', SINK: "return o.t" },
  tuple: { S: "readonly [number, number]", V: "[1, 2]", T: "readonly number[]", O: "[1]", PRE: "", SINK: "return String(o.length) + String(o[1]) + String(o[5])" },
  nums: { S: "1 | 2", V: "1", T: "number | undefined", O: "undefined", PRE: "", SINK: "return typeof o + String(o === undefined)" },
  lits: { S: '"a" | "b"', V: '"a"', T: "string | number", O: "1", PRE: "", SINK: "return typeof o" },
  cls: { S: "C", V: "new C(1)", T: "Sm", O: "{ a: 2 }", PRE: "interface Sm { readonly a: number }\nclass C { readonly a: number; readonly z = 1; constructor(a: number) { this.a = a } }", SINK: "return JSON.stringify(o)" },
  optget: { S: "Bg", V: '{ a: 1, b: undefined }', T: "Op", O: "{ a: 2 }", PRE: "interface Bg { readonly a: number; readonly b: undefined }\ninterface Op { readonly a: number; readonly b?: number | undefined }", SINK: 'return JSON.stringify({ c: 0, ...o }) + String(Object.hasOwn(o, "b"))' },
}
const FLOWS = {
  init: "const o: T = v; return snk(o)",
  assign: "let o: T = O; o = v; return snk(o)",
  arg: "return snk(v)",
  ret: "const g = (): T => v; return snk(g())",
  retvar: "const g0 = (): S => v; const g: () => T = g0; return snk(g())",
  contra: "const f: (x: S) => string = snk; return f(v)",
  mapbare: "return [v].map(snk)[0] ?? \"none\"",
  maparrow: "return [v].map((x) => snk(x))[0] ?? \"none\"",
  elem: "const l: readonly T[] = [v]; const x = l[0]; return x === undefined ? \"none\" : snk(x)",
  elem2: "const l: readonly (T)[] = [O, v]; let r = \"\"; for (const x of l) r = snk(x); return r",
  listvar: "const l0: readonly (S)[] = [v]; const l: readonly (T)[] = l0; let r = \"\"; for (const x of l) r = snk(x); return r",
  listcopy: "const l0: readonly (S)[] = [v]; const l: readonly (T)[] = [...l0]; let r = \"\"; for (const x of l) r = snk(x); return r",
  push: "const l: (T)[] = []; l.push(v); let r = \"\"; for (const x of l) r = snk(x); return r",
  field: "const h: { readonly f: T } = { f: v }; return snk(h.f)",
  fieldvar: "const h0 = { f: v }; const h: { readonly f: T } = h0; return snk(h.f)",
  fieldspread: "const h0 = { f: v }; const h: { readonly f: T; readonly g: number } = { ...h0, g: 1 }; return snk(h.f)",
  destr: "const h0 = { f: v }; const { f }: { readonly f: T } = h0; return snk(f)",
  mapval: "const m: ReadonlyMap<string, T> = new Map<string, T>([[\"k\", v]]); const x = m.get(\"k\"); return x === undefined ? \"none\" : snk(x)",
  mapvar: "const m0: ReadonlyMap<string, S> = new Map<string, S>([[\"k\", v]]); const m: ReadonlyMap<string, T> = m0; const x = m.get(\"k\"); return x === undefined ? \"none\" : snk(x)",
  cond: "return snk(b ? v : O)",
  condvar: "const o: T = b ? O : v; return snk(o)",
  nullish: "const u: (S) | undefined = b ? v : undefined; return snk(u ?? O)",
  generic: "return snk(id<T>(v))",
  generic2: "return snk(id(v))",
  constraint: "return via(v)",
  dflt: "const d = (o: T = v): string => snk(o); return d()",
  reduce: "return snk([1].reduce<T>((a) => a, v))",
  tuple: "const t: readonly [T, number] = [v, 1]; return snk(t[0])",
  dict: "const d: Readonly<Record<string, T>> = { k: v }; const x = d[\"k\"]; return x === undefined ? \"none\" : snk(x)",
  find: "const l: readonly (T)[] = [v]; const x = l.find(() => true); return x === undefined ? \"none\" : snk(x)",
  mapto: "return [1].map((): T => v).map((x) => snk(x))[0] ?? \"none\"",
  filter: "return [v].filter((): boolean => true).map((x) => snk(x))[0] ?? \"none\"",
  rest: "const f = (...os: readonly (T)[]): string => { let r = \"\"; for (const x of os) r = snk(x); return r }; return f(v)",
  variant: "const w: W = b ? { k: \"a\", f: v } : { k: \"b\" }; return w.k === \"a\" ? snk(w.f) : \"b\"",
  optfield: "const h: { readonly f?: T } = { f: v }; const x = h.f; return x === undefined ? \"none\" : snk(x)",
  sat: "const o = v satisfies T; return snk(o)",
  module: "return snk(HELD)",
  nested: "const h: { readonly p: { readonly l: readonly (T)[] } } = { p: { l: [v] } }; let r = \"\"; for (const x of h.p.l) r = snk(x); return r",
  flat: "const l: readonly (T)[] = [0].flatMap(() => [v]); let r = \"\"; for (const x of l) r = snk(x); return r",
  trycatch: "let o: T = O; try { o = v } finally { b }; return snk(o)",
  loopvar: "let o: T = O; for (let i = 0; i < 2; i++) { if (i === 1) o = v } return snk(o)",
}
const withS = (text, k) => text.replace(/\bS\b/g, "From").replace(/\bT\b/g, "To").replace(/\bO\b/g, () => (k.O.startsWith("(") ? `(${k.O})` : k.O))
for (const f of fs.readdirSync(out)) if (/^f.*\.ts$/.test(f)) fs.rmSync(path.join(out, f))
let n = 0
for (const [name, k] of Object.entries(KINDS)) {
  const lines = [`// flows of ${k.S} into ${k.T}`, k.PRE, `type From = ${k.S}`, `type To = ${k.T}`, `const snk = (o: ${k.T}): string => { ${k.SINK} }`, "const id = <X>(x: X): X => x", `function via<X extends ${k.T.includes("=>") ? `(${k.T})` : k.T}>(x: X): string { return snk(x) }`, withS(`type W = { readonly k: "a"; readonly f: T } | { readonly k: "b" }`, k)]
  for (const [flow, body] of Object.entries(FLOWS)) {
    if (flow === "module") lines.push(withS(`const HELD0: S = `, k) + k.V, withS(`const HELD: T = HELD0`, k))
    const usesB = /\bb\b(?! in)/.test(body.replace(/"b"/g, ""))
    lines.push(`export function ${flow}(${usesB ? "b: boolean" : ""}): string { ${withS(/\bv\b/.test(body) ? `const v: S = ` : "", k)}${/\bv\b/.test(body) ? `${k.V}; ` : ""}${withS(body, k)} }`.replace("finally { b }", 'finally { if (b) log("") }'))
  }
  if (lines.some((l) => l.includes("log("))) lines.splice(3, 0, "const log = (s: string): string => s")
  n++
  fs.writeFileSync(path.join(out, `f${String(n).padStart(2, "0")}-${name}.ts`), lines.filter((l) => l !== "").join("\n") + "\n")
}
