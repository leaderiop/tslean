import { Checker, Signature } from "typescript/unstable/sync"
import { describe, expect, it } from "vitest"

import { InfiniteLiteralTypeError, SyntaxKind, bindingKind, certain, isEsLibraryPath } from "../src/tsapi.ts"
import type { CheckerAdapter, Node, SignatureRef, SourceFile, SymbolRef, TypeRef } from "../src/tsapi.ts"
import { withProject } from "../src/project.ts"

/** The checker adapter's behaviour (ADR-EL-003, D-09), on a small real project. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  readonly adapter: CheckerAdapter
  readonly input: SourceFile
  /** The project's other source files. */
  readonly sourceFiles: readonly SourceFile[]
  /** The name node of the top-level variable declaration `name`. */
  readonly nameOf: (name: string) => Node
  /** The first node of `kind` whose source text is `text`. */
  readonly find: (text: string, kind: SyntaxKind) => Node
  /** The checker type of the top-level variable `name`. */
  readonly typeOf: (name: string) => TypeRef
}

function withFixture<A>(use: (fixture: Fixture) => A): A {
  return withProject({ repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/tsapi/tsconfig.json" }, ({ adapter, sourceFiles, errors }) => {
    expect(errors).toEqual([])
    const input = sourceFiles.find(({ fileName }) => fileName.endsWith("/tsapi/input.ts"))!
    const find = (text: string, kind: SyntaxKind): Node => {
      let result: Node | undefined
      input.forEachChild(function visit(node) {
        if (result !== undefined) return
        if (node.kind === kind && node.getText(input) === text) {
          result = node
          return
        }
        node.forEachChild(visit)
      })
      if (result === undefined) throw new Error(`node not found: ${text}`)
      return result
    }
    const nameOf = (name: string): Node => find(name, SyntaxKind.Identifier)
    const typeOf = (name: string): TypeRef => {
      const type = adapter.typeAt(nameOf(name))
      if (type === undefined) throw new Error(`no type for ${name}`)
      return type
    }
    return use({ adapter, input, sourceFiles, nameOf, find, typeOf })
  })
}

