import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { relateArgument, type Relation } from "../src/lower/call-flows.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind, probeNativeReads, type Node } from "../src/tsapi.ts"
import { collectTypeDecls, createTypeMapContext, withDetachedMapper } from "../src/types.ts"
import { extractCached, memoInTests, type Extraction } from "./support/extract-cache.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"
import { stackOfNames } from "./support/whole-stack.ts"

/** T-P6-206: a type is the library's `Set`, `Map`, `Iterable`, … only when the library declares it, never by its name. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/library-container-names"
afterAll(closeKeptChecker)

const STR = { k: "str" }
const NUM = { k: "num" }

function readerOf(extraction: Extraction, dir: string) {
  const functions = extraction.program.modules.flatMap((m) => m.functions)
  return {
    outcome: (file: string, name: string): string => {
      const row = extraction.outcomes.find((o) => o.decl === `v:${dir}${file}#${name}` || o.decl === `t:${dir}${file}#${name}`)
      return row === undefined ? "absent" : [row.status, ...row.codes].join(" ")
    },
    /** The type of the value the last statement of a function returns. */
    returnedBy: (file: string, name: string) => (functions.find((f) => f.id === `v:${dir}${file}#${name}`)?.body.at(-1) as { readonly value?: { readonly type?: unknown } } | undefined)?.value?.type,
    parameterOf: (file: string, name: string) => functions.find((f) => f.id === `v:${dir}${file}#${name}`)?.params[0]?.type,
    /** The fields of the record a type refers to. */
    fieldsOf: (type: unknown): readonly string[] | undefined => {
      const decl = extraction.program.modules.flatMap((m) => m.types).find((d) => d.id === (type as { readonly decl?: string } | undefined)?.decl)
      return decl?.k === "record" ? decl.fields.map((f) => f.name).sort() : undefined
    },
  }
}

describe("a type of the program that shares a name with one of the library is what the program declares (T-P6-206)", () => {
  let read!: ReturnType<typeof readerOf>
  beforeEach(async () => {
    read = readerOf(await extractCached(`${DIR}/tsconfig.json`, REPO), `${DIR}/`)
  })

  it.each([
    ["setSize", ["size", "v"]],
    ["mapSize", ["k", "size", "v"]],
    ["readonlySetSize", ["size", "v"]],
    ["readonlyMapSize", ["k", "size", "v"]],
    ["arrayLength", ["length", "v"]],
    ["readonlyArrayLength", ["length", "v"]],
    ["promiseNow", ["now"]],
    ["iterableFirst", ["first"]],
    ["dateYear", ["year"]],
    ["regExpSource", ["source"]],
    ["setAlias", ["size", "v"]],
    ["mapAlias", ["k", "size", "v"]],
    ["setNested", ["size", "v"]],
    ["otherSet", ["size", "v"]],
    ["otherMap", ["k", "size", "v"]],
    ["otherRecord", ["key", "value"]],
    ["otherAlias", ["size", "v"]],
    ["otherNested", ["size", "v"]],
  ])("%s takes a record of %j", (name, fields) => {
    expect(read.outcome("input.ts", name)).toBe("extracted")
    expect(read.fieldsOf(read.parameterOf("input.ts", name))).toEqual(fields)
  })

  it("so does a field, an element, an option, a result and a member of a union", () => {
    for (const name of ["setField", "mapField", "setElement", "setOption", "setResult", "promiseResult", "dateUnion", "matchUnion"]) expect(read.outcome("input.ts", name), name).toBe("extracted")
    const list = read.parameterOf("input.ts", "setElement") as { readonly k: string; readonly elem: unknown }
    expect(list.k).toBe("array")
    expect(read.fieldsOf(list.elem)).toEqual(["size", "v"])
    const option = read.parameterOf("input.ts", "setOption") as { readonly k: string; readonly some: unknown }
    expect(option.k).toBe("option")
    expect(read.fieldsOf(option.some)).toEqual(["size", "v"])
  })

  it("only the library's `Promise` is one a function returns without being async", () => {
    expect(read.outcome("input.ts", "libraryPromise")).toBe("refused TSL-E406")
    expect(read.outcome("input.ts", "libraryIterator")).not.toContain("TSL-E406")
  })

  it("the empty list an async function returns is of the type its result declares", () => {
    for (const name of ["returned", "satisfied"]) expect(read.returnedBy("input.ts", name), name).toEqual({ k: "array", elem: NUM, readonly: false })
  })

  it("a member-less type is labelled with its name", () => {
    expect(read.parameterOf("input.ts", "handled")).toMatchObject({ k: "lib", model: "lib:ts/Handle#type" })
  })

  it("a class is its record, and a generic one stays refused", () => {
    expect(read.fieldsOf(read.parameterOf("classes.ts", "mapSize"))).toEqual(["size"])
    expect(read.fieldsOf(read.parameterOf("classes.ts", "dateYear"))).toEqual(["year"])
    expect(read.outcome("classes.ts", "setSize")).toBe("refused TSL-E107")
  })

  it("the library's own stay the library's", () => {
    expect(read.parameterOf("input.ts", "librarySet")).toEqual({ k: "set", elem: STR })
    expect(read.parameterOf("input.ts", "libraryMap")).toMatchObject({ k: "map", key: STR, value: { k: "ref" } })
    expect(read.parameterOf("input.ts", "libraryMap")).not.toHaveProperty("plain")
    expect(read.parameterOf("input.ts", "libraryRecord")).toEqual({ k: "map", key: STR, value: NUM, plain: true })
    expect(read.parameterOf("input.ts", "libraryArray")).toEqual({ k: "array", elem: STR, readonly: true })
    expect(read.parameterOf("input.ts", "libraryMutableArray")).toEqual({ k: "array", elem: STR, readonly: false })
    for (const name of ["libraryDate", "libraryDateUnion"]) expect(read.outcome("input.ts", name), name).toBe("extracted")
  })
})

