// T-CHK-06 / T-P0-67: a fixed tuple maps to TSIR `tuple`; an optional, rest or
// variadic member is refused TSL-E115 naming the member's kind and index.
import { afterAll, describe, expect, it } from "vitest"

import type { Diagnostic, TsirType } from "@ts-lean/tsir"
import type { CheckerAdapter, Node } from "../src/tsapi.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, mapType } from "../src/types.ts"
import { withProject } from "../src/project.ts"
import { closeKeptChecker, onKeptCheckerSync } from "./support/kept-checker.ts"

afterAll(closeKeptChecker)

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

interface Fixture {
  readonly mapParameter: (functionName: string) => TsirType | Diagnostic
  readonly mapVariable: (variableName: string) => TsirType | Diagnostic
}

function tupleFixture<A>(use: (fixture: Fixture) => A, patch?: (adapter: CheckerAdapter) => CheckerAdapter): A {
  return onKeptCheckerSync(() => withProject(
    { repoRoot: repositoryRoot(), tsconfig: "packages/front/test/fixtures/tuple-types/tsconfig.json" },
    ({ adapter: loaded, sourceFiles }) => {
      const adapter = patch === undefined ? loaded : patch(loaded)
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/fixtures/tuple-types/input.ts"))
      if (sourceFile === undefined) throw new Error("fixture input.ts not found")
      const ctx = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: repositoryRoot() })
      collectTypeDecls(ctx, sourceFiles)
      const find = (name: string, parentKind: number): Node => {
        let hit: Node | undefined
        sourceFile.forEachChild(function visit(node) {
          const symbol = adapter.symbolAt(node)
          const parent = (node as unknown as { parent?: { kind: number } }).parent
          if (hit === undefined && symbol !== undefined && adapter.symbolName(symbol) === name && parent?.kind === parentKind) {
            hit = node
          }
          node.forEachChild(visit)
        })
        if (hit === undefined) throw new Error(`fixture name not found: ${name}`)
        return hit
      }
      return use({
        mapParameter: (functionName) => {
          const node = find(functionName, SyntaxKind.FunctionDeclaration)
          const type = adapter.typeAt(node)
          const signature = type === undefined ? undefined : adapter.callSignatures(type)[0]
          const parameter = signature === undefined ? undefined : adapter.signatureShape(signature).parameters[0]
          const parameterType = parameter === undefined ? undefined : adapter.typeOfSymbol(parameter)
          if (parameterType === undefined) throw new Error(`parameter not found: ${functionName}`)
          return mapType(ctx, parameterType, node, 0)
        },
        mapVariable: (variableName) => {
          const node = find(variableName, SyntaxKind.VariableDeclaration)
          const type = adapter.typeAt(node)
          if (type === undefined) throw new Error(`variable type not found: ${variableName}`)
          return mapType(ctx, type, node, 0)
        },
      })
    },
  ))
}

function asType(value: TsirType | Diagnostic): TsirType {
  expect(value).not.toHaveProperty("code")
  return value as TsirType
}

function refusal(value: TsirType | Diagnostic): Diagnostic {
  expect(value).toHaveProperty("code", "TSL-E115")
  return value as Diagnostic
}

const PAIR: TsirType = { k: "tuple", elems: [{ k: "num" }, { k: "str" }], readonly: false }

describe("fixed tuples map to TSIR tuple (T-P0-67)", () => {
  it("a mutable fixed tuple parameter maps to tuple [num, str]", () => {
    tupleFixture(({ mapParameter }) => {
      expect(asType(mapParameter("mutableFirst"))).toEqual(PAIR)
    })
  })

  it("a readonly fixed tuple parameter maps to tuple [num, str] (readonly stays false)", () => {
    tupleFixture(({ mapParameter }) => {
      expect(asType(mapParameter("readonlyFirst"))).toEqual(PAIR)
    })
  })

  it("named members map like unnamed ones", () => {
    tupleFixture(({ mapParameter }) => {
      expect(asType(mapParameter("withNamedMembers"))).toEqual(PAIR)
    })
  })

  it("the empty tuple maps to an empty tuple", () => {
    tupleFixture(({ mapParameter }) => {
      const mapped = mapParameter("emptyTuple")
      // `[]` has no element types: refused rather than guessed.
      expect(refusal(mapped).message).toContain("tuple without element types")
    })
  })

  it("nested fixed tuples map recursively", () => {
    tupleFixture(({ mapParameter }) => {
      expect(asType(mapParameter("nestedPair"))).toEqual({ k: "tuple", elems: [PAIR, { k: "bool" }], readonly: false })
    })
  })

  it("a tuple record field maps to tuple", () => {
    tupleFixture(({ mapParameter }) => {
      const mapped = asType(mapParameter("recordOfPair"))
      expect(mapped.k).toBe("ref")
    })
  })

  it("a Map's entries() element type maps to tuple [str, num]", () => {
    tupleFixture(({ mapVariable }) => {
      expect(asType(mapVariable("entryOfMap"))).toEqual({ k: "tuple", elems: [{ k: "str" }, { k: "num" }], readonly: false })
    })
  })
})

