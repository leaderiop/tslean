import { afterAll, describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { CheckerPanicError, type Node } from "../src/tsapi.ts"
import { encodeTypeInstance, planMonomorphization, planMonomorphizationSafe, type MonoPlan, type PlanMonomorphizationInputs } from "../src/mono.ts"
import { withProject } from "../src/project.ts"
import { collectTypeDecls, createTypeMapContext, mapType, type TypeMapContext } from "../src/types.ts"
import { closeKeptChecker, onKeptCheckerSync } from "./support/kept-checker.ts"

afterAll(closeKeptChecker)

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
const UNIFY = `${DIR}/unify.ts`
const CONTEXT = `${DIR}/context.ts`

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
  return onKeptCheckerSync(() => withProject({ repoRoot: root, tsconfig: `${DIR}/tsconfig.json` }, (project) => {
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
  }))
}

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const id = (file: string, name: string): string => `v:${file}#${name}`

/* Each test plans the fixture itself (about 0.1 s). Planning at collection time is covered by no test, so a mutation run would
 * count every planner line it reaches as static; a plan cached across tests is covered only by the first test that computes
 * it, so a mutant would run against that test alone and the assertions of the others would never see it. */
describe("planMonomorphization over the mutation-mono fixture", () => {
  const cappedPlan = (): PlanView => planFixture(2)
  const roomyPlan = (): PlanView => planFixture(3)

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
      ["arw", "dflt", "fex", "pair", "srt", "th", "two", "wide"]
        .map((name) => id(INPUT, name))
        .concat(
          ["caller"].map((name) => id(INPUT, name)),
          [id(OTHER, "imp")],
          ["arrOr", "d16", "either", "rec"].map((name) => id(UNIFY, name)),
          ["dz", "ga", "gb", "gn", "gt"].map((name) => id(CONTEXT, name)),
        )
        .sort(),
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
    expect([...named].sort()).toEqual([
      "arrOr", "arw", "caller", "cl", "cr", "d16", "d17", "dflt", "ds", "dz", "either", "en", "fex", "ga", "gb", "gn", "gt", "imp", "nothing",
      "outer", "outerDecl", "outerExpr", "pair", "poly", "rec", "srt", "th", "two", "wide",
    ])
  })
})

describe("planner scope and first-reason rules", () => {
  it("non-generic callees (a function declaration, an arrow, a variable with no initializer) get no instance and no entry", () => {
    const plan = planFixture(3)
    for (const name of ["plain", "plainArrow", "later"]) {
      expect(plan.instances.has(name), name).toBe(false)
      expect(plan.unresolved.has(name), name).toBe(false)
    }
    expect(plan.calls.filter((call) => call.includes("#plain"))).toEqual([])
  })

  it("an unresolvable call from another generic's body is not polymorphic recursion of the callee", () => {
    const plan = planFixture(3)
    expect(plan.refusals.has("nothing")).toBe(false)
    expect(plan.instances.get("caller")?.map((i) => i.name)).toEqual(["caller__num"])
  })

  it("self-calls from a nested function declaration or function expression are no recursion refusal", () => {
    const plan = planFixture(3)
    for (const name of ["outerDecl", "outerExpr"]) {
      expect(plan.refusals.has(name), name).toBe(false)
      expect(plan.unresolved.get(name), name).toBe("a type argument is not inferable or does not map to a verified type")
    }
  })

  it("a polymorphically recursive generic gets no instance even when an outside call resolves a tuple", () => {
    const plan = planFixture(3)
    expect(plan.instances.has("poly")).toBe(false)
    expect(plan.genericDeclIds).not.toContain(id(INPUT, "poly"))
    expect(plan.calls).toContain(id(INPUT, "poly__num"))
  })

  it("of two clashing instances of one generic, the refusal names the first call's", () => {
    expect(planFixture(3).refusals.get("cl")).toContain("its instance cl__str would take the id")
  })
})

describe("a default checked against the call's context (returnTypeAgrees)", () => {
  it("a literal the context gives agrees with the default's primitive, at top level and below it", () => {
    const plan = planFixture(3)
    expect(plan.instances.get("gn")).toEqual([{ name: "gn__num", id: id(CONTEXT, "gn__num"), bindings: { T: NUM }, under: [] }])
    expect(plan.instances.get("ga")).toEqual([{ name: "ga__num", id: id(CONTEXT, "ga__num"), bindings: { T: NUM }, under: [] }])
    expect(plan.instances.get("gt")).toEqual([{ name: "gt__str", id: id(CONTEXT, "gt__str"), bindings: { T: STR }, under: [] }])
    expect(plan.instances.get("gb")).toEqual([{ name: "gb__bool", id: id(CONTEXT, "gb__bool"), bindings: { T: BOOL }, under: [] }])
  })

  it("a context that names another type refuses the default, naming the defaulted parameter", () => {
    const plan = planFixture(3)
    expect(plan.instances.has("cr")).toBe(false)
    expect(plan.unresolved.get("cr")).toBe(
      "the type of this call under the defaults of T is not the type TypeScript gave it (TypeScript inferred the parameter from the call's context)",
    )
  })

  it("a default that names no earlier parameter is mapped with no substitution", () => {
    expect(planFixture(3).instances.get("dz")).toEqual([{ name: "dz__str", id: id(CONTEXT, "dz__str"), bindings: { T: STR }, under: [] }])
  })
})