describe("checker adapter", () => {
  it("contains a native panic: typeArguments of a non-reference handle is a typed miss, never a throw", () => {
    withFixture(({ adapter, typeOf }) => {
      expect(adapter.typeArguments(typeOf("stringLiteral"))).toBeUndefined()
      // An object type that is not a reference passes the object-flag gate: whatever the
      // native checker does with it, the adapter does not throw.
      const objectType = typeOf("optionalHolder")
      expect(() => adapter.typeArguments(objectType)).not.toThrow()
      const args = adapter.typeArguments(objectType)
      expect(args === undefined || args.length === 0).toBe(true)
    })
  })

  it("batches in order: typesAt and symbolsAt keep the position of a node without a type", () => {
    withFixture(({ adapter, nameOf, find }) => {
      const nodes = [nameOf("stringLiteral"), find("1", SyntaxKind.NumericLiteral), nameOf("numberLiteral")]
      const types = adapter.typesAt(nodes)
      expect(types).toHaveLength(3)
      expect(types.map((t) => t === undefined ? undefined : adapter.typeText(t))).toEqual(
        nodes.map((n) => {
          const single = adapter.typeAt(n)
          return single === undefined ? undefined : adapter.typeText(single)
        }),
      )
      expect(types[0]).toBeDefined()
      expect(types[2]).toBeDefined()
      expect(adapter.typesAt([])).toEqual([])
      // A keyword token has a type but no symbol: the batch keeps the hole in place.
      const symbols = adapter.symbolsAt([nameOf("stringLiteral"), find("1", SyntaxKind.NumericLiteral), nameOf("numberLiteral")])
      expect(symbols).toHaveLength(3)
      expect(symbols[0]).toBeDefined()
      expect(symbols[1]).toBeUndefined()
      expect(symbols[2]).toBeDefined()
      expect(adapter.symbolName(symbols[0]!)).toBe("stringLiteral")
      expect(adapter.symbolName(symbols[2]!)).toBe("numberLiteral")
    })
  })

  it("canonicalSymbol follows a two-file re-export chain and an import alias to the declaration's symbol", () => {
    withFixture(({ adapter, sourceFiles, find }) => {
      // The declaration's own symbol, read at the function's name in `reexport-b.ts`.
      const origin = sourceFiles.find(({ fileName }) => fileName.endsWith("/tsapi/reexport-b.ts"))!
      const declarationName = origin.statements.find((statement) => statement.kind === SyntaxKind.FunctionDeclaration) as unknown as { readonly name: Node }
      const declaration = adapter.symbolId(adapter.symbolAt(declarationName.name)!)
      const viaChain = adapter.symbolAt(find("renamed", SyntaxKind.Identifier))
      const viaImport = adapter.symbolAt(find("direct", SyntaxKind.Identifier))
      expect(viaChain).toBeDefined()
      expect(viaImport).toBeDefined()
      // The alias itself is not the declaration's symbol; its canonical form is.
      expect(adapter.symbolFacts(viaChain!).has("alias")).toBe(true)
      expect(adapter.symbolId(viaChain!)).not.toBe(declaration)
      expect(adapter.symbolId(adapter.canonicalSymbol(viaChain!))).toBe(declaration)
      expect(adapter.symbolId(adapter.canonicalSymbol(viaImport!))).toBe(declaration)
      // A non-alias symbol is its own canonical form.
      const plain = adapter.canonicalSymbol(adapter.canonicalSymbol(viaChain!))
      expect(adapter.symbolId(plain)).toBe(declaration)
    })
  })

  it("signatureShape reports rest parameters and parameter counts", () => {
    withFixture(({ adapter, typeOf }) => {
      const [rest] = adapter.callSignatures(typeOf("restFn"))
      const [plain] = adapter.callSignatures(typeOf("plainFn"))
      expect(rest).toBeDefined()
      expect(plain).toBeDefined()
      const restShape = adapter.signatureShape(rest!)
      const plainShape = adapter.signatureShape(plain!)
      expect(restShape.rest).toBe(true)
      expect(restShape.parameters).toHaveLength(1)
      expect(plainShape.rest).toBe(false)
      expect(plainShape.parameters).toHaveLength(1)
      expect(adapter.typeText(restShape.returnType!)).toBe("void")
      expect(adapter.typeText(adapter.parameterType(plain!, 0)!)).toBe("number")
      expect(adapter.constructSignatures(typeOf("restFn"))).toEqual([])
    })
  })

  it("resolvedSignature reads the signature a call resolves to", () => {
    withFixture(({ adapter, find }) => {
      const call = find("restFn(1, 2)", SyntaxKind.CallExpression)
      const signature = adapter.resolvedSignature(call)
      expect(signature).toBeDefined()
      expect(adapter.signatureShape(signature!).rest).toBe(true)
    })
  })

  it("tupleElements decodes the element kinds by the enum, not by bits", () => {
    withFixture(({ adapter, typeOf }) => {
      const type = typeOf("tupleValue")
      const elements = adapter.tupleElements(type)
      expect(elements?.map((e) => e.kind)).toEqual(["required", "optional", "rest"])
      expect(elements?.map((e) => adapter.typeText(e.type))).toEqual(["number", "string | undefined", "boolean"])
      expect(adapter.tupleElements(typeOf("arrayValue"))).toBeUndefined()
      expect(adapter.tupleElements(typeOf("stringLiteral"))).toBeUndefined()
    })
  })

  it("typeFacts decode the type flags", () => {
    withFixture(({ adapter, typeOf }) => {
      expect(adapter.typeFacts(typeOf("recordValue")).has("mapped")).toBe(true)
      expect(adapter.typeFacts(typeOf("recordValue")).has("object")).toBe(true)
      const union = adapter.typeFacts(typeOf("unionValue"))
      expect(union.has("union")).toBe(true)
      expect(union.has("literal")).toBe(false)
      expect(adapter.unionParts(typeOf("unionValue")).map((part) => adapter.typeFacts(part).has("literal"))).toEqual([true, true])
      expect(adapter.typeFacts(typeOf("stringLiteral")).has("literal")).toBe(true)
      expect(adapter.typeFacts(typeOf("stringLiteral")).has("stringLike")).toBe(true)
      expect(adapter.typeFacts(typeOf("strBinding")).has("string")).toBe(true)
      expect(adapter.typeFacts(typeOf("letBinding")).has("number")).toBe(true)
      const tuple = adapter.typeFacts(typeOf("tupleValue"))
      expect(tuple.has("tuple")).toBe(true)
      expect(tuple.has("reference")).toBe(true)
      expect(tuple.has("array")).toBe(false)
      const array = adapter.typeFacts(typeOf("arrayValue"))
      expect(array.has("array")).toBe(true)
      expect(array.has("tuple")).toBe(false)
      expect([...array]).toContain("array")
      expect(adapter.typeFacts(typeOf("anyValue")).has("any")).toBe(true)
      expect(adapter.typeFacts(typeOf("letBinding")).has("any")).toBe(false)
      // Every Any-bit type is `any` or `error`: an unresolved import has the bit with another intrinsic name.
      const gone = adapter.typeFacts(typeOf("gone"))
      expect(gone.has("error")).toBe(true)
      expect(gone.has("any")).toBe(false)
      // ... and so does `intrinsic` outside the lib, whose intrinsic name is neither "any" nor "error".
      const intrinsic = adapter.typeFacts(typeOf("intr"))
      expect(intrinsic.has("error")).toBe(true)
      expect(intrinsic.has("any")).toBe(false)
    })
  })

  it("literalValue reads string, number, bigint and boolean literal types", () => {
    withFixture(({ adapter, typeOf }) => {
      expect(adapter.literalValue(typeOf("stringLiteral"))).toBe("a")
      expect(adapter.literalValue(typeOf("numberLiteral"))).toBe(42)
      expect(adapter.literalValue(typeOf("bigintLiteral"))).toBe(7n)
      expect(adapter.literalValue(typeOf("booleanLiteral"))).toBe(true)
      expect(adapter.literalValue(typeOf("strBinding"))).toBeUndefined()
      expect(adapter.literalValue(typeOf("recordValue"))).toBeUndefined()
    })
  })

  it("typeSymbol and aliasSymbol name a type's own symbol and the alias it was named through", () => {
    withFixture(({ adapter, typeOf }) => {
      expect(adapter.symbolName(adapter.typeSymbol(typeOf("boxed"))!)).toBe("Box")
      expect(adapter.typeSymbol(typeOf("strBinding"))).toBeUndefined()
      expect(adapter.symbolName(adapter.aliasSymbol(typeOf("taggedUnion"))!)).toBe("Tag")
      expect(adapter.aliasSymbol(typeOf("boxed"))).toBeUndefined()
    })
  })

  it("stringLiteralText reports the checker's text of a string literal, lossy where literalValue is a typed miss", () => {
    withFixture(({ adapter, typeOf }) => {
      expect(adapter.stringLiteralText(typeOf("stringLiteral"))).toBe("a")
      expect(adapter.stringLiteralText(typeOf("numberLiteral"))).toBeUndefined()
      expect(adapter.stringLiteralText(typeOf("strBinding"))).toBeUndefined()
      // A lone surrogate arrives as U+FFFD: the text is reported, the exact value is not.
      expect(adapter.stringLiteralText(typeOf("loneSurrogate"))).toContain("\uFFFD")
      expect(adapter.literalValue(typeOf("loneSurrogate"))).toBeUndefined()
    })
  })

  it("literalTypeIds names a literal type and its twins, and only the type itself otherwise", () => {
    withFixture(({ adapter, typeOf }) => {
      const literal = typeOf("stringLiteral")
      expect(adapter.literalTypeIds(literal)).toContain(adapter.typeId(literal))
      const plain = typeOf("strBinding")
      expect(adapter.literalTypeIds(plain)).toEqual([adapter.typeId(plain)])
    })
  })

  it("intersectionParts lists an intersection's members and is [type] for any other type", () => {
    withFixture(({ adapter, typeOf }) => {
      const intersected = typeOf("intersected")
      expect(adapter.typeFacts(intersected).has("intersection")).toBe(true)
      expect(adapter.intersectionParts(intersected)).toHaveLength(2)
      const boxed = typeOf("boxed")
      expect(adapter.intersectionParts(boxed).map((part) => adapter.typeId(part))).toEqual([adapter.typeId(boxed)])
    })
  })

  it("isAssignable answers the checker's relation", () => {
    withFixture(({ adapter, typeOf }) => {
      expect(adapter.isAssignable(typeOf("stringLiteral"), typeOf("strBinding"))).toBe(true)
      expect(adapter.isAssignable(typeOf("letBinding"), typeOf("strBinding"))).toBe(false)
    })
  })

  it("indexInfos reports the key kind of an index signature", () => {
    withFixture(({ adapter, typeOf }) => {
      const infos = adapter.indexInfos(typeOf("indexed"))
      expect(infos.map((i) => i.key)).toEqual(["string"])
      expect(adapter.typeText(infos[0]!.value)).toBe("number")
      expect(adapter.indexInfos(typeOf("letBinding"))).toEqual([])
    })
  })

  it("symbolFacts reports an optional property", () => {
    withFixture(({ adapter, typeOf }) => {
      const [a] = adapter.properties(typeOf("optionalHolder"))
      expect(a).toBeDefined()
      expect(adapter.symbolName(a!)).toBe("a")
      const facts = adapter.symbolFacts(a!)
      expect(facts.has("optional")).toBe(true)
      expect(facts.has("property")).toBe(true)
      expect(facts.has("alias")).toBe(false)
    })
  })

  it("symbolFacts reports accessors", () => {
    withFixture(({ adapter, typeOf }) => {
      const [accessor] = adapter.properties(typeOf("accessors"))
      expect(adapter.symbolFacts(accessor!).has("getAccessor")).toBe(true)
      expect(adapter.symbolFacts(accessor!).has("setAccessor")).toBe(true)
      expect(adapter.symbolFacts(accessor!).has("method")).toBe(false)
    })
  })

  it("libraryTypeName names a type the library declares, and no other", () => {
    withFixture(({ adapter, typeOf }) => {
      expect(adapter.libraryTypeName(typeOf("arrayValue"))).toBe("Array")
      // `Record<string, number>` is a mapped type: the name is its own symbol's (`__type`).
      expect(adapter.typeFacts(typeOf("recordValue")).has("mapped")).toBe(true)
      expect(adapter.libraryTypeName(typeOf("recordValue"))).toBe("__type")
      expect(adapter.typeSymbol(typeOf("accessors"))).toBeDefined()
      expect(adapter.libraryTypeName(typeOf("accessors"))).toBeUndefined()
      expect(adapter.typeArguments(typeOf("arrayValue"))?.map((t) => adapter.typeText(t))).toEqual(["number"])
    })
  })

  it("propertyNamed finds the members a type does not list, and memberDeclarations says who declares one", () => {
    withFixture(({ adapter, input, typeOf }) => {
      const declared = (name: string, member: string) =>
        adapter.memberDeclarations(adapter.propertyNamed(typeOf(name), member)!).map((one) => [one.owner === undefined ? undefined : adapter.symbolName(one.owner), isEsLibraryPath(one.path)])
      expect(declared("arrayValue", "length")).toEqual([["Array", true]])
      expect(adapter.properties(typeOf("recordValue")).map((property) => adapter.symbolName(property))).not.toContain("hasOwnProperty")
      expect(declared("recordValue", "hasOwnProperty")).toEqual([["Object", true]])
      expect(adapter.propertyNamed(typeOf("recordValue"), "nowhere")).toBeUndefined()
      const [own] = adapter.memberDeclarations(adapter.properties(typeOf("accessors"))[0]!)
      expect(own!.path.toLowerCase()).toBe(input.fileName.toLowerCase())
      expect(adapter.baseTypes(typeOf("recordValue"))).toEqual([])
    })
  })

  it("bindingKind decodes the AST NodeFlags of a declaration list", () => {
    withFixture(({ find }) => {
      const kinds = (text: string): string => bindingKind(find(text, SyntaxKind.VariableDeclarationList))
      expect(kinds("var varBinding = 1")).toBe("var")
      expect(kinds("let letBinding = 2")).toBe("let")
      expect(kinds("const constBinding = 3")).toBe("const")
    })
  })

  it("declarationsOf, sourceFileOf, parentOf and nodeText agree on one declaration", () => {
    withFixture(({ adapter, input, find, nameOf }) => {
      const symbol = adapter.symbolAt(nameOf("constBinding"))!
      const declaration = adapter.declarationsOf(symbol)[0]!
      expect(declaration.kind).toBe(SyntaxKind.VariableDeclaration)
      expect(adapter.nodeText(declaration)).toBe("constBinding = 3")
      expect(adapter.sourceFileOf(declaration)?.fileName).toBe(input.fileName)
      expect(adapter.primaryDeclaration(symbol)).toBeDefined()
      expect(adapter.declarationPaths(symbol)).toHaveLength(1)
      expect(adapter.declarationPaths(symbol)[0]!.toLowerCase()).toBe(input.fileName.toLowerCase())
      const list = adapter.parentOf(declaration)!
      expect(list.kind).toBe(SyntaxKind.VariableDeclarationList)
      expect(adapter.parentOf(list)?.kind).toBe(SyntaxKind.VariableStatement)
      expect(adapter.parentOf(adapter.sourceFileOf(declaration)!)).toBeUndefined()
      // A path filter that rejects the declaration resolves nothing.
      expect(adapter.declarationsOf(symbol, () => false)).toEqual([])
      expect(find("constBinding", SyntaxKind.Identifier).kind).toBe(SyntaxKind.Identifier)
    })
  })

  it("`certain` passes an answer through and throws when the query was a contained panic (T-CHK-04)", () => {
    withFixture(({ adapter, find }) => {
      // A name that was not asked for yet: the adapter keeps what the checker has said of one (T-P6-497).
      const node = find("constBinding", SyntaxKind.Identifier)
      // The raw checker is not reachable from here (the adapter is the only door), so the
      // panic is injected on the native `Checker` class every checker instance shares.
      const checker = Checker.prototype as unknown as { getSymbolAtLocation: (...args: unknown[]) => unknown }
      const original = checker.getSymbolAtLocation
      checker.getSymbolAtLocation = () => {
        throw new Error("injected checker panic")
      }
      try {
        // The adapter alone reads the panic as "no symbol"; `certain` refuses to.
        expect(adapter.symbolAt(node)).toBeUndefined()
        expect(() => certain(() => adapter.symbolAt(node))).toThrow(/checker panicked/)
      } finally {
        checker.getSymbolAtLocation = original
      }
      // A panic is no answer, and nothing keeps it.
      expect(certain(() => adapter.symbolAt(node))).toBeDefined()
    })
  })
})

