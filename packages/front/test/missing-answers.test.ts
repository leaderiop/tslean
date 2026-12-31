import { readFileSync } from "node:fs"
import { afterAll, describe, expect, it } from "vitest"
import { withProject } from "../src/project.ts"
import { SyntaxKind, certain, probeNativeReads, withApi } from "../src/tsapi.ts"
import type { CheckerAdapter, Node, SignatureRef, SymbolRef, TypeRef } from "../src/tsapi.ts"
import { closeKeptChecker } from "./support/kept-checker.ts"
import { entryFailures, run } from "./support/lower-panic-sweep.ts"
import type { Target } from "./support/lower-panic-sweep.ts"

/** T-P6-605: an answer that the checker does not give, although it has one, is never read as "nothing there". The adapter counts it as a
 * panic: `certain` throws it, and the declaration is refused (`TSL-E241`). A query that may truly have nothing to say is a row of
 * `MAY_BE_NONE`, with a place of a program that type-checks where it has nothing. */

const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const TSCONFIG = "packages/front/test/fixtures/missing-answers/tsconfig.json"
const FIXTURE: Target = { fixture: "missing-answers" }
afterAll(closeKeptChecker)

interface Program {
  readonly adapter: CheckerAdapter
  /** The nth node of `kind` that has this text. */
  readonly at: (text: string, kind?: SyntaxKind, nth?: number) => Node
  readonly typeOf: (name: string) => TypeRef
  readonly symbolOf: (name: string) => SymbolRef
  readonly signatureOf: (name: string) => SignatureRef
}
/** What is asked, once its operands are read. */
type Question = (program: Program) => () => unknown

function inProgram<A>(use: (program: Program) => A): A {
  return withProject({ repoRoot: root, tsconfig: TSCONFIG }, ({ adapter, sourceFiles, errors }) => {
    expect(errors).toEqual([])
    const input = sourceFiles.find(({ fileName }) => fileName.endsWith("/missing-answers/input.ts"))!
    const at = (text: string, kind: SyntaxKind = SyntaxKind.Identifier, nth = 0): Node => {
      const found: Node[] = []
      input.forEachChild(function visit(node) {
        if (node.kind === kind && node.getText(input) === text) found.push(node)
        node.forEachChild(visit)
      })
      if (found[nth] === undefined) throw new Error(`no node ${nth} ${text}`)
      return found[nth]
    }
    const typeOf = (name: string): TypeRef => adapter.typeAt(at(name))!
    return use({ adapter, at, typeOf, symbolOf: (name) => adapter.symbolAt(at(name))!, signatureOf: (name) => adapter.callSignatures(typeOf(name))[0]! })
  })
}

const isNothing = (answer: unknown): boolean => answer === undefined || (Array.isArray(answer) && (answer.length === 0 || answer.includes(undefined)))

