import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { CheckerPanicError, type Node } from "../src/tsapi.ts"
import { encodeTypeInstance, planMonomorphization, planMonomorphizationSafe, type MonoPlan, type PlanMonomorphizationInputs } from "../src/mono.ts"
import { withProject } from "../src/project.ts"
import { collectTypeDecls, createTypeMapContext, mapType, type TypeMapContext } from "../src/types.ts"

/** T-P2-148: in-process tests for the monomorphization planner (`packages/front/src/mono.ts`). Each assertion names an
 * observable outcome: the exact instance key of a type argument (the T-P0-05 naming rules, T-P6-28's escaping), and, for
 * the `mutation-mono` fixture planned with the mapper the lowering gives the planner, the instances, refusals and reasons
 * the planner gives each generic. No process is spawned (the checker runs in-process). */

const num: TsirType = { k: "num" }
const str: TsirType = { k: "str" }

describe("encodeTypeInstance: the exact key of every type form", () => {
  it.each([
    [num, "num"],
    [{ k: "bigint" }, "bigint"],
    [str, "str"],
    [{ k: "bool" }, "bool"],
    [{ k: "undef" }, "undef"],
    [{ k: "null" }, "null"],
    [{ k: "void" }, "void"],
    [{ k: "lit", value: "a" }, 'lit("a")'],
    [{ k: "lit", value: 3 }, "lit(3)"],
    [{ k: "lit", value: false }, "lit(false)"],
    [{ k: "ref", decl: "t:m.ts#R" }, "ref(t:m.ts%23R)"],
    [{ k: "array", elem: num, readonly: false }, "arr(num)"],
    [{ k: "array", elem: str, readonly: true }, "roarr(str)"],
    [{ k: "tuple", elems: [num, str], readonly: false }, "tup(num,str)"],
    [{ k: "tuple", elems: [], readonly: true }, "rotup()"],
    [{ k: "option", some: num, none: "null" }, "opt(num,null)"],
    [{ k: "map", key: str, value: num }, "map(str,num)"],
    [{ k: "set", elem: num }, "set(num)"],
    [{ k: "fn", params: [num, str], result: num, throws: null }, "fn(num,str);num"],
    [{ k: "fn", params: [num], result: num, throws: str }, "fn(num;str);num"],
    [{ k: "fn", params: [num], result: num, throws: null, rest: true }, "fnr(num);num"],
    [{ k: "lib", model: "lib:es/Date#Date", args: [] }, "lib(lib:es/Date%23Date)"],
    [{ k: "lib", model: "pkg:effect/Effect#Effect", args: [num, str] }, "lib(pkg:effect/Effect%23Effect;num,str)"],
    [{ k: "opaque", origin: { k: "local", module: "m.ts", name: "C" } }, "opaque(local;m.ts;C)"],
    [{ k: "opaque", origin: { k: "package", pkg: "p", module: "q", export: "E" } }, "opaque(package;p;q;E)"],
    [{ k: "opaque", origin: { k: "lib", name: "Date" } }, "opaque(lib;Date)"],
  ] as readonly (readonly [TsirType, string])[])("%j encodes as %s", (type, key) => {
    expect(encodeTypeInstance(type)).toBe(key)
  })

  it("every key delimiter and `%` in a free string is percent-encoded with two upper-case hex digits", () => {
    expect(encodeTypeInstance({ k: "lit", value: "%#(),;x" })).toBe('lit("%25%23%28%29%2C%3Bx")')
    expect(encodeTypeInstance({ k: "opaque", origin: { k: "local", module: "a(b).ts", name: "x,y" } })).toBe("opaque(local;a%28b%29.ts;x%2Cy)")
    expect(encodeTypeInstance({ k: "opaque", origin: { k: "package", pkg: "p;q", module: "m#", export: "%" } })).toBe("opaque(package;p%3Bq;m%23;%25)")
    expect(encodeTypeInstance({ k: "opaque", origin: { k: "lib", name: "a;b" } })).toBe("opaque(lib;a%3Bb)")
  })

  it("nested forms encode their parts recursively", () => {
    const inner: TsirType = { k: "option", some: { k: "array", elem: { k: "lit", value: "q" }, readonly: true }, none: "both" }
    expect(encodeTypeInstance({ k: "map", key: inner, value: { k: "set", elem: { k: "tuple", elems: [inner], readonly: false } } })).toBe(
      'map(opt(roarr(lit("q")),both),set(tup(opt(roarr(lit("q")),both))))',
    )
    expect(encodeTypeInstance({ k: "fn", params: [], result: { k: "fn", params: [str], result: num, throws: null }, throws: { k: "undef" } })).toBe("fn(;undef);fn(str);num")
  })
})

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/mutation-mono"
const INPUT = `${DIR}/input.ts`
const OTHER = `${DIR}/other.ts`

