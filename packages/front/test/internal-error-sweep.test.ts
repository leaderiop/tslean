import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { programFlows, type TsirProgram, type TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import type { DeclarationOutcome } from "../src/extract.ts"
import { BUILTIN_FLOW_FACTS } from "@ts-lean/tsir/builtins"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-FLOW-15 (C01.11, D-02): `extractProgram` never throws `ts-lean internal error` on type-valid TypeScript.
 * The class found in the field was a call of a narrowed optional function local (`const g = gs[0]; g === undefined ? -1 : g(n, 1)`):
 * TSIR records the DECLARED type of a local (`Option<fn>`) and the flow walk required a `fn`. This sweep generates the
 * valid call shapes (callee kind x callee type x narrowing form x argument kind), extracts each through
 * `extractProgram`, and requires that it RETURNS, and that every cell ends as `extracted` or as a located refusal
 * whose code the table below names. A cell that cannot be written as type-valid TypeScript is listed with its reason,
 * never silently skipped. */

const REPO = resolve(import.meta.dirname, "../../..")
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

// ---------------------------------------------------------------------------
// The axes
// ---------------------------------------------------------------------------

interface ArgKind {
  readonly name: "number" | "record" | "array" | "lambda"
  /** The parameter type of the callee. */
  readonly param: string
  /** The argument expression (the function parameters `n`, `r`, `xs` are in scope). */
  readonly arg: string
}
const ARGS: readonly ArgKind[] = [
  { name: "number", param: "number", arg: "n" },
  { name: "record", param: "Rec", arg: "r" },
  { name: "array", param: "ReadonlyArray<number>", arg: "xs" },
  { name: "lambda", param: "(y: number) => number", arg: "(y: number) => y + 1" },
]

interface CalleeType {
  readonly name: string
  /** The declared callee type, for the callee signature `(x: P) => number`. */
  readonly text: (a: ArgKind) => string
  readonly undef: boolean
  readonly nul: boolean
}
const fnOf = (a: ArgKind): string => `(x: ${a.param}) => number`
const TYPES: readonly CalleeType[] = [
  { name: "fn", text: (a) => `(${fnOf(a)})`, undef: false, nul: false },
  { name: "fn|undefined", text: (a) => `(${fnOf(a)}) | undefined`, undef: true, nul: false },
  { name: "fn|null", text: (a) => `(${fnOf(a)}) | null`, undef: false, nul: true },
  { name: "fn|undefined|null", text: (a) => `(${fnOf(a)}) | undefined | null`, undef: true, nul: true },
  { name: "alias of fn", text: (a) => `Fn${a.name}`, undef: false, nul: false },
  { name: "alias of fn|undefined", text: (a) => `OptFn${a.name}`, undef: true, nul: false },
  { name: "union of fns", text: (a) => `(${fnOf(a)}) | ((x: ${a.param}) => 1)`, undef: false, nul: false },
  { name: "union of fns|undefined", text: (a) => `(${fnOf(a)}) | ((x: ${a.param}) => 1) | undefined`, undef: true, nul: false },
  { name: "generic T extends fn", text: () => "T", undef: false, nul: false },
]

interface Form {
  readonly name: string
  /** What the form removes from the callee type: undefined, null, or both (`"none"`: nothing, the direct call). */
  readonly removes: "undef" | "null" | "both" | "none"
  /** The statements; `c` is the callee expression, `k` the call, `d` a default callee of the argument kind. */
  /** The refusal the SHAPE of this form gets (loose equality, a callee that is no identifier), whatever the type. */
  readonly refusal?: string
  /** The refusal of this form where the callee has no nil in its type: `== null` is lowered as a test of the nils (T-P6-766). */
  readonly refusalOfNonNil?: string
  /** The callee is read as a VALUE (a test of it), not only called. */
  readonly readsValue?: boolean
  readonly body: (c: string, k: string, call: (callee: string) => string, d: string) => string
}
const FORMS: readonly Form[] = [
  { name: "direct", removes: "none", body: (_c, k) => `return ${k}` },
  { name: "=== undefined ternary", removes: "undef", body: (c, k) => `return ${c} === undefined ? -1 : ${k}` },
  { name: "!== undefined ternary", removes: "undef", body: (c, k) => `return ${c} !== undefined ? ${k} : -1` },
  { name: "=== null ternary", removes: "null", body: (c, k) => `return ${c} === null ? -1 : ${k}` },
  { name: "== null ternary", removes: "both", refusalOfNonNil: "TSL-E200", body: (c, k) => `return ${c} == null ? -1 : ${k}` },
  { name: "optional call ?.()", removes: "both", body: (_c, _k, call) => `return ${call("?.")} ?? -1` },
  { name: "?? default", removes: "both", refusal: "TSL-E213", body: (c, _k, call, d) => `return ${call(`(${c} ?? ${d})`)}` },
  { name: "truthiness ternary", removes: "both", readsValue: true, body: (c, k) => `return ${c} ? ${k} : -1` },
  { name: "typeof === function", removes: "both", readsValue: true, body: (c, k) => `return typeof ${c} === "function" ? ${k} : -1` },
  { name: "early return", removes: "undef", body: (c, k) => `if (${c} === undefined) return -1\n  return ${k}` },
  { name: "&&", removes: "both", readsValue: true, body: (c, k) => `return (${c} && ${k}) ?? -1` },
]

/** Does `form` leave a call that TypeScript accepts on `type`? (`generic` is a single `T extends fn`, never nullable.) */
const valid = (type: CalleeType, form: Form): boolean =>
  (!type.undef || form.removes === "undef" || form.removes === "both") && (!type.nul || form.removes === "null" || form.removes === "both")

interface Kind {
  readonly name: string
  /** The cell function's first parameter for callee type text `ct`; empty: the cell function takes none. */
  readonly sig: (ct: string) => string
  readonly prelude: (ct: string) => string
  /** The callee expression of argument kind `a`. */
  readonly callee: (a: ArgKind) => string
  /** The declaration of the callee itself adds `undefined` (an optional property: `exactOptionalPropertyTypes` keeps it distinct). */
  readonly declaresUndef?: boolean
  /** The refusal of the callee's declaration, which comes before any the expression gets (a destructuring was one until T-P6-19 lowered it). */
  readonly declarationRefusal?: string
  /** The callee type picks up `undefined` on the way in (an index read under `noUncheckedIndexedAccess`, `Map#get`, `find`). */
  readonly addsUndef: boolean
  /** Wraps the body (a for-of or a closure) for callee type text `ct`; default: the body itself. */
  readonly wrap?: (body: string, ct: string) => string
  /** A module-level declaration of the callee (a module constant), for callee type text `ct`. */
  readonly moduleDecl?: (ct: string, a: ArgKind, type: CalleeType) => string
  /** The module constant's initializer keeps its nullish arms (a conditional): the constant's type is the declared option. */
  readonly optionalInit?: boolean
  /** A reason a form cannot be written as type-valid TypeScript on this kind, or undefined. */
  readonly skip?: (form: Form) => string | undefined
  /** The refusal this callee SHAPE gets whatever the type (the lowering resolves a callee only when it is an identifier). */
  readonly refusal?: string
}
const same = (name: string) => (): string => name
const KINDS: readonly Kind[] = [
  { name: "parameter", sig: (ct) => `g: ${ct}`, prelude: () => "", callee: same("g"), addsUndef: false },
  { name: "local of an element read", sig: (ct) => `gs: ReadonlyArray<${ct}>`, prelude: () => "const g = gs[0]", callee: same("g"), addsUndef: true },
  { name: "local of a Map#get", sig: (ct) => `m: ReadonlyMap<string, ${ct}>`, prelude: () => `const g = m.get("k")`, callee: same("g"), addsUndef: true },
  { name: "local of Array#find", sig: (ct) => `gs: ReadonlyArray<${ct}>`, prelude: () => "const g = gs.find(() => n > 0)", callee: same("g"), addsUndef: true },
  { name: "local of a property read", sig: (ct) => `o: { readonly g: ${ct} }`, prelude: () => "const g = o.g", callee: same("g"), addsUndef: false },
  { name: "local of an optional property read", sig: (ct) => `o: { readonly g?: ${ct} }`, prelude: () => "const g = o.g", callee: same("g"), addsUndef: true, declaresUndef: true },
  { name: "local of a destructuring", sig: (ct) => `o: { readonly g: ${ct} }`, prelude: () => "const { g } = o", callee: same("g"), addsUndef: false },
  { name: "local of a call result", sig: (ct) => `mk: () => ${ct}`, prelude: () => "const g = mk()", callee: same("g"), addsUndef: false },
  { name: "reassigned let", sig: (ct) => `gs: ReadonlyArray<${ct}>`, prelude: () => "let g = gs[0]\n  g = gs[1]", callee: same("g"), addsUndef: true },
  {
    name: "local captured by a closure",
    sig: (ct) => `gs: ReadonlyArray<${ct}>`,
    prelude: () => "const g = gs[0]",
    callee: same("g"),
    addsUndef: true,
    wrap: (body) => `const h = (k: number): number => {\n    ${body}\n  }\n  return h(n)`,
  },
  {
    name: "for-of binding",
    sig: (ct) => `gs: ReadonlyArray<${ct}>`,
    prelude: () => "",
    callee: same("g"),
    addsUndef: false,
    wrap: (body) => `for (const g of gs) {\n    ${body}\n  }\n  return -2`,
  },
  {
    name: "lambda parameter",
    sig: (ct) => `g0: ${ct}`,
    prelude: () => "",
    callee: same("g"),
    addsUndef: false,
    wrap: (body, ct) => `const run = (g: ${ct}): number => {\n    ${body}\n  }\n  return run(g0)`,
  },
  {
    name: "module constant",
    sig: () => "",
    prelude: () => "",
    callee: (a) => `G${a.name}`,
    addsUndef: false,
    moduleDecl: (ct, a) => `const G${a.name}: ${ct} = (x: ${a.param}): number => 0`,
  },
  {
    name: "module constant with a conditional initializer",
    sig: () => "",
    prelude: () => "",
    callee: (a) => `G${a.name}`,
    addsUndef: false,
    optionalInit: true,
    moduleDecl: (ct, a, type) =>
      `const G${a.name}: ${ct} = FLAG ? (x: ${a.param}): number => 0 : ${type.undef && type.nul ? "(FLAG ? undefined : null)" : type.undef ? "undefined" : type.nul ? "null" : `(y: ${a.param}): number => 1`}`,
  },
  // A function-typed field as the callee is classified by its type (T-CHK-42): TSL-E214, not the unresolved TSL-E213.
  { name: "property (direct)", sig: (ct) => `o: { readonly g: ${ct} }`, prelude: () => "", callee: same("o.g"), addsUndef: false, refusal: "TSL-E214" },
  { name: "element read (direct)", sig: (ct) => `gs: ReadonlyArray<${ct}>`, prelude: () => "", callee: same("gs[0]"), addsUndef: true, refusal: "TSL-E213" },
  {
    name: "call result (direct)",
    sig: (ct) => `mk: () => ${ct}`,
    prelude: () => "",
    callee: same("mk()"),
    addsUndef: false,
    refusal: "TSL-E213",
    skip: (f) => (f.name === "direct" ? undefined : "a call result cannot be narrowed: TypeScript rejects the call of the possibly-nullish result (TS2722)"),
  },
]

/** The module constant keeps the declared type of its annotation, but TypeScript narrows it by the initializer. */
const narrowed = (kind: Kind): boolean => kind.moduleDecl !== undefined && kind.optionalInit !== true
const effectiveUndef = (kind: Kind, type: CalleeType): boolean => (type.undef || kind.addsUndef) && !narrowed(kind)
const effectiveNull = (kind: Kind, type: CalleeType): boolean => type.nul && !narrowed(kind)

/** Is `form` type-valid on (`kind`, `type`)? Reason when it is not. */
function invalid(kind: Kind, type: CalleeType, form: Form): string | undefined {
  const own = kind.skip?.(form)
  if (own !== undefined) return own
  if (type.name === "generic T extends fn" && kind.name !== "parameter") return "a type parameter `T extends fn` scopes only the cell function's own parameter"
  const undef = effectiveUndef(kind, type)
  const nul = effectiveNull(kind, type)
  const removesUndef = form.removes === "undef" || form.removes === "both"
  const removesNull = form.removes === "null" || form.removes === "both"
  if (undef && !removesUndef) return "the form leaves `undefined` in the callee type: TS2722 (cannot invoke a possibly-undefined value)"
  if (nul && !removesNull) return "the form leaves `null` in the callee type: TS18047 (possibly null)"
  return undefined
}

/** The callee kinds R-External admits a writable argument to (D-30). */
const ADMITTED: ReadonlySet<string> = new Set(["parameter", "local of a property read", "local of an optional property read", "local of a destructuring", "module constant with a conditional initializer"])

/** The refusal a valid cell ends in, or `extracted`. Every row is a located code of spec 008. */
function formOutcome(kind: Kind, type: CalleeType, written: Form, arg: ArgKind): string {
  const plain = narrowed(kind) || !(effectiveUndef(kind, type) || type.undef || effectiveNull(kind, type))
  // With both nils in its type the callee is read twice, which is done of a local or a field path only.
  const twice = kind.name === "element read (direct)" && effectiveUndef(kind, type) && effectiveNull(kind, type)
  const refusal = written.refusal ?? (plain || twice ? written.refusalOfNonNil : undefined)
  const { refusal: _shape, ...rest } = written
  const form: Form = refusal === undefined ? rest : { ...rest, refusal }
  // A module constant takes the type of its initializer (the checker narrows the annotation): always a plain `fn`.
  if (narrowed(kind)) return form.refusal === undefined ? "extracted" : `refused:${form.refusal}`
  // The constant itself is refused (the cell is not): a use of a refused declaration is TSL-E217. Its initializer's
  // `FLAG ? undefined : null` holds only the two nils, which no type maps; an optional call of the declared
  // `fn | undefined | null` is refused first at the call (TSL-E214, T-P6-56).
  if (kind.optionalInit === true && type.undef && type.nul && form.name === "optional call ?.()") return "refused:TSL-E214"
  if (kind.optionalInit === true && (type.name.startsWith("union of fns") || (type.undef && type.nul))) return form.refusal === undefined ? "refused:TSL-E217" : `refused:${form.refusal}`
  if (type.name.startsWith("union of fns")) return "refused:TSL-E103" // the callee type is a union of callables
  if (type.name === "generic T extends fn") return "refused:TSL-E122" // a generic declaration
  // A `fn | undefined | null` is the option whose `none` is `both` (T-P6-56), an optional property that also admits `null` too (T-P6-766).
  const bothNils = (type.undef || effectiveUndef(kind, type)) && effectiveNull(kind, type)
  if (kind.declarationRefusal !== undefined) return `refused:${kind.declarationRefusal}`
  if (form.refusal !== undefined) return `refused:${form.refusal}`
  if (kind.refusal !== undefined) return `refused:${kind.refusal}`
  // An optional call of a callee that may be either nil has no call emission (TSL-E214, T-P6-56).
  if (bothNils && form.name === "optional call ?.()") return "refused:TSL-E214"
  // R-External (T-P3-10, spec 007 §9): a callee whose body is not in the program (a local of an element read or of a call
  // result, a mutable local, a for-of or lambda binding) is refused when it is handed the parameter `r` or `xs` (a value it
  // could write, held by the caller); a number or a lambda is not. A function the cell's own caller supplies, as a
  // parameter or a field of one, is admitted under a reliance, and a choice of lambdas is known (D-30).
  if (ADMITTED.has(kind.name)) return "extracted"
  if (arg.name === "record" || arg.name === "array") return "refused:TSL-E309"
  return "extracted"
}

interface Cell {
  readonly name: string
  readonly kind: Kind
  readonly type: CalleeType
  readonly form: Form
  readonly arg: ArgKind
  readonly source: string
}

function cellSource(kind: Kind, type: CalleeType, form: Form, arg: ArgKind, name: string): string {
  const callee = kind.callee(arg)
  const call = (c: string): string => (c.endsWith("?.") ? `${callee}?.(${arg.arg})` : `${c}(${arg.arg})`)
  const dflt = `((x: ${arg.param}): number => 0)`
  const ct = type.text(arg)
  let body = form.body(callee, call(callee), call, dflt)
  if (kind.wrap !== undefined) body = kind.wrap(body, ct)
  const prelude = kind.prelude(ct)
  const generic = type.name === "generic T extends fn" ? `<T extends ${fnOf(arg)}>` : ""
  const first = kind.sig(ct)
  const params = [...(first === "" ? [] : [first]), "n: number", "r: Rec", "xs: ReadonlyArray<number>"].join(", ")
  return `export const ${name} = ${generic}(${params}): number => {\n${prelude === "" ? "" : `  ${prelude}\n`}  ${body}\n}\n`
}

const HEADER = [
  "export interface Rec { readonly n: number }",
  ...ARGS.flatMap((a) => [`type Fn${a.name} = ${fnOf(a)}`, `type OptFn${a.name} = Fn${a.name} | undefined`]),
].join("\n")

interface Group {
  readonly kind: Kind
  readonly type: CalleeType
  readonly cells: readonly Cell[]
  readonly skipped: readonly { readonly form: string; readonly arg: string; readonly reason: string }[]
}

const GROUPS: readonly Group[] = KINDS.flatMap((kind) =>
  TYPES.map((type): Group => {
    const cells: Cell[] = []
    const skipped: { form: string; arg: string; reason: string }[] = []
    for (const form of FORMS) {
      for (const arg of ARGS) {
        const reason = invalid(kind, type, form)
        if (reason !== undefined) skipped.push({ form: form.name, arg: arg.name, reason })
        else cells.push({ name: `c${FORMS.indexOf(form)}_${arg.name}`, kind, type, form, arg, source: cellSource(kind, type, form, arg, `c${FORMS.indexOf(form)}_${arg.name}`) })
      }
    }
    return { kind, type, cells, skipped }
  }),
)

interface Extracted {
  readonly outcomes: ReadonlyMap<string, string>
  readonly typeErrors: readonly string[]
}

async function extractSource(source: string): Promise<Extracted> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-sweep-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./**/*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  const typeErrors: string[] = []
  const { outcomes } = await extractProgram(join(dir, "tsconfig.json"), {
    repoRoot: dir,
    onLoaded: (project) => typeErrors.push(...project.errors.map((e) => `${e.code} line ${e.span.line}: ${e.message}`)),
  })
  return { outcomes: new Map(outcomes.map((o: DeclarationOutcome) => [o.decl.split("#")[1]!, `${o.status}${o.codes.length === 0 ? "" : `:${o.codes.join(",")}`}`])), typeErrors }
}

