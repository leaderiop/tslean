import { describe, expect, it } from "vitest"
import { TsirType, toCanonicalJson } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { encodeTypeInstance, instanceKey } from "../src/mono.ts"

/** T-P6-442: two types have one instance name only if they are one type. `Record<string, V>` and `Map<string, V>` had one, so
 * `un<T>(x: T): unknown` had the body of whichever was called last, and `"a" in un(map())` was proved true. */

/** What a node of the schema of a type may be, read from the schema: a field added to a type tomorrow is generated here. */
interface Ast {
  readonly _tag: string
  readonly thunk?: () => Ast
  readonly types?: readonly Ast[]
  readonly literal?: unknown
  readonly propertySignatures?: readonly { readonly name: string; readonly type: Ast }[]
  readonly elements?: readonly Ast[]
  readonly rest?: readonly Ast[]
  readonly context?: { readonly isOptional: boolean }
  readonly annotations?: { readonly title?: string }
}

/** Texts that a name could mix up: delimiters of the encoding, its escape, two that differ in the place of a cut. */
const TEXTS = ["", "a", "a_b", "a,b", "a;b", "a)", "(a", "%", "%23", "#", "1", "true", "\"", "\\", "\ud800"]
const DECLARED: Readonly<Record<string, readonly string[]>> = {
  "TSIR type id": ["t:a.ts#X", "t:a.ts#X_", "t:a,b.ts#X", "t:a.ts#X),ref(t:b.ts", "t:a.ts%23X#Y"].filter((id) => id.split("#").length === 2),
  "TSIR library model id": ["pkg:effect/Effect#Effect", "pkg:effect/Effect#Effect;num", "lib:es/Error#Error"],
  "repository-relative path": ["a.ts", "b.ts", "a(b).ts"],
}
const DEPTH = 3

/** The value that the choices of `tape` make at a node: the tape decides everything, so two tapes that differ in one choice give two
 * types that differ in one place, or one type. */
function valueAt(node: Ast, next: (count: number) => number, depth: number): unknown {
  switch (node._tag) {
    case "Suspend":
      return valueAt(node.thunk!(), next, depth + 1)
    case "Union": {
      const plain = depth <= DEPTH ? node.types! : node.types!.filter((type) => !holdsType(type))
      return valueAt(plain[next(plain.length)]!, next, depth)
    }
    case "Literal":
      return node.literal
    case "Null":
      return null
    case "Boolean":
      return next(2) === 1
    case "Number":
      return [0, 1, -1, 0.5][next(4)]
    case "String":
      return TEXTS[next(TEXTS.length)]
    case "Declaration": {
      const texts = DECLARED[node.annotations?.title ?? ""]
      if (texts === undefined) throw new Error(`no text for ${node.annotations?.title}`)
      return texts[next(texts.length)]
    }
    case "Arrays":
      if (node.elements!.length > 0 || node.rest!.length !== 1) throw new Error("a tuple in the schema of a type")
      return Array.from({ length: next(3) }, () => valueAt(node.rest![0]!, next, depth))
    case "Objects": {
      const out: Record<string, unknown> = {}
      for (const { name, type } of node.propertySignatures!) if (type.context?.isOptional !== true || next(2) === 1) out[name] = valueAt(type, next, depth)
      return out
    }
    default:
      throw new Error(`no value for a schema node ${node._tag}`)
  }
}

const holdsType = (node: Ast): boolean =>
  node._tag === "Suspend" || [...(node.types ?? []), ...(node.elements ?? []), ...(node.rest ?? []), ...(node.propertySignatures ?? []).map((p) => p.type)].some(holdsType)

/** A pseudo-random sequence of choices (mulberry32): the same types on every run. */
function sequence(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (t ^ (t >>> 14)) >>> 0
  }
}

/** A list of one or two type arguments, and the lists that differ from it in one choice each. */
function neighbours(seed: number): readonly (readonly TsirType[])[] {
  const random = sequence(seed)
  const made = (change: number): { readonly types: readonly TsirType[]; readonly choices: number } => {
    const own = sequence(seed + 1)
    let at = -1
    const next = (count: number): number => (own() + (++at === change ? 1 + (random() % Math.max(1, count - 1)) : 0)) % count
    const ast = (TsirType as unknown as { readonly ast: Ast }).ast
    const types = Array.from({ length: 1 + (seed % 2) }, () => valueAt(ast, next, 0) as TsirType)
    return { types, choices: at + 1 }
  }
  const base = made(-1)
  return [base.types, ...Array.from({ length: base.choices }, (_, i) => made(i).types)]
}

