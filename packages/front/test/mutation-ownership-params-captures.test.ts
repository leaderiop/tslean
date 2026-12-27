// T-P2-133: R-Capture's syntactic scans (spec 007 §9, ADR-EL-012) at their own interface, in process. The write half
// (`scanCaptureMutations`): a closure that assigns, compound-assigns or updates a captured local is a TSL-E302 site; a
// write through the value (`o.x = …`) or to a name the closure does not capture is not. The target walk
// (`assignedIdentifiers`): every identifier that receives a new value, through parentheses and array/object
// destructuring, the logical and arithmetic compound assignments and `for … in/of` heads over an existing binding.
// The read half (`lateCapturedWrite`) with its default `mayCapture`: a write after the closure exists is reported.
import { afterAll, describe, expect, it } from "vitest"

import { assignedIdentifiers, captureRefusal, lateCapturedWrite, scanCaptureMutations } from "../src/ownership/captures.ts"
import type { BindingRef } from "../src/ownership/captures.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { closeKeptChecker, onKeptCheckerSync } from "./support/kept-checker.ts"

afterAll(closeKeptChecker)

/** The structural node the scans take (`captures.ts` reads only kind, text, positions, parent and children). */
type ScanNode = Parameters<typeof lateCapturedWrite>[0]

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/mutation-ownership-params-captures/tsconfig.json"

type Named = Node & { readonly name?: { readonly text?: string }; readonly initializer?: Node }

/** Runs `use` with the declaration `name` of the fixture: the initializer of an `export const`, or the function itself. */
function withCase<A>(name: string, use: (root: ScanNode) => A): A {
  return onKeptCheckerSync(() => withProject({ repoRoot: repositoryRoot(), tsconfig: TSCONFIG }, ({ sourceFiles }) => {
    const sf = sourceFiles.find((file) => file.fileName.endsWith("/mutation-ownership-params-captures/input.ts"))
    if (sf === undefined) throw new Error("fixture input.ts not found")
    let found: Node | undefined
    sf.forEachChild(function visit(node: Node) {
      if (found !== undefined) return
      const named = node as Named
      if (node.kind === SyntaxKind.VariableDeclaration && named.name?.text === name) found = named.initializer
      else if (node.kind === SyntaxKind.FunctionDeclaration && named.name?.text === name) found = node
      else node.forEachChild(visit)
    })
    if (found === undefined) throw new Error(`fixture case ${name} not found`)
    return use(found as unknown as ScanNode)
  }))
}

const scan = (name: string, captured: readonly string[]) => withCase(name, (root) => scanCaptureMutations(root, new Set(captured)))
const assigned = (name: string) => withCase(name, (root) => assignedIdentifiers(root).map((node) => node.text))

describe("scanCaptureMutations (the write half of R-Capture)", () => {
  it("reports one assignment per captured name and kind, in source order", () => {
    expect(scan("assignTwice", ["n"])).toEqual([{ name: "n", kind: "assign" }])
    expect(scan("assignTwoNames", ["n", "m"])).toEqual([
      { name: "n", kind: "assign" },
      { name: "m", kind: "assign" },
    ])
  })

  it("keeps the three kinds of one name apart", () => {
    expect(scan("everyKindOnce", ["n"])).toEqual([
      { name: "n", kind: "assign" },
      { name: "n", kind: "compound" },
      { name: "n", kind: "update" },
    ])
  })

  it("reports each arithmetic compound assignment", () => {
    expect(scan("everyCompound", ["a", "b", "c", "d", "e"])).toEqual(
      ["a", "b", "c", "d", "e"].map((name) => ({ name, kind: "compound" })),
    )
  })

  it("reports `++` and `--` in both positions, and no other unary operator", () => {
    expect(scan("everyUpdate", ["a", "b", "c", "d"])).toEqual(["a", "b", "c", "d"].map((name) => ({ name, kind: "update" })))
    expect(scan("everyUpdate", ["e", "f"])).toEqual([
      { name: "e", kind: "assign" },
      { name: "f", kind: "assign" },
    ])
  })

  it("ignores writes through the value, names it does not capture, and reads", () => {
    expect(scan("throughTheValue", ["o"])).toEqual([])
    expect(scan("assignTwoNames", ["k"])).toEqual([])
    expect(scan("assignTwoNames", ["m"])).toEqual([{ name: "m", kind: "assign" }])
    expect(scan("readsOnly", ["n", "m"])).toEqual([])
  })

  it("walks into nested statements of the lambda", () => {
    expect(scan("nested", ["n"])).toEqual([{ name: "n", kind: "compound" }])
  })

  it("words the TSL-E302 refusal with the captured name", () => {
    expect(captureRefusal("total")).toBe(
      'closure mutates captured local "total" (TSL-E302): JS mutates the shared binding; the model would observe a snapshot. Return the accumulated value instead.',
    )
  })
})