describe("a type the program merges with the library's stays the library's, without the members the program adds (T-P6-206)", () => {
  let read!: ReturnType<typeof readerOf>
  beforeEach(async () => {
    read = readerOf(await extractCached(`${DIR}/merged/tsconfig.json`, REPO), `${DIR}/merged/`)
  })

  it("in a script and by `declare global`", () => {
    expect(read.parameterOf("script.ts", "setSize")).toEqual({ k: "set", elem: STR })
    expect(read.parameterOf("script.ts", "setAlias")).toEqual({ k: "set", elem: STR })
    expect(read.parameterOf("script.ts", "mapSize")).toEqual({ k: "map", key: STR, value: NUM })
    expect(read.outcome("script.ts", "setMade")).toBe("extracted")
    expect(read.parameterOf("module.ts", "readonlySetSize")).toEqual({ k: "set", elem: STR })
    expect(read.parameterOf("module.ts", "readonlyMapSize")).toEqual({ k: "map", key: STR, value: NUM })
  })

  it.each([
    "arrayLength", "arrayCall", "tupleLength", "textLength", "textOption", "recordField", "recordOption", "taggedField", "taggedTag", "instanceField", "libraryRecord", "libraryRecordOption", "accessor", "packageTag", "halfNarrowed", "plainField",
    "unionLength", "unionOptionLength", "enumLength", "heldLength", "tagLength", "keyLength", "elementLength", "fieldPattern", "tagPattern", "narrowedPattern", "libraryPattern",
  ])("%s, a read of a member of the library or of a record, is extracted", (name) => {
    expect(read.outcome("module.ts", name)).toBe("extracted")
  })

  it("a member of the program's own class keeps the refusal of its own, also through an option", () => {
    expect(read.outcome("module.ts", "accessorOption")).toBe("refused TSL-E310")
  })

  it("`this` in a class has the members of the class, and none the program adds", () => {
    expect(read.outcome("module.ts", "Pt.quadrupled")).toBe("extracted")
    expect(read.outcome("module.ts", "Pt.added")).toBe("refused TSL-E214")
  })

  it("a regular expression and a match array are modelled where the library alone declares them", () => {
    for (const name of ["pattern", "matchCount", "dateUnion"]) expect(read.outcome("module.ts", name), name).toMatch(/^refused /)
  })

  const ADDED: readonly (readonly [string, string])[] = [
    ["script.ts", "setExtra"], ["script.ts", "mapExtra"],
    ...["readonlySetExtra", "readonlyMapExtra", "arrayExtra", "arrayOptionExtra", "tupleExtra", "textExtra", "literalExtra", "numberExtra", "booleanExtra", "bigintExtra", "recordExtra", "recordOptionExtra", "taggedExtra", "instanceExtra", "halfExtra", "plainExtra"].map((name) => ["module.ts", name] as const),
  ]
  const PRIMITIVE = [
    "unionExtra", "unionOptionExtra", "unionNullExtra", "unionAssertedExtra", "enumExtra", "enumOptionExtra", "enumMemberExtra", "singleEnumExtra", "heldExtra", "elementExtra", "loopExtra", "tagExtra", "keyExtra", "castExtra", "chosenExtra", "templateExtra", "inheritedExtra", "inheritedTextExtra", "inheritedEnumExtra", "mixedExtra", "unionObjectExtra",
  ]
  it.each(PRIMITIVE)("%s, a read of a member the program adds to what holds a primitive, is refused TSL-E214", (name) => {
    expect(read.outcome("module.ts", name)).toBe("refused TSL-E214")
  })

  it.each([
    "patternExtra", "patternRenamedExtra", "patternQuotedExtra", "patternLetExtra", "patternParameterExtra", "patternCallbackExtra", "patternNestedExtra", "patternElementExtra", "patternTaggedExtra", "patternHalfExtra", "patternLibraryMember",
  ])("%s, a destructuring of a member that is no field of the record, is refused TSL-E214", (name) => {
    expect(read.outcome("module.ts", name)).toBe("refused TSL-E214")
  })

  it.each(ADDED)("%s %s, a read of a member the program adds, is refused TSL-E214", (file, name) => {
    expect(read.outcome(file, name)).toBe("refused TSL-E214")
  })

  it.each([
    "textDeclared", "litDeclared", "listDeclared", "pairDeclared", "setDeclared", "openDeclared", "openChosenDeclared", "recDeclared", "textOwnDeclared", "listOwnDeclared", "openOwnDeclared", "textBothLength", "listBothLength",
  ])("%s, a read of a member that a constituent of an intersection has, is extracted", (name) => {
    expect(read.outcome("module.ts", name)).toBe("extracted")
  })

  const INTERSECTION = ["textBothExtra", "textBothOwn", "litBothExtra", "listBothExtra", "listBothOwn", "pairBothExtra", "setBothExtra", "openBothOwn", "recBothOwn"]
  it.each(INTERSECTION)("%s, a read of a member the program adds that no constituent of an intersection declares, is refused TSL-E214", (name) => {
    expect(read.outcome("module.ts", name)).toBe("refused TSL-E214")
  })

  it.each([
    "heirText", "heirLit", "heirDeep", "heirOwn", "heirOwnDeep", "heirTextThenBool", "heirBoolThenText", "heirPicked", "heirViaPick", "heirKeyed", "heirList", "heirListDeep", "heirPair", "heirGroup", "heirObject", "heirPt", "optionDeclared", "optionHeir",
  ])("%s, a read of a member that a type extending one of the library or of a package declares, is extracted", (name) => {
    expect(read.outcome("module.ts", name)).toBe("extracted")
  })

  const HEIRS = [
    "heirTextExtra", "heirTextOption", "heirLitExtra", "heirLitBased", "heirDeepExtra", "heirOwnBased", "heirMergedExtra", "heirInnerExtra", "heirViaAliasExtra", "heirViaPickExtra", "heirPickedExtra", "heirPickedOtherExtra", "heirCopiedExtra", "heirWhenExtra", "heirBasedExtra", "heirEitherExtra", "heirListExtra", "heirListDeepExtra", "heirListBased", "heirPairExtra", "heirGroupExtra", "heirObjectExtra", "heirPtExtra", "optionExtra", "optionBasedExtra", "optionClaimExtra", "optionHeirExtra", "optionHeirBased",
  ]
  it.each(HEIRS)("%s, a read of an added member that a type of the program inherits, copies or claims, is refused TSL-E214", (name) => {
    expect(read.outcome("module.ts", name)).toBe("refused TSL-E214")
  })

  it.each(["symbolAt", "typeAt", "nonNullable", "unionParts", "intersectionParts", "baseConstraint", "typeSymbol", "properties", "propertyNamed", "memberDeclarations", "baseTypes"])("a panic at every `%s` of the check admits none", async (query) => {
    const asked = new RegExp(`at (?:Object\\.|FactSet\\.)?${query} `)
    let reads = 0
    probeNativeReads(() => {
      const stack = stackOfNames()
      if (!/refuseAddedMember|memberSources/.test(stack) || !asked.test(stack)) return
      reads += 1
      throw new Error("injected checker panic")
    })
    try {
      const faulted = readerOf(await onKeptChecker(() => extractProgram(`${DIR}/merged/tsconfig.json`, { repoRoot: REPO })), `${DIR}/merged/`)
      expect(reads).toBeGreaterThan(0)
      for (const [file, name] of [...ADDED, ...[...PRIMITIVE, ...INTERSECTION, ...HEIRS].map((name) => ["module.ts", name] as const)]) expect(faulted.outcome(file, name), name).toMatch(/^refused /)
    } finally {
      probeNativeReads(undefined)
    }
  })
})