/** T-FLOW-22 (C01.16): the declared signature of a resolved call and the base constraint of a type parameter, on a real project. */
describe("declaredSignature and baseConstraint (T-FLOW-22)", () => {
  function withConstraints<A>(use: (fixture: { readonly adapter: CheckerAdapter; readonly callOf: (name: string) => Node }) => A): A {
    return withProject({ repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/generic-constraint/tsconfig.json" }, ({ adapter, sourceFiles, errors }) => {
      expect(errors).toEqual([])
      const input = sourceFiles.find(({ fileName }) => fileName.endsWith("/generic-constraint/input.ts"))!
      const callOf = (name: string): Node => {
        let call: Node | undefined
        input.forEachChild(function visit(node) {
          if (call !== undefined) return
          if (node.kind === SyntaxKind.VariableDeclaration && node.getText(input).startsWith(`${name} =`)) {
            node.forEachChild(function find(inner) {
              if (call !== undefined) return
              if (inner.kind === SyntaxKind.CallExpression) call = inner
              else inner.forEachChild(find)
            })
          } else node.forEachChild(visit)
        })
        if (call === undefined) throw new Error(`no call in ${name}`)
        return call
      }
      return use({ adapter, callOf })
    })
  }

  /** The declared parameter `index` of the call in `name`, its text, its base constraint's text and whether it is the signature's own type parameter. */
  function declared(adapter: CheckerAdapter, call: Node, index = 0) {
    const resolved = adapter.resolvedSignature(call)!
    const signature = adapter.declaredSignature(resolved)!
    const param = adapter.parameterType(signature, index)!
    const constraint = adapter.baseConstraint(param)
    return {
      param: adapter.typeText(param),
      own: adapter.signatureShape(signature).typeParameters.some((own) => adapter.typeId(own) === adapter.typeId(param)),
      constraint: constraint === undefined ? undefined : adapter.typeText(constraint),
      declares: adapter.declaresConstraint(param),
      instantiated: adapter.typeText(adapter.parameterType(resolved, index)!),
    }
  }

  it.each([
    // [declaration, parameter index, declared parameter text, base constraint text, declares a constraint]
    ["viaConstrained", 0, "T", "Iterable<Len>", true],
    ["viaConstrainedExplicit", 0, "T", "Iterable<Len>", true],
    ["viaUnconstrained", 0, "T", undefined, false],
    ["viaIntersected", 0, "T", "Iterable<Len> & { readonly extra?: number; }", true],
    ["viaChained", 0, "T", "Iterable<Len>", true],
    ["viaRecursive", 0, "T", "Box<T>", true],
    ["viaSecond", 0, "A", undefined, false],
    ["viaSecond", 1, "B", "Iterable<Len>", true],
    ["viaRest", 1, "T", "Iterable<Len>", true],
  ] as const)("%s (parameter %#): the declared parameter %s has the base constraint %s", async (name, index, param, constraint, declares) => {
    withConstraints(({ adapter, callOf }) => {
      const found = declared(adapter, callOf(name), index)
      expect(found).toMatchObject({ param, own: true, constraint, declares })
      // The instantiated parameter is the argument's own type, which is what the old reading related.
      expect(found.instantiated).not.toBe(param)
    })
  })

  it("a circular constraint is declared and unanswered: no base constraint, but `declaresConstraint` is true (an unconstrained `T` says false)", () => {
    withConstraints(({ adapter, callOf }) => {
      expect(declared(adapter, callOf("viaCircular"))).toMatchObject({ param: "T", own: true, constraint: undefined, declares: true })
      expect(declared(adapter, callOf("viaUnconstrained"))).toMatchObject({ constraint: undefined, declares: false })
    })
  })

  it("a signature that was never instantiated is its own declared signature; a type that is no type parameter has no constraint", () => {
    withConstraints(({ adapter, callOf }) => {
      // The base constraint of a type parameter is itself no type parameter: asking again answers nothing (and does not panic).
      const param = adapter.parameterType(adapter.declaredSignature(adapter.resolvedSignature(callOf("viaConstrained"))!)!, 0)!
      const constraint = adapter.baseConstraint(param)!
      expect(certain(() => adapter.baseConstraint(constraint))).toBeUndefined()
      expect(certain(() => adapter.declaresConstraint(constraint))).toBeUndefined()
      const plain = adapter.resolvedSignature(callOf("viaPlain"))!
      expect(adapter.declaredSignature(plain)).toBe(plain)
      expect(declared(adapter, callOf("viaPlain"))).toMatchObject({ param: "number", own: false, constraint: undefined, declares: undefined })
    })
  })

  it("only the signature's own type parameters are its own: a class's is not, a parameter that mentions one is not", () => {
    withConstraints(({ adapter, callOf }) => {
      // `[l].fill(l)`: the declared parameter is `Array<T>`'s `T`, instantiated at `Len` by the receiver.
      expect(declared(adapter, callOf("viaFill"))).toMatchObject({ param: "T", own: false, constraint: undefined, declares: false, instantiated: "Len" })
      expect(declared(adapter, callOf("viaNested"))).toMatchObject({ param: "readonly T[]", own: false, constraint: undefined, declares: undefined })
    })
  })

  it("a contained panic is a typed miss for the adapter and a throw through `certain`", () => {
    withConstraints(({ adapter, callOf }) => {
      const resolved = adapter.resolvedSignature(callOf("viaConstrained"))!
      const param = adapter.parameterType(adapter.declaredSignature(resolved)!, 0)!
      const checker = Checker.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
      const signature = Signature.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
      const originalConstraint = checker.getBaseConstraintOfType!
      const originalTarget = signature.getTarget!
      checker.getBaseConstraintOfType = () => {
        throw new Error("injected checker panic")
      }
      signature.getTarget = () => {
        throw new Error("injected checker panic")
      }
      try {
        expect(adapter.baseConstraint(param)).toBeUndefined()
        expect(() => certain(() => adapter.baseConstraint(param))).toThrow(/checker panicked/)
        expect(adapter.declaredSignature(resolved)).toBeUndefined()
        expect(() => certain(() => adapter.declaredSignature(resolved))).toThrow(/checker panicked/)
      } finally {
        checker.getBaseConstraintOfType = originalConstraint
        signature.getTarget = originalTarget
      }
    })
  })
})