describe("assignedIdentifiers (the targets an assignment binds)", () => {
  it("sees through parentheses", () => {
    expect(assigned("parenthesized")).toEqual(["k", "n"])
  })

  it("collects the leaves of object destructuring: shorthand, renamed, nested and rest", () => {
    expect(assigned("objectPatterns")).toEqual(["a", "b", "c", "os"])
  })

  // A default inside a pattern (`[c = 1] = xs`, `{ x: a = 1 }`) is reached twice: once as the pattern's leaf, once as its
  // own `=` when the walk descends into the pattern. Callers compare symbols, so the repeat is harmless; the count pins
  // that both paths bind the left side and never the default value.
  it("collects the leaves of array destructuring, the default's left side, and not a property target", () => {
    expect(assigned("arrayPatterns")).toEqual(["a", "b", "xs", "c", "c", "d"])
  })

  it("collects a renamed property with a default and a shorthand with a default", () => {
    expect(assigned("propertyDefaults")).toEqual(["a", "a", "b"])
  })

  it("collects a `for … in/of` head over an existing binding, and not a declared one", () => {
    expect(assigned("loopHeads")).toEqual(["k", "k", "i"])
  })

  it("collects the logical and exponent compound assignments", () => {
    expect(assigned("logicalAndCompound")).toEqual(["a", "b", "c", "d"])
  })

  it("ignores comparisons, arithmetic, negation and writes through a value", () => {
    expect(assigned("notAssignments")).toEqual([])
  })
})

describe("lateCapturedWrite with the default mayCapture", () => {
  /** Resolves an identifier by name to the variable declaration of the same name inside `root` (the fixture shadows nothing). */
  const symbols = (root: ScanNode) => {
    const declarations = new Map<string, ScanNode>()
    root.forEachChild(function visit(node: ScanNode) {
      const named = node as ScanNode & { readonly name?: { readonly text?: string } }
      if (node.kind === SyntaxKind.VariableDeclaration && named.name?.text !== undefined) declarations.set(named.name.text, node)
      node.forEachChild(visit)
    })
    return (node: ScanNode): BindingRef | undefined => {
      const declaration = declarations.get(node.text ?? "")
      return declaration === undefined ? undefined : { id: declaration.pos, declaration }
    }
  }
  const lambdaIn = (root: ScanNode): ScanNode => {
    let lambda: ScanNode | undefined
    root.forEachChild(function visit(node: ScanNode) {
      if (lambda === undefined && node.kind === SyntaxKind.ArrowFunction) lambda = node
      else node.forEachChild(visit)
    })
    if (lambda === undefined) throw new Error("no arrow function in the case")
    return lambda
  }

  it("reports a write after the closure exists", () => {
    const late = withCase("lateAfter", (root) => {
      const found = lateCapturedWrite(lambdaIn(root), symbols(root), false)
      return found === undefined ? undefined : { name: found.name, reason: found.reason, write: found.write.text }
    })
    expect(late).toEqual({ name: "late", reason: "after", write: "late" })
  })

  it("accepts writes that all precede the closure, and a closure consumed in place", () => {
    expect(withCase("earlyOnly", (root) => lateCapturedWrite(lambdaIn(root), symbols(root), false))).toBeUndefined()
    expect(withCase("lateAfter", (root) => lateCapturedWrite(lambdaIn(root), symbols(root), true))).toBeUndefined()
  })
})