describe("a class of a script that merges with an interface of the library makes the type the program's (T-P6-206)", () => {
  let read!: ReturnType<typeof readerOf>
  beforeEach(async () => {
    read = readerOf(await extractCached(`${DIR}/class/tsconfig.json`, REPO), `${DIR}/class/`)
  })

  it.each([
    ["SetAlias", "TSL-E115"], ["MapAlias", "TSL-E102"], ["setSize", "TSL-E115"], ["mapSize", "TSL-E102"], ["setAlias", "TSL-E115"], ["mapAlias", "TSL-E102"], ["arrayLength", "TSL-E104"], ["readonlyLength", "TSL-E104"],
  ])("%s is refused %s", (name, code) => {
    expect(read.outcome("input.ts", name)).toBe(`refused ${code}`)
  })

  it("a member the class declares is its own", () => {
    expect(read.outcome("input.ts", "claimedOwn")).toBe("extracted")
  })

  it("a type of the library that no class merges with stays the library's", () => {
    expect(read.parameterOf("input.ts", "librarySize")).toEqual({ k: "set", elem: STR })
    expect(read.parameterOf("input.ts", "libraryLength")).toEqual({ k: "array", elem: STR, readonly: false })
  })

  it("a class of the library itself, and a value of the program beside a type of the library, leave it the library's", async () => {
    const names = await withProject({ repoRoot: REPO, tsconfig: `${DIR}/class/tsconfig.json` }, ({ adapter, sourceFiles }) => {
      const found: Record<string, string | undefined> = {}
      const visit = (node: Node): void => {
        if (node.kind === SyntaxKind.Parameter) found[(node as unknown as { readonly name: { readonly text: string } }).name.text] = adapter.libraryTypeName(adapter.typeAt(node)!)
        node.forEachChild(visit)
      }
      sourceFiles.find((file) => file.fileName.endsWith("/class/input.ts"))!.forEachChild(visit)
      return found
    })
    expect(names).toEqual({ x: "Array", own: "Iterator", inner: "Iterator", beside: "Iterable", merged: undefined })
  })
})