/** T-P6-93: the signature a declaration writes itself, on a real project. */
describe("signatureOfDeclaration (T-P6-93)", () => {
  const DIR = "packages/front/test/fixtures/overload-implementations"
  function withFunctions<A>(use: (adapter: CheckerAdapter, declarations: (name: string) => readonly Node[]) => A): A {
    return withProject({ repoRoot: repositoryRoot(), tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles, errors }) => {
      expect(errors).toEqual([])
      const input = sourceFiles.find(({ fileName }) => fileName.endsWith("/overload-implementations/input.ts"))!
      const declarations = (name: string): readonly Node[] => {
        const found: Node[] = []
        input.forEachChild((node) => void (node.kind === SyntaxKind.FunctionDeclaration && (node as unknown as { name: Node }).name.getText(input) === name && found.push(node)))
        return found
      }
      return use(adapter, declarations)
    })
  }

  it("a function's one listed signature is its own, the same handle; an implementation's own is not among the overloads'", () => {
    withFunctions((adapter, declarations) => {
      const [plain] = declarations("sums")
      expect(adapter.callSignatures(adapter.typeAt(plain!)!)).toEqual([adapter.signatureOfDeclaration(plain!)])
      expect(adapter.callSignatures(adapter.typeAt(plain!)!)[0]).toBe(adapter.signatureOfDeclaration(plain!))
      const set = declarations("tally")
      const listed = adapter.callSignatures(adapter.typeAt(set[2]!)!)
      expect(listed).toHaveLength(2)
      expect(listed[0]).toBe(adapter.signatureOfDeclaration(set[0]!))
      expect(listed[1]).toBe(adapter.signatureOfDeclaration(set[1]!))
      const own = adapter.signatureOfDeclaration(set[2]!)!
      expect(listed).not.toContain(own)
      expect([adapter.typeText(adapter.parameterType(own, 1)!), adapter.typeText(adapter.signatureShape(own).returnType!)]).toEqual(["number | undefined", "number"])
    })
  })

  it("a contained panic is a typed miss for the adapter and a throw through `certain`", () => {
    withFunctions((adapter, declarations) => {
      const [plain] = declarations("sums")
      const checker = Checker.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
      const original = checker.getSignatureFromDeclaration!
      checker.getSignatureFromDeclaration = () => {
        throw new Error("injected checker panic")
      }
      try {
        expect(adapter.signatureOfDeclaration(plain!)).toBeUndefined()
        expect(() => certain(() => adapter.signatureOfDeclaration(plain!))).toThrow(/checker panicked/)
      } finally {
        checker.getSignatureFromDeclaration = original
      }
    })
  })
})

