import { describe, expect, it } from "vitest"

import type { TsirType } from "@ts-lean/tsir"
import {
  checkCollision,
  ManglingCollision,
  mangleIdent,
  needsEscaping,
  typeNs,
  valueNs,
} from "../src/names.ts"
import {
  checkModuleCollision,
  currentLeanRoot,
  leanRootProblem,
  moduleFiles,
  moduleNamespace,
  namespacePrefix,
  withLeanRoot,
} from "../src/layout.ts"
import { declLeanName, isEmitterVocabulary } from "../src/fresh-names.ts"
import { externalNamespace } from "../src/externals.ts"
import { shapesNamespace } from "../src/shapes.ts"
import { oracleModule, oracleNamespace } from "../src/oracle.ts"

describe("name mangling: keywords", () => {
  it("escapes Lean keywords with guillemets", () => {
    expect(mangleIdent("from")).toBe("«from»")
    expect(mangleIdent("at")).toBe("«at»")
    expect(mangleIdent("end")).toBe("«end»")
    expect(mangleIdent("match")).toBe("«match»")
    expect(mangleIdent("let")).toBe("«let»")
    expect(mangleIdent("do")).toBe("«do»")
    expect(mangleIdent("fun")).toBe("«fun»")
    expect(mangleIdent("def")).toBe("«def»")
  })

  it("leaves non-keyword identifiers unchanged", () => {
    expect(mangleIdent("foo")).toBe("foo")
    expect(mangleIdent("map")).toBe("map")
    expect(mangleIdent("filterImpl")).toBe("filterImpl")
    expect(mangleIdent("_private")).toBe("_private")
    expect(mangleIdent("x'")).toBe("x'")
  })
})

describe("name mangling: unicode identifiers", () => {
  it("passes Greek and subscript identifiers through", () => {
    expect(mangleIdent("α")).toBe("α")
    expect(mangleIdent("x₀")).toBe("x₀")
    expect(mangleIdent("𝒜")).toBe("𝒜")
  })

  it("escapes identifiers with special characters", () => {
    expect(mangleIdent("my-var")).toBe("«my-var»")
    expect(mangleIdent("a.b")).toBe("«a.b»")
    expect(mangleIdent("a b")).toBe("«a b»")
  })
})

describe("type and value namespaces", () => {
  it("type keeps plain name, value gets .value suffix", () => {
    expect(typeNs("Foo")).toBe("Foo")
    expect(valueNs("Foo")).toBe("Foo.value")
  })

  it("escapes keywords in both namespaces", () => {
    expect(typeNs("from")).toBe("«from»")
    expect(valueNs("from")).toBe("«from».value")
  })
})

describe("collision detection", () => {
  it("spells two distinct TS ids apart, so no mangled collision arises (T-P2-46)", () => {
    // Before T-P2-46 the name `«from»` (a quoted field) was emitted as itself,
    // colliding with the keyword `from` quoted; the quotes are now escaped.
    expect(mangleIdent("«from»")).toBe("«⟪00AB⟫from⟪00BB⟫»")
    expect(() => checkCollision("from", "«from»", "«from»")).not.toThrow(ManglingCollision)
  })

  it("allows identical names (same TS id, not a collision)", () => {
    expect(() => checkCollision("foo", "foo", "foo")).not.toThrow()
  })
})

describe("module layout", () => {
  it("produces Types/Funs/FunsExternal_Template per module", () => {
    const files = moduleFiles("apps/ledger-service.ts")
    expect(files.types).toBe("apps/ledger-service/Types.lean")
    expect(files.funs).toBe("apps/ledger-service/Funs.lean")
    expect(files.externals).toBe("apps/ledger-service/FunsExternal_Template.lean")
  })

  it("generates TsLeanCorpus.<PascalPath> namespace per module", () => {
    expect(namespacePrefix("apps/ledger-service.ts")).toBe("TsLeanCorpus.Apps.LedgerService")
    expect(namespacePrefix("lib/util.ts")).toBe("TsLeanCorpus.Lib.Util")
  })

  it("distinguishes two modules with the same basename", () => {
    expect(namespacePrefix("apps/a/util.ts")).not.toBe(namespacePrefix("lib/b/util.ts"))
    expect(() => checkModuleCollision("apps/a/util.ts", "lib/b/util.ts")).not.toThrow()
  })

  it("handles single-segment module paths", () => {
    expect(namespacePrefix("input.ts")).toBe("TsLeanCorpus.Input")
    const files = moduleFiles("input.ts")
    expect(files.types).toBe("input/Types.lean")
  })
})

describe("the root namespace of the generated Lean (T-P2-43)", () => {
  it("is TsLeanCorpus by default, and every generated name follows withLeanRoot while it runs", () => {
    expect(currentLeanRoot()).toBe("TsLeanCorpus")
    expect(externalNamespace()).toBe("TsLeanCorpus.External")
    const inside = withLeanRoot("MyProj", () => ({
      prefix: namespacePrefix("lib/util.ts"),
      external: externalNamespace(),
      shapes: shapesNamespace(),
      oracle: oracleNamespace("lib/util.ts"),
      oracleModule: oracleModule("lib/util.ts"),
    }))
    expect(inside).toEqual({
      prefix: "MyProj.Lib.Util",
      external: "MyProj.External",
      shapes: "MyProj.Shapes",
      oracle: "MyProj.Oracle.Lib.Util",
      oracleModule: "MyProj.Lib.Util.Oracle",
    })
    // Restored afterwards, also when the translation throws.
    expect(namespacePrefix("lib/util.ts")).toBe("TsLeanCorpus.Lib.Util")
    expect(() => withLeanRoot("Other", () => {
      throw new Error("boom")
    })).toThrow("boom")
    expect(currentLeanRoot()).toBe("TsLeanCorpus")
    // An asynchronous translation would outlive the root it was given.
    expect(() => withLeanRoot("Other", async () => "late")).toThrow("emit must be synchronous")
    expect(currentLeanRoot()).toBe("TsLeanCorpus")
  })

  it("a source name spelled like the root is named apart, as the default root is", () => {
    expect(isEmitterVocabulary("MyProj")).toBe(false)
    expect(declLeanName("MyProj")).toBe("MyProj")
    withLeanRoot("MyProj", () => {
      expect(isEmitterVocabulary("MyProj")).toBe(true)
      expect(declLeanName("MyProj")).toBe("MyProj'")
    })
    expect(declLeanName("TsLeanCorpus")).toBe("TsLeanCorpus'")
  })

  it("refuses a root that is not one capitalised identifier, or is reserved", () => {
    expect(leanRootProblem("MyProj")).toBeNull()
    for (const bad of ["myProj", "My.Proj", "", "My-Proj", "TsLean", "Lean", "Init", "Option", "Type"]) {
      expect(leanRootProblem(bad), bad).not.toBeNull()
      expect(() => withLeanRoot(bad, () => 0), bad).toThrow()
    }
  })
})