const group = (g: Group): string => [HEADER, "const FLAG: boolean = true", ...(g.kind.moduleDecl === undefined ? [] : ARGS.map((a) => g.kind.moduleDecl!(g.type.text(a), a, g.type))), ...g.cells.map((c) => c.source)].join("\n")

describe("the sweep has no empty cell (T-FLOW-15)", () => {
  it("every (callee kind, callee type, narrowing form, argument kind) cell is a pass, a located refusal or a listed skip with a reason", () => {
    const total = KINDS.length * TYPES.length * FORMS.length * ARGS.length
    expect(GROUPS.reduce((n, g) => n + g.cells.length + g.skipped.length, 0)).toBe(total)
    for (const g of GROUPS) for (const s of g.skipped) expect(s.reason).not.toBe("")
    expect(GROUPS.flatMap((g) => g.cells).length).toBeGreaterThan(1000)
  })
})

describe("the callees the flow walk still reports as an internal error are not type-valid TypeScript (T-FLOW-15)", () => {
  it("a call of a non-callable local or parameter is a checker error (TS2349, reported as TSL-E001 by the project load), and the call is an `any` value the lowering refuses", async () => {
    for (const source of [
      "export const f = (g: number): number => g(1)",
      "export const f = (g: number | undefined): number => (g === undefined ? 0 : g(1))",
      "export const f = (): number => { const g = 1; return g(2) }",
    ]) {
      const { typeErrors, outcomes } = await extractSource(source)
      expect(typeErrors.join("\n")).toMatch(/TS2349/)
      expect([...outcomes.values()]).toEqual(["refused:TSL-E100"])
    }
  })
})