describe("the members of a union (T-P6-484)", () => {
  it("are asked for once, however often they are read, and again after a panic", () => {
    withFixture(({ adapter, typeOf }) => {
      const checker = Checker.prototype as unknown as { getTypeAtLocation: (...args: unknown[]) => object }
      const original = checker.getTypeAtLocation
      let asked = 0
      let panic = true
      checker.getTypeAtLocation = function (...args) {
        const answer = original.apply(this, args)
        // One node has one type, a list of nodes a list of them.
        for (const type of [answer].flat() as ({ getTypes: () => unknown } | undefined)[]) {
          if (type === undefined || Object.hasOwn(type, "getTypes")) continue
          const fetch = type.getTypes.bind(type)
          type.getTypes = () => {
            asked++
            if (panic) throw new Error("panic: injected")
            return fetch()
          }
        }
        return answer
      }
      try {
        const union = typeOf("unionValue")
        expect(() => certain(() => adapter.unionParts(union))).toThrow(/checker panicked/)
        panic = false
        for (let i = 0; i < 3; i++) expect(certain(() => adapter.unionParts(union)).map((part) => adapter.typeText(part)).toSorted()).toEqual(['"a"', '"b"'])
        expect(asked).toBe(2)
      } finally {
        checker.getTypeAtLocation = original
      }
    })
  })
})