describe("structural unification (unifyAgainst) over the fixture's unify.ts", () => {
  it("a type parameter nested 16 type arguments deep is bound; one level more exceeds the walk's depth bound and no tuple resolves", () => {
    const plan = planFixture(3)
    expect(plan.instances.get("d16")).toEqual([{ name: "d16__num", id: id(UNIFY, "d16__num"), bindings: { T: NUM }, under: [] }])
    expect(plan.instances.has("d17")).toBe(false)
    expect(plan.unresolved.get("d17")).toBe("a type argument is not inferable or does not map to a verified type")
    expect(plan.refusals.has("d17")).toBe(false)
  })

  it("a record formal binds its type parameter through the property of the same name", () => {
    expect(planFixture(3).instances.get("rec")).toEqual([{ name: "rec__bool", id: id(UNIFY, "rec__bool"), bindings: { T: BOOL }, under: [] }])
  })

  it("a union formal binds through the member that names the parameter (`T[] | undefined`, `T | readonly T[]`)", () => {
    const plan = planFixture(3)
    expect(plan.instances.get("arrOr")).toEqual([{ name: "arrOr__str", id: id(UNIFY, "arrOr__str"), bindings: { T: STR }, under: [] }])
    expect(plan.instances.get("either")).toEqual([{ name: "either__num", id: id(UNIFY, "either__num"), bindings: { T: NUM }, under: [] }])
  })
})

describe("candidate merging (mergeCandidates), through a mapper that keeps the arguments' literal types", () => {
  /** Plans `pair` (`<T>(a: T, b: T)`, called `pair(n, 0)`) with the mapper answering each argument node by its text. */
  const planPair = (answers: Record<string, TsirType | null>): PlanView =>
    onKeptCheckerSync(() => withProject({ repoRoot: root, tsconfig: `${DIR}/tsconfig.json` }, (project) => {
      const plan = planMonomorphization({
        adapter: project.adapter,
        sourceFiles: project.sourceFiles.filter((file) => file.fileName.endsWith("/input.ts")),
        cap: 3,
        relOf: (file) => file.fileName.slice(root.length + 1),
        mapArg: (_file, _type, at) => {
          const text = project.adapter.nodeText(at)
          return text in answers ? answers[text]! : { k: "num" }
        },
      })
      const pair = [...plan.instancesByDecl].find(([node]) => (node as unknown as { name?: { text?: string } }).name?.text === "pair")
      const unresolved = [...plan.unresolvedByDecl].find(([node]) => (node as unknown as { name?: { text?: string } }).name?.text === "pair")
      return {
        instances: new Map(pair === undefined ? [] : [["pair", pair[1].map((i) => ({ name: i.name, id: i.id, bindings: Object.fromEntries([...i.bindings].map(([k, b]) => [k, b.encoded])), under: [] }))]]),
        refusals: new Map(),
        unresolved: new Map(unresolved === undefined ? [] : [["pair", unresolved[1]]]),
        genericDeclIds: [],
        calls: [],
      }
    }))

  it("a literal candidate merges into the primitive candidate it widens to, and the primitive is the binding", () => {
    const plan = planPair({ n: NUM, "0": { k: "lit", value: 0 } })
    expect(plan.instances.get("pair")?.map((i) => [i.name, i.bindings])).toEqual([["pair__num", { T: NUM }]])
  })

  it("the primitive is kept whichever argument brings it", () => {
    const plan = planPair({ n: { k: "lit", value: 7 }, "0": NUM })
    expect(plan.instances.get("pair")?.map((i) => [i.name, i.bindings])).toEqual([["pair__num", { T: NUM }]])
  })

  it("equal literal candidates are one candidate: the literal is the binding", () => {
    const plan = planPair({ n: { k: "lit", value: 0 }, "0": { k: "lit", value: 0 } })
    expect(plan.instances.get("pair")?.map((i) => [i.name, i.bindings])).toEqual([["pair__lit(0)", { T: { k: "lit", value: 0 } }]])
  })

  it("distinct literals alone, or candidates that widen to different primitives, resolve no tuple", () => {
    for (const answers of [
      { n: { k: "lit", value: 1 }, "0": { k: "lit", value: 0 } },
      { n: { k: "lit", value: "a" }, "0": { k: "lit", value: 0 } },
      { n: STR, "0": { k: "lit", value: 0 } },
      { n: STR, "0": NUM },
      { n: { k: "lit", value: true }, "0": NUM },
    ] as const) {
      const plan = planPair(answers as Record<string, TsirType>)
      expect(plan.instances.has("pair"), JSON.stringify(answers)).toBe(false)
      expect(plan.unresolved.get("pair")).toBe("a type argument is not inferable or does not map to a verified type")
    }
  })

  it("a boolean literal widens to bool and merges with a bool candidate", () => {
    const plan = planPair({ n: BOOL, "0": { k: "lit", value: false } })
    expect(plan.instances.get("pair")?.map((i) => [i.name, i.bindings])).toEqual([["pair__bool", { T: BOOL }]])
  })

  it("a string literal widens to str and merges with a str candidate", () => {
    const plan = planPair({ n: { k: "lit", value: "s" }, "0": STR })
    expect(plan.instances.get("pair")?.map((i) => [i.name, i.bindings])).toEqual([["pair__str", { T: STR }]])
  })

  it("an argument the mapper cannot map resolves no tuple", () => {
    const plan = planPair({ n: null, "0": NUM })
    expect(plan.instances.has("pair")).toBe(false)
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