/** The queries that may have nothing to say, why, and places where they have nothing. */
const MAY_BE_NONE: Readonly<Record<string, readonly [why: string, ...questions: Question[]]>> = {
  symbolAt: [
    "a label has none, nor has the name of a tuple's element, nor a member that the type of its holder does not list",
    ({ adapter, at }) => () => adapter.symbolAt(at("outer")),
    ({ adapter, at }) => () => adapter.symbolAt(at("width")),
    ({ adapter, at }) => () => adapter.symbolAt(at("missing")),
    ({ adapter, at }) => () => adapter.symbolAt(at("x.missing", SyntaxKind.PropertyAccessExpression)),
  ],
  symbolsAt: ["as `symbolAt`", ({ adapter, at }) => () => adapter.symbolsAt([at("pair"), at("missing")])],
  thisParameter: ["few functions write one", ({ adapter, signatureOf }) => { const shape = adapter.signatureShape(signatureOf("spread")); return () => shape.thisParameter }],
  parentSymbol: ["a local variable is a member of nothing", ({ adapter, symbolOf }) => () => adapter.parentSymbol(symbolOf("step"))],
  memberDeclarations: ["the checker makes the members of a tuple itself", ({ adapter, typeOf }) => { const first = adapter.propertyNamed(typeOf("pair"), "0")!; return () => adapter.memberDeclarations(first) }],
  contextualType: ["nothing demands a type of the value of a variable that writes none", ({ adapter, at }) => () => adapter.contextualType(at("2", SyntaxKind.NumericLiteral))],
  propertyNamed: ["a type has the members it has", ({ adapter, typeOf }) => () => adapter.propertyNamed(typeOf("Rec"), "zzz")],
  properties: ["the value `{}` has no member", ({ adapter, typeOf }) => () => adapter.properties(typeOf("none"))],
  baseTypes: ["an interface may extend nothing", ({ adapter, typeOf }) => () => adapter.baseTypes(typeOf("Rec"))],
  indexInfos: ["a record without an index signature", ({ adapter, typeOf }) => () => adapter.indexInfos(typeOf("Rec"))],
  libraryTypeName: ["a type of the program", ({ adapter, typeOf }) => () => adapter.libraryTypeName(typeOf("Rec"))],
  aliasDeclaration: ["an interface is no alias", ({ adapter, typeOf }) => () => adapter.aliasDeclaration(typeOf("Rec"))],
  aliasSymbol: ["an interface is no alias", ({ adapter, typeOf }) => () => adapter.aliasSymbol(typeOf("Rec"))],
  typeSymbol: ["a tuple has none", ({ adapter, typeOf }) => () => adapter.typeSymbol(typeOf("pair"))],
  conditionalCheckType: ["the type is not conditional", ({ adapter, typeOf }) => () => adapter.conditionalCheckType(typeOf("Rec"))],
  templateParts: ["a record is no template", ({ adapter, typeOf }) => () => adapter.templateParts(typeOf("Rec"))],
  substitutionBase: ["the type is no substitution", ({ adapter, typeOf }) => () => adapter.substitutionBase(typeOf("Rec"))],
  callSignatures: ["a record cannot be called", ({ adapter, typeOf }) => () => adapter.callSignatures(typeOf("Rec"))],
  constructSignatures: ["a function that is no class", ({ adapter, typeOf }) => () => adapter.constructSignatures(typeOf("now"))],
  parameters: ["a function may have no parameter", ({ adapter, signatureOf }) => { const shape = adapter.signatureShape(signatureOf("now")); return () => shape.parameters }],
  typeParameters: ["a function may have no type parameter", ({ adapter, signatureOf }) => { const shape = adapter.signatureShape(signatureOf("now")); return () => shape.typeParameters }],
  baseConstraint: ["a type parameter may write no constraint; who asks looks at `declaresConstraint` too", ({ adapter, typeOf }) => { const n = typeOf("N"); return () => adapter.baseConstraint(n) }],
  predicateOf: [
    "a function may claim nothing; the checker finds a predicate in a body too, and gives no sign of it",
    ({ adapter, signatureOf }) => { const small = signatureOf("isSmall"); return () => adapter.predicateOf(small) },
    // The signature of a union, made of one with a predicate and one without.
    ({ adapter, signatureOf }) => { const test = signatureOf("test"); return () => adapter.predicateOf(test) },
  ],
  parentOf: ["a file has no parent", ({ adapter, at }) => { const file = adapter.sourceFileOf(at("pair"))!; return () => adapter.parentOf(file) }],
  typeParameterDefault: ["a type parameter may write no default", ({ adapter, at }) => () => adapter.typeParameterDefault(at("S extends string", SyntaxKind.TypeParameter))],
  typeArgumentsOf: ["a function without type parameters", ({ adapter, signatureOf }) => { const now = signatureOf("now"); return () => adapter.typeArgumentsOf(now) }],
}