/** T-P6-505: what TypeScript 7.1 answers in another way than 7.0, so that the adapter says the same of both. */
describe("one meaning for TypeScript 7.0 and 7.1 (T-P6-505)", () => {
  /** `run` while each type of a node is what `change` makes of it. */
  function withTypes<A>(change: (type: Record<string, unknown>) => unknown, run: () => A): A {
    const checker = Checker.prototype as unknown as { getTypeAtLocation: (...args: unknown[]) => unknown }
    const original = checker.getTypeAtLocation
    checker.getTypeAtLocation = function (...args) {
      const answer = original.apply(this, args)
      return Array.isArray(answer) ? answer.map((type) => (type === undefined ? type : change(type as Record<string, unknown>))) : answer === undefined ? answer : change(answer as Record<string, unknown>)
    }
    try {
      return run()
    } finally {
      checker.getTypeAtLocation = original
    }
  }

  it.each(["baseTypes", "conditionalCheckType", "substitutionBase"] as const)("a type that has no target, checked type or base is not asked for it: %s", (question) => {
    withFixture(({ adapter, typeOf }) => {
      const throws = (): never => {
        throw new Error("the type has none")
      }
      const type = withTypes((type) => Object.defineProperties(type, { getTarget: { value: throws }, getCheckType: { value: throws }, getBaseType: { value: throws } }), () => typeOf("unionValue"))
      const answer = certain(() => adapter[question](type))
      expect(answer ?? []).toEqual([])
    })
  })

  it.each<[string, unknown, boolean]>([
    ["the type of 1e999", { value: Infinity }, true],
    ["the type of -1e999", { value: -Infinity }, true],
    ["a finite literal", { value: 5 }, false],
    ["a text that says so", { value: "Infinity" }, false],
  ])("a literal without a finite value is no answer, by the cause that 7.0 gives: %s", (_what, answer, refused) => {
    withFixture(({ adapter, nameOf }) => {
      const node = nameOf("unionValue")
      const ask = () => withTypes(() => answer, () => certain(() => adapter.typeAt(node)))
      if (refused) expect(ask).toThrow(InfiniteLiteralTypeError)
      else expect(ask()).toBeDefined()
    })
  })

  it("nor is a list of types with one", () => {
    withFixture(({ adapter, nameOf }) => {
      const nodes = [nameOf("unionValue"), nameOf("constBinding")]
      let given = 0
      expect(() => withTypes((type) => (++given === 2 ? { value: Infinity } : type), () => certain(() => adapter.typesAt(nodes)))).toThrow(InfiniteLiteralTypeError)
    })
  })
})