/** The plan, read back by declaration name: what each generic was given (instances, refusal, why no tuple resolved). */
interface PlanView {
  readonly instances: ReadonlyMap<string, readonly { name: string; id: string; bindings: Record<string, TsirType>; under: readonly string[] }[]>
  readonly refusals: ReadonlyMap<string, string>
  readonly unresolved: ReadonlyMap<string, string>
  readonly genericDeclIds: readonly string[]
  readonly calls: readonly string[]
}

type Planner = (inputs: PlanMonomorphizationInputs) => MonoPlan

/** Plans the fixture with the mapper `lower/module.ts` gives the planner (one type context per file, the type bindings in force
 * for the mapping only), under `cap`. */
function planFixture(cap: number, planner: Planner = planMonomorphization, adapterOf: (a: PlanMonomorphizationInputs["adapter"]) => PlanMonomorphizationInputs["adapter"] = (a) => a): PlanView {
  return withProject({ repoRoot: root, tsconfig: `${DIR}/tsconfig.json` }, (project) => {
    const contexts = new Map<unknown, TypeMapContext>()
    const plan = planner({
      adapter: adapterOf(project.adapter),
      sourceFiles: project.sourceFiles,
      cap,
      relOf: (file) => file.fileName.slice(root.length + 1),
      mapArg: (file, type, at, bindings) => {
        let types = contexts.get(file)
        if (types === undefined) {
          types = createTypeMapContext({ adapter: project.adapter, sourceFile: file, sourceFiles: project.sourceFiles, repoRoot: root })
          collectTypeDecls(types, [file])
          contexts.set(file, types)
        }
        const outer = types.typeBindings
        if (bindings !== undefined) types.typeBindings = bindings
        try {
          const mapped = mapType(types, type, at, 0)
          return "code" in mapped ? null : mapped
        } finally {
          types.typeBindings = outer
        }
      },
    })
    const nameOf = (node: Node): string => {
      const own = (node as unknown as { name?: { text?: string } }).name?.text
      if (own !== undefined) return own
      const parent = project.adapter.parentOf(node) as unknown as { name?: { text?: string } } | undefined
      return parent?.name?.text ?? "?"
    }
    const byName = <V, W>(map: ReadonlyMap<Node, V>, f: (v: V) => W): Map<string, W> => new Map([...map].map(([node, v]) => [nameOf(node), f(v)]))
    return {
      instances: byName(plan.instancesByDecl, (list) =>
        list.map((instance) => ({
          name: instance.name,
          id: instance.id,
          bindings: Object.fromEntries([...instance.bindings].map(([k, b]) => [k, b.encoded])),
          under: [...instance.bindings].filter(([, b]) => b.under !== undefined).map(([k]) => k),
        })),
      ),
      refusals: byName(plan.refusalsByDecl, (r) => r),
      unresolved: byName(plan.unresolvedByDecl, (r) => r),
      genericDeclIds: [...plan.genericDeclIds].sort(),
      calls: [...plan.instanceByCall.values()].map((instance) => instance.id).sort(),
    }
  })
}

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const id = (file: string, name: string): string => `v:${file}#${name}`