describe("the relation of an argument to a parameter reads the library's containers by declaration (T-P6-206)", () => {
  /** The relation of the first argument of the call in each `const` of relation.ts to the parameter it is given to. */
  const relations = memoInTests(async () =>
    withProject({ repoRoot: REPO, tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles }): Readonly<Record<string, Relation>> => {
      const sourceFile = sourceFiles.find((file) => file.fileName.endsWith("/library-container-names/relation.ts"))!
      const types = createTypeMapContext({ adapter, sourceFile, sourceFiles, repoRoot: REPO })
      collectTypeDecls(types, sourceFiles)
      const found: Record<string, Relation> = {}
      let current = ""
      const visit = (node: Node): void => {
        if (node.kind === SyntaxKind.VariableDeclaration) current = (node as unknown as { readonly name: { readonly text: string } }).name.text
        if (node.kind === SyntaxKind.CallExpression) {
          const argument = (node as unknown as { readonly arguments: readonly Node[] }).arguments[0]!
          const given = adapter.typeAt(argument)!
          const taken = adapter.parameterType(adapter.resolvedSignature(node)!, 0)!
          found[current] = withDetachedMapper(types, (scratch) => relateArgument(adapter, types, scratch, given, scratch.map(given, argument), taken, argument))
        }
        node.forEachChild(visit)
      }
      sourceFile.forEachChild(visit)
      return found
    }),
  )

  it.each(["elements", "entries", "target", "keyed"])("%s: what a type of the program holds is not read from its type arguments", async (name) => {
    expect((await relations())[name]?.k).toBe("residual")
  })

  it("the values of a program's `Map` are those of its index signature, at every key of the parameter", async () => {
    const found = await relations()
    expect(found["values"]).toMatchObject({ k: "flow", path: "(value).(type argument 1)" })
    expect(found["property"]).toMatchObject({ k: "flow", path: "a.(type argument 1)" })
  })

  it("the library's own are read from theirs", async () => {
    const found = await relations()
    // Each entry of the map against `Len`, not the map against the iterable.
    expect(found["libraryEntries"]).toMatchObject({ k: "residual", typeText: "Len" })
    expect(found["libraryMap"]).toMatchObject({ k: "flow", path: "(value).(type argument 1)" })
    expect(found["libraryMapSafe"]).toEqual({ k: "related", rule: "R1" })
  })
})