/** T-FLOW-29 (C01.23): what a call's own type parameters stand for, and whether a declared type mentions one, on a real project. */
describe("typeArgumentsOf and mentionsTypeParameter (T-FLOW-29)", () => {
  function withCalls<A>(use: (fixture: { readonly adapter: CheckerAdapter; readonly callOf: (name: string) => Node }) => A): A {
    return withProject({ repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/generic-constraint/tsconfig.json" }, ({ adapter, sourceFiles, errors }) => {
      expect(errors).toEqual([])
      const input = sourceFiles.find(({ fileName }) => fileName.endsWith("/generic-constraint/input.ts"))!
      const callOf = (name: string): Node => {
        let call: Node | undefined
        input.forEachChild(function visit(node) {
          if (call !== undefined) return
          if (node.kind === SyntaxKind.VariableDeclaration && node.getText(input).startsWith(`${name} =`)) {
            node.forEachChild(function find(inner) {
              if (call !== undefined) return
              if (inner.kind === SyntaxKind.CallExpression) call = inner
              else inner.forEachChild(find)
            })
          } else node.forEachChild(visit)
        })
        if (call === undefined) throw new Error(`no call in ${name}`)
        return call
      }
      return use({ adapter, callOf })
    })
  }

  /** `name of the type parameter: text of what it stands for` for every own type parameter of the call in `name` (`?` for a miss). */
  const instantiation = (adapter: CheckerAdapter, call: Node): readonly string[] =>
    certain(() => adapter.typeArgumentsOf(adapter.resolvedSignature(call)!, call)).map(({ parameter, argument }) => `${adapter.typeText(parameter)}: ${argument === undefined ? "?" : adapter.typeText(argument)}`)

  it.each([
    // [declaration, what each own type parameter stands for]
    ["viaNested", ["T: Len"]],
    ["viaNestedPair", ["T: Len", "U: string"]],
    // The union member both sides share (`undefined`) is not where `T` is.
    ["viaNestedOption", ["T: Len"]],
    ["viaNestedMaker", ["T: Len"]],
    ["viaNestedBox", ["T: Len"]],
    ["viaNestedObject", ["T: Len"]],
    ["viaEither", ["T: readonly number[]", "U: Len"]],
    // `T | undefined` against `Len | undefined` says only that `T` holds `Len`: the exact place (`y: T`) says what it is, in either order.
    ["viaLooseFirst", ["T: Len | undefined"]],
    ["viaExactFirst", ["T: Len | undefined"]],
    // Explicit type arguments are the instantiation.
    ["viaConstrainedExplicit", ["T: Xss"]],
    ["viaHiddenExplicit", ["T: Len"]],
    // A type parameter that occurs nowhere a match reaches, or only in a union the instantiation merged with another member: a typed miss.
    ["viaHidden", ["T: ?"]],
    ["viaOptionalFree", ["T: ?"]],
    // A signature with no type parameters of its own.
    ["viaPlain", []],
    ["viaFill", []],
  ] as const)("%s: the own type parameters stand for %j", (name, expected) => {
    withCalls(({ adapter, callOf }) => {
      expect(instantiation(adapter, callOf(name))).toEqual(expected)
    })
  })

  it.each([
    // [declaration, parameter index, mentions an own type parameter of the declared signature]
    ["viaNested", 0, true],
    ["viaNestedPair", 0, true],
    ["viaNestedOption", 0, true],
    ["viaNestedMaker", 0, true],
    ["viaNestedBox", 0, true],
    ["viaNestedObject", 0, true],
    // Only through an index signature's value (no property, no signature).
    ["viaNestedIndex", 0, true],
    ["viaConstrained", 0, true],
    // A mapped type is taken to mention one (its template is not expanded).
    ["viaPartial", 0, true],
    ["viaHidden", 0, false],
    ["viaPlain", 0, false],
  ] as const)("%s: the declared parameter %i mentions an own type parameter: %s", (name, index, expected) => {
    withCalls(({ adapter, callOf }) => {
      const declared = adapter.declaredSignature(adapter.resolvedSignature(callOf(name))!)!
      const own = adapter.signatureShape(declared).typeParameters
      const param = adapter.parameterType(declared, index)!
      expect(certain(() => adapter.mentionsTypeParameter(param, own))).toBe(expected)
      // Only the type parameters it is asked about: none is mentioned when the list is empty.
      expect(adapter.mentionsTypeParameter(param, [])).toBe(name === "viaPartial")
    })
  })

  it("the instantiated parameter mentions no own type parameter: they are replaced there", () => {
    withCalls(({ adapter, callOf }) => {
      const resolved = adapter.resolvedSignature(callOf("viaNestedBox"))!
      const own = adapter.signatureShape(adapter.declaredSignature(resolved)!).typeParameters
      expect(adapter.mentionsTypeParameter(adapter.parameterType(resolved, 0)!, own)).toBe(false)
    })
  })

  it("a contained panic is a typed miss for the adapter and a throw through `certain`", () => {
    withCalls(({ adapter, callOf }) => {
      const call = callOf("viaNestedBox")
      const resolved = adapter.resolvedSignature(call)!
      const declared = adapter.declaredSignature(resolved)!
      const own = adapter.signatureShape(declared).typeParameters
      const param = adapter.parameterType(declared, 0)!
      const checker = Checker.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
      const original = checker.getTypeArguments!
      checker.getTypeArguments = () => {
        throw new Error("injected checker panic")
      }
      try {
        expect(adapter.typeArgumentsOf(resolved, call).map(({ argument }) => argument)).toEqual([undefined])
        expect(() => certain(() => adapter.typeArgumentsOf(resolved, call))).toThrow(/checker panicked/)
        expect(adapter.mentionsTypeParameter(param, own)).toBeUndefined()
        expect(() => certain(() => adapter.mentionsTypeParameter(param, own))).toThrow(/checker panicked/)
      } finally {
        checker.getTypeArguments = original
      }
    })
  })
})