/** Each query asked where it has an answer. `decodeTypeFacts` and `resolveAll` are what `typeFacts` and `declarationsOf` ask through. */
const HAS_ONE: Readonly<Record<string, readonly Question[]>> = {
  symbolAt: [
    ({ adapter, at }) => () => adapter.symbolAt(at("pair")),
    ({ adapter, at }) => () => adapter.symbolAt(at("length")),
    ({ adapter, at }) => () => adapter.symbolAt(at("xs.length", SyntaxKind.PropertyAccessExpression)),
  ],
  symbolsAt: [({ adapter, at }) => () => adapter.symbolsAt([at("either"), at("pair")])],
  shorthandValueSymbol: [({ adapter, at }) => () => adapter.shorthandValueSymbol(at("a", SyntaxKind.ShorthandPropertyAssignment))],
  canonicalSymbol: [({ adapter, symbolOf }) => { const other = symbolOf("Other"); return () => adapter.canonicalSymbol(other) }],
  aliasedSymbol: [({ adapter, symbolOf }) => { const other = symbolOf("Other"); return () => adapter.aliasedSymbol(other) }],
  resolveAll: [({ adapter, symbolOf }) => { const rec = symbolOf("pair"); return () => adapter.declarationsOf(rec) }, ({ adapter, symbolOf }) => { const rec = symbolOf("Either"); return () => adapter.declarationsOf(rec) }],
  primaryDeclaration: [({ adapter, symbolOf }) => { const rec = symbolOf("pair"); return () => adapter.primaryDeclaration(rec) }],
  parentSymbol: [
    ({ adapter, symbolOf }) => { const field = symbolOf("held"); return () => adapter.parentSymbol(field) },
    ({ adapter, symbolOf }) => { const method = symbolOf("includes"); return () => adapter.parentSymbol(method) },
  ],
  typeAt: [({ adapter, at }) => () => adapter.typeAt(at("pair"))],
  typesAt: [({ adapter, at }) => () => adapter.typesAt([at("pair"), at("short")])],
  declaredTypeOfSymbol: [({ adapter, symbolOf }) => { const either = symbolOf("Either"); return () => adapter.declaredTypeOfSymbol(either) }],
  typeOfSymbol: [({ adapter, symbolOf }) => { const pair = symbolOf("pair"); return () => adapter.typeOfSymbol(pair) }],
  nonNullable: [({ adapter, typeOf }) => { const pair = typeOf("pair"); return () => adapter.nonNullable(pair) }],
  admitsUndefined: [({ adapter, typeOf }) => { const pair = typeOf("pair"); return () => adapter.admitsUndefined(pair) }],
  typeText: [({ adapter, typeOf }) => { const pair = typeOf("pair"); return () => adapter.typeText(pair) }],
  literalValue: [({ adapter, typeOf }) => { const one = typeOf("word"); return () => adapter.literalValue(one) }],
  stringLiteralText: [({ adapter, typeOf }) => { const one = typeOf("word"); return () => adapter.stringLiteralText(one) }],
  literalTypeIds: [({ adapter, typeOf }) => { const one = typeOf("word"); return () => adapter.literalTypeIds(one) }],
  unionParts: [({ adapter, typeOf }) => { const either = typeOf("Either"); return () => adapter.unionParts(either) }],
  intersectionParts: [({ adapter, typeOf }) => { const both = typeOf("Both"); return () => adapter.intersectionParts(both) }],
  typeArguments: [({ adapter, typeOf }) => { const pair = typeOf("pair"); return () => adapter.typeArguments(pair) }],
  tupleElements: [({ adapter, typeOf }) => { const pair = typeOf("pair"); return () => adapter.tupleElements(pair) }],
  aliasDeclaration: [({ adapter, typeOf }) => { const of = typeOf("wrapped"); return () => adapter.aliasDeclaration(of) }],
  aliasTypeArguments: [({ adapter, typeOf }) => { const of = typeOf("wrapped"); return () => adapter.aliasTypeArguments(of) }],
  typeSymbol: [
    ({ adapter, typeOf }) => { const rec = typeOf("Rec"); return () => adapter.typeSymbol(rec) },
    ({ adapter, typeOf }) => { const box = typeOf("Box"); return () => adapter.typeSymbol(box) },
  ],
  conditionalCheckType: [({ adapter, at }) => { const kind = adapter.typeAt(at("Kind<T>", SyntaxKind.TypeReference))!; return () => adapter.conditionalCheckType(kind) }],
  substitutionBase: [({ adapter, at }) => { const kept = adapter.typeAt(at("NoInfer<N>", SyntaxKind.TypeReference))!; return () => adapter.substitutionBase(kept) }],
  isAssignable: [({ adapter, typeOf }) => { const pair = typeOf("pair"); return () => adapter.isAssignable(pair, pair) }],
  signatureOfDeclaration: [({ adapter, symbolOf }) => { const labelled = adapter.primaryDeclaration(symbolOf("labelled"))!; return () => adapter.signatureOfDeclaration(labelled) }],
  resolvedSignature: [({ adapter, at }) => { const call = at('bound("t", 1)', SyntaxKind.CallExpression); return () => adapter.resolvedSignature(call) }],
  declaredSignature: [({ adapter, at }) => { const taken = adapter.resolvedSignature(at('bound("t", 1)', SyntaxKind.CallExpression))!; return () => adapter.declaredSignature(taken) }],
  typeArgumentsOf: [({ adapter, at }) => { const taken = adapter.resolvedSignature(at('bound("t", 1)', SyntaxKind.CallExpression))!; return () => adapter.typeArgumentsOf(taken) }],
  parameters: [({ adapter, signatureOf }) => { const shape = adapter.signatureShape(signatureOf("spread")); return () => shape.parameters }],
  rest: [({ adapter, signatureOf }) => { const shape = adapter.signatureShape(signatureOf("spread")); return () => shape.rest }],
  returnType: [({ adapter, signatureOf }) => { const shape = adapter.signatureShape(signatureOf("spread")); return () => shape.returnType }],
  thisParameter: [({ adapter, typeOf }) => { const shape = adapter.signatureShape(adapter.callSignatures(adapter.typeOfSymbol(adapter.propertyNamed(typeOf("xs"), "flat")!)!)[0]!); return () => shape.thisParameter }],
  predicateOf: [
    ({ adapter, signatureOf }) => { const box = signatureOf("isBox"); return () => adapter.predicateOf(box) },
    ({ adapter, signatureOf }) => { const box = signatureOf("mustBox"); return () => adapter.predicateOf(box) },
  ],
  primitiveType: [({ adapter }) => () => adapter.primitiveType("symbol")],
  literalsAsKinds: [({ adapter, typeOf }) => { const pair = typeOf("pair"); return () => adapter.literalsAsKinds(pair) }],
  parameterType: [({ adapter, signatureOf }) => { const either = signatureOf("either"); return () => adapter.parameterType(either, 0) }],
  declaresConstraint: [({ adapter, typeOf }) => { const s = typeOf("S"); return () => adapter.declaresConstraint(s) }],
  mentionsTypeParameter: [({ adapter, typeOf }) => { const [rec, s] = [typeOf("Rec"), typeOf("S")]; return () => adapter.mentionsTypeParameter(rec, [s]) }],
  nodeText: [({ adapter, at }) => () => adapter.nodeText(at("pair"))],
  parentOf: [({ adapter, at }) => () => adapter.parentOf(at("pair"))],
  sourceFileOf: [({ adapter, at }) => () => adapter.sourceFileOf(at("pair"))],
  // Of an opened project, not of the adapter. A place without a symbol is `undefined` in the answer; the whole answer never lacks.
  symbolsAtPlaces: [({ adapter, at }) => {
    const [name, file] = [at("pair"), adapter.sourceFileOf(at("pair"))!]
    return () => withApi(root, (session) => session.openProject(`${root}/${TSCONFIG}`)!.symbolsAtPlaces(file.fileName, [name.getStart(file)]))
  }],
  decodeTypeFacts: [({ adapter, typeOf }) => { const facts = adapter.typeFacts(typeOf("pair")); return () => facts.has("tuple") }],
}