describe("the name of an instance", () => {
  it("is one for one type and another for another, for types generated from the schema and their neighbours", () => {
    const named = new Map<string, string>()
    const kinds = new Set<string>()
    let pairs = 0
    for (let seed = 0; seed < 3000; seed++) {
      const [base, ...others] = neighbours(seed)
      for (const types of [base!, ...others]) {
        const key = `${types.length} ${instanceKey(types)}`
        const text = toCanonicalJson(types)
        expect(named.get(key) ?? text, key).toBe(text)
        named.set(key, text)
        expect(key).not.toContain("#")
        expect(instanceKey(structuredClone(types))).toBe(instanceKey(types))
        for (const type of types) kinds.add(type.k)
        if (text !== toCanonicalJson(base!)) pairs++
      }
    }
    // Each type of the schema was met, and each pair of a type and a neighbour was two names.
    expect(new Set([...named.values()]).size).toBe(named.size)
    const members = ((TsirType as unknown as { readonly ast: Ast }).ast.thunk!().types!).map((type) => type.propertySignatures!.find((p) => p.name === "k")!.type.literal)
    expect([...kinds].sort()).toEqual([...members].sort())
    expect(pairs).toBeGreaterThan(10000)
  })

  it("writes 0 and -0 alike: the one difference left out, since no text of the TSIR has it", () => {
    expect(encodeTypeInstance({ k: "lit", value: -0 })).toBe(encodeTypeInstance({ k: "lit", value: 0 }))
    expect(toCanonicalJson({ k: "lit", value: -0 })).toBe(toCanonicalJson({ k: "lit", value: 0 }))
  })
})

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const REL = "packages/front/test/fixtures/instance-names/input.ts"

describe("which instance a use gets", () => {
  it("a dictionary and a Map are two instances and two records; a generic of a namespace is not the module's own of that name", async () => {
    const { program, outcomes } = await extractTypeValid(REL.replace("input.ts", "tsconfig.json"), { repoRoot: REPO })
    const module = program.modules.find((m) => m.path === REL)!
    const refused = outcomes.filter((o) => o.status === "refused").map((o) => [o.decl.split("#")[1], ...o.codes])
    expect(refused).toEqual([["Inner", "TSL-E242"], ["ofInner", "TSL-E213"]])
    const callees = (name: string): readonly string[] => [...JSON.stringify(module.functions.find((f) => f.name === name)!.body).matchAll(/"callee":"[^"#]*#([^"]*)"/g)].map((m) => m[1]!)
    expect(callees("ofMap")).toContain("same__map(str,num)")
    expect(callees("ofReadonlyMap")).toContain("same__map(str,num)")
    expect(callees("ofDict")).toContain("same__dict(str,num)")
    expect(callees("ofOwn")).toEqual(["list__num"])
    const resultOf = (name: string): unknown => module.functions.find((f) => f.name === name)!.result
    expect(resultOf("boxOfMap")).toEqual({ k: "ref", decl: `t:${REL}#Box__map(str,num)` })
    expect(resultOf("boxOfDict")).toEqual({ k: "ref", decl: `t:${REL}#Box__dict(str,num)` })
    expect(resultOf("chainOfMap")).toEqual({ k: "ref", decl: `t:${REL}#Chain__map(str,num)` })
    expect(resultOf("chainOfDict")).toEqual({ k: "ref", decl: `t:${REL}#Chain__dict(str,num)` })
  })

  it("two type arguments that are each written once, one with dictionaries and one with Maps in it, are two instances and two records", async () => {
    const path = REL.replace("input.ts", "shared.ts")
    const { program } = await extractTypeValid(REL.replace("input.ts", "tsconfig.json"), { repoRoot: REPO })
    const module = program.modules.find((m) => m.path === path)!
    const named = (name: string): readonly string[] => {
      const { body, result } = module.functions.find((f) => f.name === name)!
      return [...JSON.stringify([body, result]).matchAll(/"(?:callee|decl)":"[^"#]*#((?:same|Box)__[^"]*)"/g)].map((m) => m[1]!)
    }
    const [maps, dicts, boxOfMaps, boxOfDicts] = ["ofMaps", "ofDicts", "boxOfMaps", "boxOfDicts"].map((name) => [...new Set(named(name))])
    for (const names of [maps, dicts, boxOfMaps, boxOfDicts]) {
      expect(names).toHaveLength(1)
      expect(names![0]).toContain("once(")
    }
    expect(maps).not.toEqual(dicts)
    expect(boxOfMaps).not.toEqual(boxOfDicts)
    const instances = module.functions.map((f) => f.id.split("#")[1]!).filter((id) => id.startsWith("same__"))
    expect(instances.sort()).toEqual([...maps!, ...dicts!].sort())
  })
})