/** The brands are closed (D-09 enforcement i, T-CHK-15): each ref carries a REQUIRED, unique brand key, so nothing weak (`{}`, a Symbol-shaped object, another kind of ref) is assignable. Asserted by `pnpm typecheck:packages`: an optional brand makes an `@ts-expect-error` below unused or a conditional type below wrong. */
describe("the ref brands are closed (type level)", () => {
  it("each brand is a required property, and the three are distinct", () => {
    // `{} extends T` holds exactly when every property of T is optional
    type EmptyIsRef<T> = {} extends T ? "optional" : "required"
    const asserted: [EmptyIsRef<TypeRef>, EmptyIsRef<SymbolRef>, EmptyIsRef<SignatureRef>] = ["required", "required", "required"]
    // @ts-expect-error `{}` is not a TypeRef
    const emptyType: TypeRef = {}
    // @ts-expect-error `{}` is not a SymbolRef
    const emptySymbol: SymbolRef = {}
    // @ts-expect-error `{}` is not a SignatureRef
    const emptySignature: SignatureRef = {}
    // @ts-expect-error a Symbol-shaped object is not a SymbolRef
    const symbolShape: SymbolRef = { name: "x", flags: 0, declarations: [] }
    const crossKinds = (type: TypeRef, symbol: SymbolRef, signature: SignatureRef): unknown[] => {
      // @ts-expect-error a TypeRef is not a SymbolRef
      const typeAsSymbol: SymbolRef = type
      // @ts-expect-error a SymbolRef is not a SignatureRef
      const symbolAsSignature: SignatureRef = symbol
      // @ts-expect-error a SignatureRef is not a TypeRef
      const signatureAsType: TypeRef = signature
      return [typeAsSymbol, symbolAsSignature, signatureAsType]
    }
    expect([asserted, emptyType, emptySymbol, emptySignature, symbolShape, crossKinds].length).toBe(6)
  })
})
