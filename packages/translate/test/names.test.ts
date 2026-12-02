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
  DEFAULT_LEAN_ROOT,
  checkModuleCollision,
  leanNames,
  leanRootProblem,
  leanModuleAndFile,
  namespacePrefix,
} from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"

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
  it("generates TsLeanCorpus.<PascalPath> namespace per module", () => {
    expect(namespacePrefix("apps/ledger-service.ts", DEFAULT_LEAN_ROOT)).toBe("TsLeanCorpus.Apps.LedgerService")
    expect(namespacePrefix("lib/util.ts", DEFAULT_LEAN_ROOT)).toBe("TsLeanCorpus.Lib.Util")
  })

  it("names the Lean module and its file", () => {
    expect(leanModuleAndFile("apps/ledger-service.ts", "TsLeanCorpus")).toEqual({ lean: "TsLeanCorpus.Apps.LedgerService", file: "TsLeanCorpus/Apps/LedgerService.lean" })
    expect(leanModuleAndFile("input.ts", "MyProj")).toEqual({ lean: "MyProj.Input", file: "MyProj/Input.lean" })
  })

  it("distinguishes two modules with the same basename", () => {
    expect(namespacePrefix("apps/a/util.ts", DEFAULT_LEAN_ROOT)).not.toBe(namespacePrefix("lib/b/util.ts", DEFAULT_LEAN_ROOT))
    expect(() => checkModuleCollision("apps/a/util.ts", "lib/b/util.ts")).not.toThrow()
  })

  it("handles single-segment module paths", () => {
    expect(namespacePrefix("input.ts", DEFAULT_LEAN_ROOT)).toBe("TsLeanCorpus.Input")
  })
})

describe("the root namespace of the generated Lean (T-P2-43)", () => {
  const program = indexProgram([])

  it("is a field of the names a translation owns: two roots coexist, none is global", () => {
    const mine = leanNames(program, "MyProj")
    const corpus = leanNames(program, DEFAULT_LEAN_ROOT)
    expect(corpus.external).toBe("TsLeanCorpus.External")
    expect({
      prefix: mine.module("lib/util.ts").lean,
      external: mine.external,
      shapes: mine.shapes,
      oracle: mine.oracleNamespace("lib/util.ts"),
      oracleModule: mine.oracleModule("lib/util.ts"),
      oracleRoot: mine.oracleRoot,
    }).toEqual({
      prefix: "MyProj.Lib.Util",
      external: "MyProj.External",
      shapes: "MyProj.Shapes",
      oracle: "MyProj.Oracle.Lib.Util",
      oracleModule: "MyProj.Lib.Util.Oracle",
      oracleRoot: "MyProj.Oracle",
    })
    // Built after `mine`, and used while it is alive: untouched by it.
    expect(corpus.module("lib/util.ts").lean).toBe("TsLeanCorpus.Lib.Util")
    expect(namespacePrefix("lib/util.ts", DEFAULT_LEAN_ROOT)).toBe("TsLeanCorpus.Lib.Util")
  })

  it("a source name spelled like the root is named apart, as the default root is", () => {
    const mine = leanNames(program, "MyProj")
    const corpus = leanNames(program, DEFAULT_LEAN_ROOT)
    expect(corpus.isVocabulary("MyProj")).toBe(false)
    expect(corpus.site("v:m.ts#MyProj")).toBe("MyProj")
    expect(mine.isVocabulary("MyProj")).toBe(true)
    expect(mine.site("v:m.ts#MyProj")).toBe("MyProj'")
    expect(corpus.site("v:m.ts#TsLeanCorpus")).toBe("TsLeanCorpus'")
    // The default root is only a name the corpus uses: not vocabulary under another root.
    expect(mine.isVocabulary("TsLeanCorpus")).toBe(false)
  })

  it("refuses a root that is not one capitalised identifier, or is reserved", () => {
    expect(leanRootProblem("MyProj")).toBeNull()
    for (const bad of ["myProj", "My.Proj", "", "My-Proj", "TsLean", "Lean", "Init", "Option", "Type"]) {
      expect(leanRootProblem(bad), bad).not.toBeNull()
      expect(() => leanNames(program, bad), bad).toThrow()
    }
  })
})
