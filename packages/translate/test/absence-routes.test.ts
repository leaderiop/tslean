import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { type Translation, translate } from "../src/translation.ts"
import { HEADER, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/value-printer.ts"

/** T-P6-425: every way found to bring a value that is `undefined` to a place whose type says `null`, or the reverse, each asked every
 * question a program can ask of an absence. A program is refused, or Lean gives Node's value (or says that the model has none). The
 * programs are generated: one function for each route and question, run for each number of `ARGS`. Without the rule 571 of the runs
 * give a wrong value. */

const recorded = recordings(import.meta.url)
const ARGS = [0, 1, 2, 3]
const FILE = "routes.ts"

const QUESTIONS: Readonly<Record<string, string>> = {
  eqn: "x === null",
  equ: "x === undefined",
  coal: "(x ?? \"d\") === \"d\"",
  coalu: "(x ?? undefined) === undefined",
  coaln: "(x ?? null) === null",
  ty: "typeof x === \"undefined\"",
  tyo: "typeof x === \"object\"",
  neqn: "x !== null",
  nequ: "x !== undefined",
}

/** Of these the value may have any type, so only what every type allows is asked. */
const PLAIN = ["eqn", "equ", "tyo"]

/** What the routes use. `mU` gives a text or `undefined`, `mN` a text or `null`. */
const NAMES = `const mU = (n: number): string | undefined => (n > 1 ? "s" : undefined)
const mN = (n: number): string | null => (n > 1 ? "s" : null)
const id = <T,>(x: T): T => x
const wr = <T,>(x: T): { readonly v: T } => ({ v: x })
const dfu = (x: string | undefined = undefined): string | undefined => x
const pN = (x: string | null): string | null => x
const pU = (x: string | undefined): string | undefined => x
interface FU { readonly f?: string }
interface FU2 { readonly f?: string | undefined }
interface FN { readonly f: string | null }
interface FR { readonly f: string | undefined }
const mkW = <T extends object>(x: T): T => ({ ...x, f: null })
const mkX = <T extends object>(x: T): T => ({ ...x, f: undefined })
const mkY = <T extends object>(x: T, y: string | null): T => ({ ...x, f: y })
const castT = <T,>(x: string | undefined | T): T => x as T
const castO = <T,>(x: string | undefined): T => x as T
const isN = (x: string | null | undefined): x is string | null => x !== "zz"
const isT = <T,>(x: T | undefined): x is T => true
`

/** A route: the statements before, and the value the questions are asked of. */
const ROUTES: Readonly<Record<string, readonly [before: string, value: string]>> = {
  cast: ["", "mU(n) as string | null"],
  castr: ["", "mN(n) as string | undefined"],
  uni: ["", "mU(n) as string | null | undefined as string | null"],
  unir: ["", "mN(n) as string | null | undefined as string | undefined"],
  tp: ["", "id<string | null>(mU(n) as string | null)"],
  tp2: ["", "castT<string | null>(mU(n))"],
  tp3: ["", "castO<string | null>(mU(n))"],
  tp4: ["", "castT<null>(mU(n))"],
  optf: ["const o: FU = n > 1 ? { f: \"s\" } : {};", "(o as FN).f"],
  optf2: ["const o: FU2 = { f: mU(n) };", "(o as FN).f"],
  optf3: ["const o: FU2 = { f: mU(n) }; const p = o as FN;", "p.f"],
  optf4: ["const o: FN = { f: mN(n) }; const p = o as FU;", "p.f"],
  optf5: ["const o: FN = { f: mN(n) }; const p = o as FR;", "p.f"],
  optf6: ["const o: FU = n > 1 ? { f: \"s\" } : {};", "o.f as string | null"],
  dflt: ["const g = (y: string | null = null): string | null => y;", "g(mU(n) as string | null)"],
  dflt2: ["const g = (y: string | null = null): string | null => y;", "g(mU(n) ?? undefined)"],
  dflt3: ["const g = (y: string | null = \"d\"): string | null => y;", "g(n > 1 ? null : undefined)"],
  dflt4: ["const g = (y?: string | null): string | null => y ?? null;", "g(mU(n))"],
  dflt5: ["", "dfu(mU(n)) as string | null"],
  ret: ["const g = (k: number): string | null => mU(k) as string | null;", "g(n)"],
  retf: ["const g = mU as (k: number) => string | null;", "g(n)"],
  retf2: ["const g = mN as (k: number) => string | undefined;", "g(n)"],
  le: ["const l = [mU(n)] as (string | null)[];", "l[0]!"],
  le2: ["const l = [mU(n)] as readonly (string | null)[];", "l.map((y) => y)[0]!"],
  lef: ["const l = [mU(n)] as readonly (string | null)[]; let r: string | null = \"q\"; for (const y of l) r = y;", "r"],
  ler: ["const l = [mN(n)] as readonly (string | undefined)[]; let r: string | undefined = \"q\"; for (const y of l) r = y;", "r"],
  leidx: ["const l: readonly string[] = n > 1 ? [\"s\"] : [];", "l[0] as string | null"],
  leidx2: ["const l: readonly (string | null)[] = [mN(n)];", "l[0] as string | undefined"],
  tup: ["const t = [mU(n), 1] as readonly [string | null, number];", "t[0]"],
  tupr: ["const t: readonly [string | null, number] = [mN(n), 1];", "(t as readonly [string | undefined, number])[0]"],
  tupd: ["const [y] = [mU(n), 1] as readonly [string | null, number];", "y"],
  mapg: ["const m: ReadonlyMap<string, string> = new Map(n > 1 ? [[\"k\", \"s\"]] : []);", "m.get(\"k\") as string | null"],
  mapv: ["const m: ReadonlyMap<string, string | undefined> = new Map([[\"k\", mU(n)]]); const w = m as ReadonlyMap<string, string | null>; let r: string | null = \"q\"; for (const y of w.values()) r = y;", "r"],
  gen: ["", "wr<string | null>(mU(n) as string | null).v"],
  gen2: ["", "(wr(mU(n)) as { readonly v: string | null }).v"],
  gen3: ["", "mkW<FU>({ f: \"s\" }).f"],
  gen4: ["", "mkX<FN>({ f: \"s\" }).f"],
  gen5: ["", "mkY<FU>({}, mN(n)).f"],
  gen6: ["", "mkY<FR>({ f: \"s\" }, mN(n)).f"],
  sat: ["", "(mU(n) satisfies string | undefined) as string | null"],
  satr: ["", "(mN(n) satisfies string | null) as string | undefined"],
  nn: ["const y: string | null | undefined = n > 2 ? \"s\" : n > 1 ? null : undefined; const z: string | null = y as string | null;", "z"],
  nn2: ["", "mU(n)! as string | null"],
  nn3: ["const y: string | null = mN(n)!;", "y"],
  nn4: ["const y = { f: mU(n)! as string | null };", "y.f"],
  litu: ["", "(undefined as string | undefined) as string | null"],
  litn: ["", "(null as string | null) as string | undefined"],
  cond: ["const y = (n > 1 ? \"s\" : undefined) as string | null;", "y"],
  or: ["const y = (mU(n) || undefined) as string | null;", "y"],
  and: ["const a = mU(n); const y = (a && a) as string | null;", "y"],
  pred: ["const y: string | null | undefined = n > 2 ? \"s\" : n > 1 ? null : undefined; if (!isN(y)) return false;", "y"],
  predT: ["const y: string | undefined = mU(n); if (!isT<string>(y)) return false; const z: string | null = y;", "z"],
  fnp: ["const g = pN as (y: string | undefined) => string | null;", "g(mU(n))"],
  fnp2: ["const g = (h: (y: string | undefined) => string | null): string | null => h(mU(n));", "g(pN as (y: string | undefined) => string | null)"],
  flat: ["const l = [[mU(n)]] as readonly (readonly (string | null)[])[]; let r: string | null = \"q\"; for (const y of l.flat()) r = y;", "r"],
  void: ["const g = (): void => {}; const y = g() as undefined as string | undefined;", "y"],
  rec: ["const m: Readonly<Record<string, string>> = n > 1 ? { k: \"s\" } : {};", "m[\"k\"] as string | null"],
  arr: ["const y = [\"s\", \"t\"].find((e) => e === (n > 1 ? \"s\" : \"x\")) as string | null;", "y"],
  spr: ["const o = { f: mU(n) } as FN; const p = { ...o };", "p.f"],
  num: ["const k: number | undefined = n > 1 ? 1 : undefined; const z = k as number | null;", "z === 1 ? \"s\" : z as null"],
}

/** What the routes of {@link DEEPER} use: types that admit both absences, or have one below the other. */
const DEEPER_NAMES = `interface O1 { readonly f?: string | null }
interface O2 { readonly f?: string }
interface O3 { readonly f: string | null }
interface O4 { readonly f: string | undefined }
interface O5 { readonly f: string | null | undefined }
interface O6 { readonly f?: string | undefined }
interface O7 { readonly f?: null }
interface O8 { readonly f?: number | null }
const st = (n: number): string | null | undefined => (n > 2 ? "s" : n > 1 ? null : undefined)
const sN = (n: number): string | null => (n > 1 ? null : "s")
const sU = (n: number): string | undefined => (n > 1 ? undefined : "s")
const o1 = (n: number): O1 => (n > 2 ? { f: "s" } : n > 1 ? { f: null } : {})
const put = <T extends object>(x: T, f: string | null | undefined): T => ({ ...x, f })
const putN = <T extends object>(x: T): T => ({ ...x, f: null })
const orN = <T,>(x: T, y: T | null): T | null => (x === undefined ? null : y)
interface Tr { readonly v: string | undefined; readonly k?: Tr }
interface TrN { readonly v: string | null; readonly k?: TrN }
const tr = (n: number): Tr => ({ v: "s", k: { v: sU(n) } })
`

const DEEPER: Readonly<Record<string, readonly [before: string, value: string]>> = {
  d_o12: ["", "(o1(n) as O2).f"],
  d_o13: ["", "(o1(n) as O3).f"],
  d_o14: ["", "(o1(n) as O4).f"],
  d_o15: ["", "(o1(n) as O5).f"],
  d_o16: ["", "(o1(n) as O6).f"],
  d_o17: ["", "(o1(n) as O7).f"],
  d_o53: ["const o: O5 = { f: st(n) };", "(o as O3).f"],
  d_o54: ["const o: O5 = { f: st(n) };", "(o as O4).f"],
  d_putA: ["", "put<O1>({}, st(n)).f"],
  d_putB: ["", "put<O2>({}, st(n)).f"],
  d_putC: ["", "put<O3>({ f: \"q\" }, st(n)).f"],
  d_putD: ["", "put<O5>({ f: \"q\" }, st(n)).f"],
  d_putE: ["", "putN<O1>({}).f"],
  d_putF: ["", "putN<O5>({ f: \"q\" }).f"],
  d_lst: ["const l: readonly (string | null)[] = [sN(n)];", "(l as readonly (string | undefined)[])[0]"],
  d_lst2: ["const l: readonly (string | null | undefined)[] = [st(n)];", "(l as readonly (string | null)[])[0]"],
  d_lst3: ["const l: readonly (string | null)[] = [sN(n)];", "(l as readonly string[])[0]"],
  d_lst4: ["const l: readonly (string | undefined)[] = [sU(n)];", "(l as readonly string[])[0]"],
  d_lst5: ["const l: readonly (string | undefined)[] = [sU(n)];", "(l as readonly (string | null)[]).find((y) => y !== \"z\")"],
  d_mp: ["const m: ReadonlyMap<string, string | null> = new Map([[\"k\", sN(n)]]);", "(m as ReadonlyMap<string, string>).get(\"k\")"],
  d_mp2: ["const m: ReadonlyMap<string, string | null | undefined> = new Map([[\"k\", st(n)]]);", "(m as ReadonlyMap<string, string | null>).get(\"k\")"],
  d_mp3: ["const m: ReadonlyMap<string, string | null> = new Map([[\"k\", sN(n)]]);", "(m as ReadonlyMap<string, string | undefined>).get(\"k\")"],
  d_rc: ["const m: Readonly<Record<string, string | null>> = { k: sN(n) };", "(m as Readonly<Record<string, string | undefined>>)[\"k\"]"],
  d_orc: ["const o: { readonly a?: O5 } = { a: { f: st(n) } };", "(o as { readonly a?: O4 }).a!.f"],
  d_orn: ["const o: { readonly a: O5 } | null = n > 9 ? null : { a: { f: st(n) } };", "(o as { readonly a: O4 } | null)!.a.f"],
  d_cN: ["", "(sN(n) as string)"],
  d_cU: ["", "(sU(n) as string)"],
  d_cS: ["", "(st(n) as string)"],
  d_cSn: ["", "(st(n) as string | number | null)"],
  d_nn1: ["", "sN(n)!"],
  d_nn2: ["", "st(n)!"],
  d_co1: ["const y = sN(n) ?? (sU(n) as string | null);", "y"],
  d_co2: ["const y: string | null = (sU(n) ?? null) as string | null;", "y"],
  d_co3: ["const y = (sU(n) || sN(n)) as string | null;", "y"],
  d_co4: ["const y = (sU(n) && sN(n)) as string | null;", "y"],
  d_co5: ["const y = (sU(n) ?? sU(n)) as string | null;", "y"],
  d_co6: ["const z: O5 = { f: st(n) }; const y = (z.f || sU(n)) as string | undefined;", "y"],
  d_co7: ["const y = ((sU(n) as string | null) ?? null);", "y"],
  d_co8: ["const o = { f: sN(n) }; const y = (o.f ?? undefined) as string | undefined;", "y"],
  d_el: ["const l = [sU(n) ?? sN(n)] as (string | undefined)[];", "l[0]"],
  d_tr: ["", "(tr(n) as TrN).k!.v"],
  d_or1: ["", "orN<string | undefined>(sU(n), \"s\")"],
  d_or2: ["", "orN<string | null | undefined>(st(n), sN(n))"],
  d_asg: ["let y: string | null = \"q\"; y = sU(n) as string | null;", "y"],
  d_asg2: ["let y: string | null | undefined = \"q\"; y = st(n); const z = y as string | null;", "z"],
  d_cl: ["class C { f: string | null = null; } const c = new C(); c.f = sU(n) as string | null;", "c.f"],
  d_cb: ["const y = [1].map(() => sU(n)) as (string | null)[];", "y[0]"],
  d_rd: ["const y = [1].reduce<string | null>((a) => (a === \"q\" ? (sU(n) as string | null) : a), \"q\");", "y"],
  d_cat: ["let y: string | null = \"q\"; try { throw new Error(\"a\") } catch { y = sU(n) as string | null }", "y"],
  d_dst: ["const { f } = o1(n) as O3;", "f"],
  d_dst2: ["const { f = null } = o1(n) as O1;", "f"],
  d_dst3: ["const [f] = [sN(n)] as [string | undefined];", "f"],
  d_sw: ["const y = (n > 5 ? sU(n) : sN(n)) as string | null;", "y"],
}

/** Questions of another form: the presence of a key, and a value known when the module loads. */
const OTHERS = `type UA = { readonly a: number } | { readonly f: string }
export function in1(n: number): boolean { const o = { a: n, f: mN(n) } as { readonly a: number; readonly f?: string }; const u: UA = o; return "f" in u }
export function in2(n: number): boolean { const o: { readonly a: number; readonly f: string | null } = { a: n, f: mN(n) }; const u = o as { readonly a: number; readonly f?: string } as UA; return "f" in u }
export function in3(n: number): boolean { const u: UA = mkY<{ readonly a: number; readonly f?: string }>({ a: n }, mN(n)); return "f" in u }
const c0: string | undefined = undefined
export function castc(n: number): boolean { void n;  return (c0 as string | null) === null }
`

const program = (name: string, [before, value]: readonly [string, string], question: string): string =>
  `export function ${name}_${question}(n: number): boolean { ${before} const x = ${value}; return ${QUESTIONS[question]!} }`

const SOURCE = [
  NAMES,
  ...Object.entries(ROUTES).flatMap(([name, route]) => Object.keys(QUESTIONS).map((question) => program(name, route, question))),
  DEEPER_NAMES,
  ...Object.entries(DEEPER).flatMap(([name, route]) => PLAIN.map((question) => program(name, route, question))),
  OTHERS,
].join("\n")

type Functions = Readonly<Record<string, (n: number) => boolean>>

let functions: Functions
let module: TsirModule
let translation: Translation

beforeAll(async () => {
  const root = mkdtempSync(join(tmpdir(), "absence-routes-"))
  try {
    const compilerOptions = { target: "es2022", module: "nodenext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, types: [] }
    writeFileSync(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions, files: [FILE] }))
    writeFileSync(join(root, "package.json"), JSON.stringify({ type: "module" }))
    writeFileSync(join(root, FILE), SOURCE)
    functions = (await import(/* @vite-ignore */ pathToFileURL(join(root, FILE)).href)) as Functions
    const { program } = await recorded(join(root, "tsconfig.json"), { root })
    module = program.modules[0]!
    translation = translate(program.modules)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

/** The functions both the front end and the translator accept, with what each gives in Node for each number of `ARGS`. */
const accepted = (): readonly { readonly name: string; readonly ref: string; readonly node: readonly boolean[] }[] =>
  Object.entries(functions).flatMap(([name, f]) => {
    const d = translation.declarations.get(`v:${FILE}#${name}`)
    return d?.status === "emitted" ? [{ name, ref: d.lean, node: ARGS.map((n) => f(n)) }] : []
  })

/** Prints the runs in which Lean gives another value, or throws. A fault that the model declares is no value. */
const compared = (name: string, ref: string, node: readonly boolean[]): string =>
  `#eval IO.println (" ".intercalate ("ran" :: [${ARGS.map((n, i) => `("${name}(${n})", match (show TsLean.JsResult TsLean.TslValue Bool from ${ref} ${numberTerm(n)}).run with | some (.ok v) => v == ${node[i]!} | some (.error (.thrown _)) => false | _ => true)`).join(", ")}].filterMap fun r => if r.2 then none else some ("WRONG " ++ r.1)))`

const wrongIn = (output: string): readonly string[] => [...output.matchAll(/WRONG (\S+)/g)].map((m) => m[1]!)

describe("a value that is one absence at a place that says the other", () => {
  it("is refused, or Lean gives Node's value", async () => {
    const runs = accepted()
    const text = [HEADER([module]), ...moduleText(module), ...runs.map((r) => compared(r.name, r.ref, r.node))].join("\n")
    const { status, output } = await lean(`${text}\n`, { name: "AbsenceRoutes" })
    expect(wrongIn(output)).toEqual([])
    expect(status, output).toBe(0)
    expect(output.match(/\bran\b/g)).toHaveLength(runs.length)
  }, 600_000)

  it("a run that differs is found", async () => {
    const { name, ref, node } = accepted().find((r) => r.node.includes(true))!
    const text = [HEADER([module]), ...moduleText(module), compared(name, ref, node.map((value) => !value))].join("\n")
    expect(wrongIn((await lean(`${text}\n`, { name: "AbsenceRoutesWrong" })).output)).toHaveLength(ARGS.length)
  }, 600_000)

  it("the routes that convert the absence are run, with both answers", () => {
    const runs = accepted()
    expect(runs.length).toBeGreaterThan(100)
    expect(new Set(runs.flatMap((r) => r.node))).toEqual(new Set([true, false]))
  })
})