/** Planned on first use inside a test, never while the suite is collected: work done at collection time is covered by no
 * test, so a mutation run would count every planner line it reaches as static and re-run it against the whole suite. */
const lazily = <A,>(compute: () => A): (() => A) => {
  let value: { readonly v: A } | undefined
  return () => (value ??= { v: compute() }).v
}

describe("planMonomorphization over the mutation-mono fixture", () => {
  const cappedPlan = lazily(() => planFixture(2))
  const roomyPlan = lazily(() => planFixture(3))

  it("instances are sorted by name, carry the id `v:<rel>#<base>__<key>`, and bind each type parameter", () => {
    const roomy = roomyPlan()
    expect(roomy.instances.get("srt")).toEqual([
      { name: "srt__bool", id: id(INPUT, "srt__bool"), bindings: { T: BOOL }, under: [] },
      { name: "srt__num", id: id(INPUT, "srt__num"), bindings: { T: NUM }, under: [] },
      { name: "srt__str", id: id(INPUT, "srt__str"), bindings: { T: STR }, under: [] },
    ])
    expect(roomy.instances.get("wide")?.map((i) => i.name)).toEqual(["wide__bool", "wide__num", "wide__str"])
  })

  it("more distinct tuples than the cap refuses the generic, naming both counts; exactly the cap does not", () => {
    const capped = cappedPlan()
    const roomy = roomyPlan()
    expect(capped.refusals.get("srt")).toBe("instance cap exceeded: 3 distinct type-argument tuples > 2")
    expect(capped.refusals.get("wide")).toBe("instance cap exceeded: 3 distinct type-argument tuples > 2")
    expect(capped.instances.has("srt")).toBe(false)
    expect(capped.genericDeclIds).not.toContain(id(INPUT, "srt"))
    expect(roomy.refusals.has("srt")).toBe(false)
    expect(roomy.refusals.has("wide")).toBe(false)
    expect(roomy.genericDeclIds).toContain(id(INPUT, "wide"))
  })

  it("a refused generic still resolves its call sites to the planned instance ids (the lowering refuses those callers)", () => {
    const capped = cappedPlan()
    expect(capped.calls).toEqual(expect.arrayContaining([id(INPUT, "wide__num"), id(INPUT, "wide__str"), id(INPUT, "wide__bool")]))
  })

  it("an arrow and a function expression bound to a const are generics named by the const", () => {
    const roomy = roomyPlan()
    expect(roomy.instances.get("arw")).toEqual([{ name: "arw__num", id: id(INPUT, "arw__num"), bindings: { T: NUM }, under: [] }])
    expect(roomy.instances.get("fex")).toEqual([{ name: "fex__num", id: id(INPUT, "fex__num"), bindings: { T: NUM }, under: [] }])
  })

  it("an imported generic is instantiated in its own module, through the import alias", () => {
    const roomy = roomyPlan()
    expect(roomy.instances.get("imp")).toEqual([{ name: "imp__str", id: id(OTHER, "imp__str"), bindings: { T: STR }, under: [] }])
    expect(roomy.genericDeclIds).toContain(id(OTHER, "imp"))
    expect(roomy.calls).toContain(id(OTHER, "imp__str"))
  })

  it("the generic declaration ids are exactly those of the generics with instances", () => {
    const roomy = roomyPlan()
    expect(roomy.genericDeclIds).toEqual(
      ["arw", "dflt", "fex", "pair", "srt", "th", "two", "wide"].map((name) => id(INPUT, name)).concat([id(OTHER, "imp")]).sort(),
    )
  })

  it("a self-call whose tuple names the type parameter is polymorphic recursion; the same call from a nested function is not", () => {
    const roomy = roomyPlan()
    expect(roomy.refusals.get("poly")).toBe("polymorphic recursion: the self-call still contains type parameters, so the instance chain is unbounded")
    expect(roomy.unresolved.get("poly")).toBe("a type argument is not inferable or does not map to a verified type")
    expect(roomy.refusals.has("outer")).toBe(false)
    expect(roomy.unresolved.get("outer")).toBe("a type argument is not inferable or does not map to a verified type")
    expect(roomy.instances.has("poly")).toBe(false)
    expect(roomy.instances.has("outer")).toBe(false)
  })

  it("an instance named like a class, an enum or a pattern binding of the module refuses the generic, naming the clash", () => {
    const roomy = roomyPlan()
    for (const [generic, instance] of [
      ["cl", "cl__str"],
      ["en", "en__num"],
      ["ds", "ds__bool"],
    ] as const) {
      expect(roomy.refusals.get(generic)).toBe(
        `its instance ${instance} would take the id ${id(INPUT, instance)}, the id of a declaration of this module of that name: rename that declaration`,
      )
      expect(roomy.instances.has(generic)).toBe(false)
      expect(roomy.calls).not.toContain(id(INPUT, instance))
    }
  })

  it("an explicit prefix of the type arguments leaves the rest to their defaults; a default naming an earlier parameter is its binding", () => {
    const roomy = roomyPlan()
    expect(roomy.instances.get("two")).toEqual([{ name: "two__num_str", id: id(INPUT, "two__num_str"), bindings: { T: NUM, U: STR }, under: ["U"] }])
    expect(roomy.instances.get("dflt")).toEqual([
      { name: "dflt__num_arr(num)", id: id(INPUT, "dflt__num_arr(num)"), bindings: { T: NUM, U: { k: "array", elem: NUM, readonly: false } }, under: ["U"] },
    ])
  })

  it("a parameter with no candidate and no default names itself; nothing is instantiated", () => {
    const roomy = roomyPlan()
    expect(roomy.unresolved.get("nothing")).toBe("type parameter T has no inference candidate and no default")
    expect(roomy.instances.has("nothing")).toBe(false)
    expect(roomy.refusals.has("nothing")).toBe(false)
  })

  it("a literal argument merges into the primitive candidate; a `this` parameter is not paired with an argument", () => {
    const roomy = roomyPlan()
    expect(roomy.instances.get("pair")).toEqual([{ name: "pair__num", id: id(INPUT, "pair__num"), bindings: { T: NUM }, under: [] }])
    expect(roomy.instances.get("th")).toEqual([{ name: "th__str", id: id(INPUT, "th__str"), bindings: { T: STR }, under: [] }])
  })

  it("only generics are planned: the wrappers and the clashing declarations get no entry", () => {
    const roomy = roomyPlan()
    const named = new Set([...roomy.instances.keys(), ...roomy.refusals.keys(), ...roomy.unresolved.keys()])
    expect([...named].sort()).toEqual(["arw", "cl", "dflt", "ds", "en", "fex", "imp", "nothing", "outer", "pair", "poly", "srt", "th", "two", "wide"])
  })
})

describe("planMonomorphizationSafe", () => {
  it("returns the full plan when no panic occurs", () => {
    expect(planFixture(3, planMonomorphizationSafe)).toEqual(planFixture(3))
  })

  it("a checker panic during collection degrades to an empty plan; any other error is thrown", () => {
    const failing = (error: () => Error) => (adapter: PlanMonomorphizationInputs["adapter"]) =>
      new Proxy(adapter, {
        get(target, property, receiver) {
          if (property === "symbolAt") return () => { throw error() }
          return Reflect.get(target, property, receiver)
        },
      })
    const empty = planFixture(3, planMonomorphizationSafe, failing(() => new CheckerPanicError("injected")))
    expect(empty).toEqual({ instances: new Map(), refusals: new Map(), unresolved: new Map(), genericDeclIds: [], calls: [] })
    expect(() => planFixture(3, planMonomorphizationSafe, failing(() => new TypeError("defect")))).toThrow(TypeError)
  })
})