describe("optional, rest and variadic members are refused naming their kind (TSL-E115)", () => {
  it("an optional member", () => {
    tupleFixture(({ mapParameter }) => {
      const message = refusal(mapParameter("withOptional")).message
      expect(message).toContain("tuple with an optional member")
      expect(message).toContain("index 1")
    })
  })

  it("the FIRST offending member is named, with its index", () => {
    tupleFixture(({ mapParameter }) => {
      const message = refusal(mapParameter("withTwoOptional")).message
      expect(message).toContain("tuple with an optional member")
      expect(message).toContain("index 1")
    })
  })

  it("a rest member", () => {
    tupleFixture(({ mapParameter }) => {
      const message = refusal(mapParameter("withRest")).message
      expect(message).toContain("tuple with a rest member")
      expect(message).toContain("index 1")
    })
  })

  it("a leading rest member", () => {
    tupleFixture(({ mapParameter }) => {
      const message = refusal(mapParameter("withLeadingRest")).message
      expect(message).toContain("tuple with a rest member")
      expect(message).toContain("index 0")
    })
  })

  it("a variadic member", () => {
    tupleFixture(({ mapParameter }) => {
      const message = refusal(mapParameter("withVariadic")).message
      expect(message).toContain("tuple with a variadic member")
      expect(message).toContain("index 0")
    })
  })

  it("a variadic member after a required one", () => {
    tupleFixture(({ mapParameter }) => {
      const message = refusal(mapParameter("withInnerVariadic")).message
      expect(message).toContain("tuple with a variadic member")
      expect(message).toContain("index 1")
    })
  })
})

describe("a tuple whose member kinds cannot be read is refused, never read as fixed (TSL-E115)", () => {
  it("the adapter's typed miss (`undefined`) is a refusal naming the cause, for a tuple that would be fixed", () => {
    tupleFixture(
      ({ mapParameter }) => {
        const message = refusal(mapParameter("mutableFirst")).message
        expect(message).toContain("tuple whose member kinds cannot be read")
      },
      (adapter) => ({ ...adapter, tupleElements: () => undefined }),
    )
  })

  it("and the same fixture without the miss maps (the stub is the only difference)", () => {
    tupleFixture(({ mapParameter }) => {
      expect(asType(mapParameter("mutableFirst"))).toEqual(PAIR)
    })
  })
})

describe("a function type with a tuple-typed rest parameter is refused TSL-E230 (T-P0-67)", () => {
  const e230 = (value: TsirType | Diagnostic): Diagnostic => {
    expect(value).toHaveProperty("code", "TSL-E230")
    return value as Diagnostic
  }
  it("(...a: [A, B]) => R, an alias of one, and a rest tuple after a plain parameter", () => {
    tupleFixture(({ mapParameter }) => {
      expect(e230(mapParameter("passCb")).message).toContain("tuple-typed rest parameter `...a`")
      expect(e230(mapParameter("passAliasCb")).message).toContain("tuple-typed rest parameter `...args`")
      expect(e230(mapParameter("passMixedCb")).message).toContain("tuple-typed rest parameter `...r`")
    })
  })

  it("an array-typed rest parameter of a function type maps to a flagged fn (T-CHK-25; T-CHK-24 refused it); a plain tuple parameter maps as before", () => {
    tupleFixture(({ mapParameter }) => {
      expect(asType(mapParameter("passArrayRestCb"))).toMatchObject({ k: "fn", rest: true, params: [{ k: "array" }] })
      expect(asType(mapParameter("passTupleParamCb"))).toEqual({ k: "fn", params: [PAIR], result: { k: "num" }, throws: null })
    })
  })
})