/** The outcomes of `<from>/input.ts` in a program of its own, whose installed packages are the declaration files `packages` names, and
 * `effect` where it is asked for. */
function withPackages(from: string, packages: Readonly<Record<string, string>>, usesEffect = false) {
  return memoInTests(async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-library-container-names-"))
    try {
      const source = `${REPO}/${DIR}/${from}`
      for (const [name, file] of Object.entries(packages)) {
        const pkg = join(dir, "node_modules", name)
        mkdirSync(pkg, { recursive: true })
        writeFileSync(join(pkg, "package.json"), JSON.stringify({ name, version: "1.0.0", types: "index.d.ts", main: "index.js" }))
        writeFileSync(join(pkg, "index.d.ts"), readFileSync(`${source}/${file}`, "utf8"))
      }
      if (usesEffect) symlinkSync(realpathSync(join(REPO, "node_modules/effect")), join(dir, "node_modules/effect"))
      writeFileSync(join(dir, "input.ts"), readFileSync(`${source}/input.ts`, "utf8"))
      writeFileSync(join(dir, "tsconfig.json"), readFileSync(`${REPO}/${DIR}/package/tsconfig.json`, "utf8"))
      return readerOf(await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir }), "")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
}

describe("a member a package adds to a type of the library or of another package is no member of its values (T-P6-206)", () => {
  const outcomes = withPackages("added", { "tsl-aug": "aug.d.ts", "tsl-box": "box.d.ts" }, true)

  it.each([
    "textExtra", "textBased", "textKeyed", "litExtra", "listExtra", "pairExtra", "pairKeyed", "setLength", "flagLength", "setExtra", "recExtra", "recBased", "recKeyed", "recPattern", "optionExtra", "optionBased",
    "mineExtra", "mineKeyed", "pickedExtra", "heirExtra", "heirBased", "ownHeirExtra", "ownHeirBased", "ownHeirPicked", "boxExtra", "boxBased", "myBoxExtra", "myBoxBased", "augBoxExtra", "augBoxBased", "copiedBoxExtra", "caseExtra", "caseHint", "trunkExtra", "lidWide", "crateExtra", "crateBased",
  ])("%s, a read of an added member, is refused TSL-E214", async (name) => {
    expect((await outcomes()).outcome("input.ts", name)).toBe("refused TSL-E214")
  })

  it.each([
    "textLength", "listLength", "pairLength", "optionTag", "mineOwn", "heirOwn", "ownHeirOwn", "boxOwn", "myBoxOwn", "augBoxOwn", "copiedBoxOwn", "caseOwn", "lidSize", "crateOwn", "looseOwn", "trunkOwn", "basedOwn",
  ])("%s, a read of a member the home of its type declares, is extracted", async (name) => {
    expect((await outcomes()).outcome("input.ts", name)).toBe("extracted")
  })
})

describe("a call of a package's function reads its parameter types by declaration (T-P6-206)", () => {
  const outcomes = withPackages("package", { "tsl-shapes": "index.d.ts" })

  it.each([
    // The `Set` of the package holds a `Len`, given a list: the relation refuses it, whatever its type argument is.
    ["ownSet", "refused TSL-E305"],
    // No element of the list is read by the package's `Iterable`, so no wider record is: the call lacks its contract alone.
    ["ownIterable", "refused TSL-E309"],
    ["ownPromise", "refused TSL-E102"],
    ["librarySet", "refused TSL-E305"],
    ["libraryIterable", "refused TSL-E214"],
    ["libraryPromise", "refused TSL-E214"],
  ])("%s is %s", async (name, expected) => {
    expect((await outcomes()).outcome("input.ts", name)).toBe(expected)
  })
})