describe("extractProgram never throws an internal error on a type-valid call (T-FLOW-15, C01.11)", () => {
  for (const g of GROUPS) {
    if (g.cells.length === 0) continue
    it(`${g.kind.name} / ${g.type.name}`, async () => {
      let result: Extracted
      try {
        result = await extractSource(group(g))
      } catch (error) {
        const message = String((error as Error).message)
        expect(message).not.toMatch(/ts-lean internal error/)
        throw error
      }
      // The generator writes type-valid TypeScript (ADR-EL-006): the checker found no error in it.
      expect(result.typeErrors).toEqual([])
      const mismatches = g.cells.flatMap((c) => {
        const want = formOutcome(g.kind, g.type, c.form, c.arg)
        const got = result.outcomes.get(c.name)
        return got === want ? [] : [`${c.form.name} / ${c.arg.name}: expected ${want}, got ${got}`]
      })
      expect(mismatches).toEqual([])
    }, 120_000)
  }
})

// ---------------------------------------------------------------------------
// The reviewer-reported shapes, at the interface: they extract AND the call's arguments land at the callee's parameters
// ---------------------------------------------------------------------------

const FIXTURE = "packages/front/test/fixtures/internal-error-sweep"

describe("a call of a narrowed optional function lands its arguments at the callee's parameters (T-FLOW-15)", () => {
  const nameOf = (program: TsirProgram, type: TsirType): string => {
    if (type.k !== "ref") return type.k
    return program.modules.flatMap((m) => m.types).find((d) => d.id === type.decl)?.name ?? "?"
  }

  it("extracts every function of the fixture (the narrowed callee is lowered, not refused)", async () => {
    const { outcomes } = await extractProgram(`${FIXTURE}/tsconfig.json`, { repoRoot: REPO })
    const status = Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${FIXTURE}/`)).map((o) => [o.decl.split("#")[1], `${o.status}${o.codes.join(",")}`]))
    expect(status).toEqual({
      CONSTANT: "extracted",
      ENABLED: "extracted",
      viaIndexNumber: "extracted",
      viaIndexRecord: "extracted",
      viaParameter: "extracted",
      viaNullable: "extracted",
      viaPropertyLocal: "extracted",
      viaMapGet: "extracted",
      viaForOf: "extracted",
      viaAlias: "extracted",
      viaModuleConstant: "extracted",
    })
  })

  it("types the parameter sites from the fn arm of the option: the record argument lands at Rec, the numbers at num", async () => {
    const { program } = await extractProgram(`${FIXTURE}/tsconfig.json`, { repoRoot: REPO })
    const flows = programFlows(program, BUILTIN_FLOW_FACTS)
    const landed = Object.fromEntries(
      program.modules
        .flatMap((m) => m.functions)
        .filter((f) => f.name.startsWith("via"))
        .map((f) => [f.name, (flows.get(f.id)?.sites ?? []).filter((s) => s.rule === "parameter").map((s) => nameOf(program, s.to))]),
    )
    expect(landed).toEqual({
      viaIndexNumber: ["num", "num"],
      viaIndexRecord: ["Rec", "num"],
      viaParameter: ["Rec"],
      viaNullable: ["Rec"],
      viaPropertyLocal: ["Rec"],
      viaMapGet: ["Rec"],
      viaForOf: ["Rec"],
      viaAlias: ["Rec"],
      viaModuleConstant: ["Rec"],
    })
  })
})