describe("a query that has an answer and gets none", () => {
  it.each(Object.entries(HAS_ONE).flatMap(([query, questions]) => questions.map((ask, i) => [query, i, ask] as const)))("%s (%i) is a panic", (_query, _i, ask) => {
    inProgram((program) => {
      // It has one, so the row asks at a place that shows something.
      expect(isNothing(certain(ask(program)))).toBe(false)
      const question = ask(program)
      probeNativeReads(() => "none")
      try {
        expect(() => certain(question)).toThrow(/^the checker gave no answer to `\w+( \w+)*`, a query that has one here/)
      } finally {
        probeNativeReads(undefined)
      }
    })
  })

  it("every other query is one of the list, and has nothing to say where the list says so", () => {
    inProgram((program) => {
      for (const [query, [, ...questions]] of Object.entries(MAY_BE_NONE)) questions.forEach((ask, i) => expect(isNothing(certain(ask(program))), `${query} ${i}`).toBe(true))
    })
  })
})

const ADAPTER = readFileSync(`${root}/packages/front/src/tsapi.ts`, "utf8")
const lastBefore = (starts: RegExp, place: number): string => [...ADAPTER.slice(0, place).matchAll(starts)].at(-1)!.slice(1).find((name) => name !== undefined)!
/** The query that a place of the adapter's source belongs to. */
const ownerOf = (place: number): string => lastBefore(/^(?:function (\w+)| {2}const (\w+) = \(.*=>| {4,6}(\w+): \(| {8}get (\w+)\()/gm, place)
/** The function in it. */
const helperOf = (place: number): string => lastBefore(/^(?: +const (\w+) = (?:<\w>)?\(.*=>| {4}(\w+): \()/gm, place)
/** The source from `open`, a bracket, to the one that closes it. */
function closing(open: number): number {
  let depth = 0
  for (let i = open; ; i++) {
    if ("([{".includes(ADAPTER[i]!)) depth++
    else if (")]}".includes(ADAPTER[i]!) && --depth === 0) return i
  }
}
const contained = [...ADAPTER.matchAll(/(?<!function )\bcontain(?:<.*?>)?\((?=\s*\(\) =>)/g)].map((found) => {
  const end = closing(found.index + found[0].length - 1)
  return { from: found.index, end, owner: ownerOf(found.index), always: /, (?:isNone|isEmpty|lacksOne),?\s*$/.test(ADAPTER.slice(found.index, end)) }
})

describe("the adapter's source", () => {
  it("lists each query that may be answered by nothing, and asks each of the others in a row", () => {
    const names = (always: boolean): string[] => [...new Set(contained.filter((one) => one.always === always).map(({ owner }) => owner))].sort()
    expect(names(false)).toEqual(Object.keys(MAY_BE_NONE).sort())
    expect(names(true).filter((name) => !(name in HAS_ONE) && name !== "parseConfig")).toEqual([])
  })

  it("asks the checker nothing outside `contain`, but for the helpers that are called in it", () => {
    const from = ADAPTER.indexOf("function checkerAdapter("), to = ADAPTER.indexOf("export function bindingKind(")
    const outside = [...ADAPTER.slice(from, to).matchAll(/\bchecker\.\w+\(|\.resolve\(\)|\.get[A-Z]\w*\??\.?\(/g)].map((found) => from + found.index).filter((place) => !contained.some((one) => one.from < place && place < one.end))
    expect([...new Set(outside.map(helperOf))]).toEqual(["emptyTupleType", "typeAtNode", "partsOf", "members", "textOnce", "symbolAtOnce", "hasSymbol", "writesPredicate", "match", "matchSignatures", "mentions", "inSignature"])
  })
})

describe("the lowering, where one question gets no answer", () => {
  it("refuses the declaration, or lowers it as before; only a query of the list can make another program of it", async () => {
    const base = await run(FIXTURE, undefined, true)
    expect(base.outcomes["v:packages/front/test/fixtures/missing-answers/input.ts#captures"]).toBe("refused:TSL-E302")
    const sites = new Map<string, number>()
    base.keys.forEach((key, i) => sites.has(key.split(" < ")[0]!) || sites.set(key.split(" < ")[0]!, i))
    expect(sites.size).toBeGreaterThan(150)
    const accepted = new Set<string>()
    for (const [site, at] of sites) {
      const query = site.split(" @ ")[0]!.replace(/^get (\w+) .*/, "$1")
      if (entryFailures(base, await run(FIXTURE, at, false, true, "kept", "none")).length > 0) accepted.add(query in MAY_BE_NONE ? "listed" : site)
    }
    expect([...accepted].filter((site) => site !== "listed")).toEqual([])
  }, 600_000)
})

describe("resolvedSignature", () => {
  it("is asked only at a call: elsewhere the checker's later answers would change", () => {
    inProgram(({ adapter, at }) => {
      for (const node of [at("pair"), at("(e: Either): Either => e", SyntaxKind.ArrowFunction)]) expect(() => adapter.resolvedSignature(node)).toThrow(/^resolvedSignature asked at a node that is no call: (?:Identifier|ArrowFunction)$/)
    })
  })
})

describe("a constraint that is written and not given", () => {
  it("never types the elements of a value whose iterator the program adds", async () => {
    const target: Target = { fixture: "library-signature" }
    const base = await run(target, undefined, true)
    const asked = base.keys.flatMap((key, i) => (/^baseConstraint @ src\/lower\/expr\/member-sources\.ts/.test(key) ? [i] : []))
    expect(asked.length).toBeGreaterThan(0)
    for (const at of asked) expect(entryFailures(base, await run(target, at, false, false, "kept", "none"))).toEqual([])
  }, 60_000)
})

describe("a name that TypeScript does not find, in a line whose error is silenced", () => {
  it("has no symbol, and is refused as such", async () => {
    const { outcomes } = await run({ fixture: "effects" }, undefined)
    expect(outcomes["v:packages/front/test/fixtures/effects/input.ts#ignored"]).toBe("refused:TSL-E213")
  }, 60_000)
})
