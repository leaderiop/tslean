import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import { FIELD_SHAPES, type TsirExpr, type TsirStmt, type TsirTypeDecl, walkExpr, walkStmts } from "@ts-lean/tsir"
import { catalogueRows } from "@ts-lean/tsir/builtins"
import { WRITERS, writerOf, type Writer } from "./support/writers.ts"
import { admittedInteriorAssignments, admittedLocalBuilders, findInteriorAssignments, findReceiverMutations, rebuildUnionWrites, recordWrittenValue, refuseReceiverMutation, uncarriedWriteRefusal } from "../src/lower/receiver-mutation.ts"
import { localSourceName } from "../src/tsir-scope.ts"
import { extractProgram } from "../src/extract.ts"
import { extractCached, memoInTests, type Extraction } from "./support/extract-cache.ts"
import { exprPositions, lit, meta, stmtPositions } from "../../tsir/test/support/positions.ts"
import { programConfig } from "./support/program-config.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const REL = "packages/front/test/fixtures/receiver-mutation/input.ts"

/** T-P0-47 (TSL-E313): a receiver-mutating built-in on anything but a fresh
 * temporary is refused at lowering. The Lean value semantics has no in-place
 * update, so `groups.set(k, v)` on a local builder emitted an opaque call whose
 * result was dropped, and the function could only return the empty map
 * (`fixtures/apps/group-by-head.ts`, found by the T-P2-11k proof port). */
describe("T-P0-47 receiver mutation: the fixture", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/receiver-mutation/tsconfig.json", repositoryRoot()))
  })
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)
  const source = readFileSync(resolve(repositoryRoot(), REL), "utf8").split("\n")
  const lineOf = (name: string) => source.findIndex((l) => l.startsWith(`export const ${name} `)) + 1
  /** The TSL-E313 message whose span lies inside the declaration `name` (it runs to the next `export`). */
  const message = (name: string) => {
    const start = lineOf(name)
    const next = source.findIndex((l, i) => i + 1 > start && l.startsWith("export "))
    const end = next < 0 ? source.length + 1 : next
    return program.diagnostics.find((d) => d.code === "TSL-E313" && d.span.line >= start && d.span.line <= end)?.message ?? ""
  }

  it("refuses every mutating member on a LOCAL receiver that is not an owned local builder (failing before T-P0-47: all extracted)", () => {
    // T-P2-31: `sort`, `reverse`, `fill`, `copyWithin` and `Object.assign` have no rebinding, and a kept result
    // (`const n = out.push(1)`, `const sorted = tmp.sort()`) is not a statement update (`splice` has one since T-P2-139).
    for (const name of ["localSort", "localReverse", "localFill", "localCopyWithin", "localAssign", "localPushLength", "localSortResult"]) {
      expect(status(name), name).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
      expect(message(name), name).toContain("the local `")
    }
  })

  it("admits the owned local builders (T-P2-31): a push/unshift/pop/shift/splice (T-P2-139), Map#set/delete/clear or Set#add/delete/clear statement on a fresh local", () => {
    for (const name of [
      "localPush", "localUnshift", "localPop", "localShift", "localSplice", "localMapSet", "localMapDelete", "localMapClear", "localSetAdd", "localSetDelete", "localSetClear",
    ]) {
      expect(status(name), name).toMatchObject({ status: "extracted", codes: [] })
      expect(message(name), name).toBe("")
    }
  })

  it("admits the group-by-head shape (T-P2-31): a Map builder filled in a loop, its entry written back, and returned", () => {
    expect(status("groupBuilder")).toMatchObject({ status: "extracted", codes: [] })
    expect(message("groupBuilder")).toBe("")
    // The write-back `existing.push(rest)` is lowered to the update of the map it writes through: no `push` is left, and
    // the second `Map#set` stores the array rebuilt from the one the `get` read.
    const fn = program.modules.flatMap((m) => m.functions).find((f) => f.id === `v:${REL}#groupBuilder`)
    const text = JSON.stringify(fn?.body)
    expect(text).not.toContain("x:es/Array#prototype.push")
    expect(text.match(/"x:es\/Map#prototype\.set"/g)?.length).toBe(2)
  })

  it("refuses every mutating member on a PARAMETER receiver, whatever the result is used for", () => {
    for (const name of [
      "paramPush", "paramSort", "paramReverse", "paramSplice", "paramMapSet", "paramMapDelete", "paramSetAdd", "paramAssign", "paramFreeze",
    ]) {
      expect(status(name), name).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
      expect(message(name), name).toContain("the parameter `")
    }
    expect(message("paramAssign")).toContain("first argument")
    expect(message("paramAssign")).toContain("`ObjectConstructor.assign`")
  })

  it("refuses receivers reached FROM a parameter, a local, a call or a module constant", () => {
    for (const name of [
      "fieldOfParamPush", "fieldOfParamMapSet", "elementOfParamPush", "viaLoopBinding", "viaLambdaParam", "viaLambdaBlock",
      "viaGetResult", "viaModuleConst", "viaCondition", "viaCastOfLocal",
    ]) {
      expect(status(name), name).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    }
    expect(message("fieldOfParamPush")).toContain("the field `items` of the parameter `b`")
    expect(message("elementOfParamPush")).toContain("an element of the parameter `xss`")
    expect(message("viaGetResult")).toContain("the result of a call")
    expect(message("viaModuleConst")).toContain("the module constant `shared`")
  })

  it("refuses an indirect invocation of a mutating member (`xs.push.call(xs, 1)`: the pushed-to array is an argument, `push` is not in the IR)", () => {
    for (const name of ["indirectCall", "indirectApply", "indirectBind"]) {
      expect(status(name), name).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
      expect(message(name), name).toContain("invokes a function value the IR does not carry")
    }
  })

  it("sees the call in every statement and expression position it can stand in", () => {
    for (const name of ["insideIf", "insideSwitch", "insideWhile", "insideCondition", "asArgument", "asTemplate", "inObjectField", "inArrayItem"]) {
      expect(status(name), name).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    }
  })

  it("refuses a class method and a module constant initialiser too", () => {
    expect(status("Pusher.push")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    expect(status("pushedLength")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
  })

  it("accepts a FRESH TEMPORARY (negative controls: these must keep extracting)", () => {
    for (const name of [
      "tempSpreadSort", "tempSliceSort", "tempSpreadReverse", "tempLiteralPush", "tempSetSpread", "tempSortReverse",
      "tempFilterSort", "tempMapSort", "tempConcatSort", "tempSplitSort", "tempNewMapSet", "tempNewSetAdd",
      "tempSpreadObjectAssign", "tempFrozenLiteral", "tempLiteralInBranch",
    ]) {
      expect(status(name), name).toMatchObject({ status: "extracted" })
    }
    // `Object.assign({ y: 1 }, a)`: the fresh target passes TSL-E313, but the
    // SOURCE `a` is a parameter whose own keys are copied, and R-Exact is
    // enforced since T-P3-11 (spec 007 §6): refused with TSL-E305 only.
    expect(status("tempObjectAssign")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
  })

  it("accepts non-mutating members on locals and parameters (negative controls)", () => {
    for (const name of [
      "readSlice", "readConcat", "readMap", "readSetHas", "readIncludes", "readToSorted", "readToReversed",
      "readSpreadUpdate", "readMapNew", "readLocalBuilderByFold",
    ]) {
      expect(status(name), name).toMatchObject({ status: "extracted" })
    }
  })

  it("refuses the module constant the refused declarations write, and its readers (T-P2-56)", () => {
    // `pushedLength = shared.push(5)` runs when the module loads and
    // `viaModuleConst` whenever it is called: Node's `sortedTable` is
    // [1, 2, 3, 5]; a model of `shared` as [1, 2, 3] said [1, 2, 3].
    expect(status("shared")).toMatchObject({ status: "refused", codes: ["TSL-E244"] })
    expect(status("sortedTable")).toMatchObject({ status: "refused", codes: ["TSL-E217"] })
  })
})

describe("T-P0-47 interior assignment (TSL-E314, reviewer finding)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/receiver-mutation/tsconfig.json", repositoryRoot()))
  })
  const status = (name: string) => outcomes.find((o) => o.decl === `v:${REL}#${name}`)

  it("refuses every interior assignment, whatever the root (the aliased `let` shapes built and returned the stale value in Lean)", () => {
    for (const name of [
      "interiorAliasField", "interiorAliasIndex", "interiorAliasParam", "interiorAliasClosure", "interiorNested",
      "interiorConst", "interiorParamField", "interiorParamIndex", "interiorLength", "interiorInLambda",
    ]) {
      expect(status(name), name).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
    }
    expect(program.diagnostics.some((d) => d.code === "TSL-E314" && d.message.includes("`o.n`"))).toBe(true)
  })

  it("keeps a whole-local rebinding extracted (the emission carries it)", () => {
    for (const name of ["rebindWhole", "rebindSpread"]) expect(status(name), name).toMatchObject({ status: "extracted" })
  })

  it("T-P0-48: re-admits the unaliased depth-1 field assignment on a fresh `let` record local (`let o = { n: 1 }; o.n += 1; return o.n`)", () => {
    expect(status("interiorCompound")).toMatchObject({ status: "extracted" })
  })

  it("T-P0-48: every shape that breaks one condition of the re-admission stays TSL-E314", () => {
    for (const name of [
      // an element or `length` place (no emission of an index write; `length` is no record field)
      "keptIndexLet", "keptLengthLet",
      // another holder: an array element, a closure, a rebinding to a parameter,
      // a user call's argument, a field of another object, the value itself
      "keptReturnedInArray", "keptClosureAfter", "keptReboundToParam", "keptPassedToCall",
      "keptStoredInField", "keptSelfStore",
      // a place deeper than one field, even unaliased
      "keptNested",
      // an initialiser that passes through a call: a frozen object is fresh but read-only (review F1)
      "keptFrozen", "keptFrozenArm", "keptFrozenReturned",
      // the call in the ELSE arm of a conditional: each arm is checked, not only the first (review F4)
      "keptFrozenElse",
      // a cast does not hide the call it wraps (review F3)
      "keptFrozenCast",
    ]) {
      expect(status(name), name).toMatchObject({ status: "refused", codes: ["TSL-E314"] })
    }
    // A lambda that writes the outer local is refused before (TSL-E302, a closure mutating a capture).
    expect(status("keptCapturedInLambdaBody")).toMatchObject({ status: "refused", codes: ["TSL-E302"] })
  })
})

/** T-P0-48: each condition of the re-admission on its own, by TSIR surgery on the lowered bodies (the extracted fixture
 * cannot separate them: a closure that reads `o` both captures it and reads it in another body). */
describe("T-P0-48 admittedInteriorAssignments, one condition at a time", () => {
  const load = memoInTests(() => extractProgram("packages/front/test/fixtures/receiver-mutation/tsconfig.json", { repoRoot: repositoryRoot(), keepReceiverMutation: true, reportOwnershipOnly: true }))
  let kept!: Extraction
  beforeEach(async () => {
    kept = await load()
  })
  const body = (name: string): TsirStmt[] => {
    const fn = kept.program.modules.flatMap((m) => m.functions).find((f) => f.id === `v:${REL}#${name}`)
    if (fn === undefined) throw new Error(`${name} not in the kept IR`)
    return JSON.parse(JSON.stringify(fn.body)) as TsirStmt[]
  }
  /** Rewrites every node of `root` for which `edit` returns a replacement. */
  const rewrite = (root: unknown, edit: (node: Record<string, unknown>) => unknown): unknown => {
    if (Array.isArray(root)) return root.map((x) => rewrite(x, edit))
    if (root === null || typeof root !== "object") return root
    const replaced = edit(root as Record<string, unknown>)
    const node = (replaced ?? root) as Record<string, unknown>
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, rewrite(v, edit)]))
  }

  it("admits the compound field assignment of `interiorCompound` (the control for the surgery below)", () => {
    expect(admittedInteriorAssignments(body("interiorCompound")).size).toBe(1)
    expect(findInteriorAssignments(body("interiorCompound"))).toEqual([])
  })

  it("a lambda that reads `o.n` is refused even when it does not list `o` as a capture (the body check)", () => {
    const stripped = rewrite(body("keptClosureAfter"), (n) => (n["k"] === "lambda" ? { ...n, captures: [] } : undefined)) as TsirStmt[]
    expect(admittedInteriorAssignments(stripped).size).toBe(0)
  })

  it("a lambda that captures `o` is refused even when its body does not read it (the capture check)", () => {
    const stripped = rewrite(body("keptClosureAfter"), (n) =>
      n["k"] === "lambda" ? { ...n, body: { k: "lit", value: 1, type: { k: "num" }, span: n["span"] } } : undefined,
    ) as TsirStmt[]
    expect(admittedInteriorAssignments(stripped).size).toBe(0)
  })

  it("an index place on an admissible root stays refused (no emission of an index write)", () => {
    const span = { file: REL, start: 0, end: 0, line: 1, column: 1 }
    // A field PLACE has a `base` (a field expression has an `obj`).
    const indexed = rewrite(body("interiorCompound"), (n) =>
      n["k"] === "field" && "base" in n ? { k: "index", base: n["base"], index: { k: "lit", value: 0, type: { k: "num" }, span } } : undefined,
    ) as TsirStmt[]
    expect(indexed.some((s) => s.k === "assign" && s.target.k === "index")).toBe(true)
    expect(admittedInteriorAssignments(indexed).size).toBe(0)
  })

  // Review F2: the frame conditions, each with a mutant of `admittedInteriorAssignments` it kills.
  const span = { file: REL, start: 0, end: 0, line: 1, column: 1 }
  const varO = (): TsirExpr => {
    const [declared] = body("interiorCompound")
    if (declared?.k !== "let") throw new Error("interiorCompound does not start with its `let`")
    return { k: "var", ref: declared.id, type: declared.type, span } as unknown as TsirExpr
  }
  /** `interiorCompound` (`let o = { n: 1 }; o.n += 1; return o.n`) with its assignment replaced by `edit(assignment)`. */
  const withAssign = (edit: (assign: TsirStmt) => TsirStmt | readonly TsirStmt[]): TsirStmt[] =>
    body("interiorCompound").flatMap((s) => (s.k === "assign" ? edit(s) : [s]))
  /** `interiorCompound` with `extra` inserted before its `return`. */
  const beforeReturn = (extra: TsirStmt): TsirStmt[] => body("interiorCompound").flatMap((s) => (s.k === "return" ? [extra, s] : [s]))

  it("an assignment moved into a `genBlock` body is refused (a generator body is a frame of its own; mutant: the genBlock body visited in the enclosing frame)", () => {
    const moved = withAssign((assign) => ({ k: "genBlock", lib: "pkg:effect/Effect#gen", body: [assign] }) as unknown as TsirStmt)
    expect(moved.some((s) => s.k === "genBlock")).toBe(true)
    expect(admittedInteriorAssignments(moved).size).toBe(0)
  })

  it("an assignment that reads nothing, moved into a lambda body that captures nothing, is refused (mutant: candidates left out of the frame check)", () => {
    const moved = withAssign((assign) => {
      if (assign.k !== "assign") throw new Error("not an assignment")
      const write = { ...assign, value: { k: "lit", value: 2, type: { k: "num" }, span } } as TsirStmt
      return { k: "expr", expr: { k: "lambda", captures: [], body: [write], span } } as unknown as TsirStmt
    })
    expect(admittedInteriorAssignments(moved).size).toBe(0)
  })

  it("a bare `o` in the index of another place is an alias (mutant: place index expressions not visited)", () => {
    const stored = beforeReturn({
      k: "assign",
      target: { k: "index", base: { k: "local", local: "l:elsewhere" }, index: varO() },
      value: { k: "lit", value: 0, type: { k: "num" }, span },
    } as unknown as TsirStmt)
    expect(admittedInteriorAssignments(stored).size).toBe(0)
  })

  it("a bare `o` as the key of an index read `o[o]` is an alias (mutant: the `o[k]` key not visited)", () => {
    const read = beforeReturn({ k: "expr", expr: { k: "index", arr: varO(), index: varO(), type: { k: "num" }, span } } as unknown as TsirStmt)
    expect(admittedInteriorAssignments(read).size).toBe(0)
  })

  it("no TSIR expression but a lambda holds a statement block (so the expression-held block frame of the walk is unreachable)", () => {
    // `visitExpr` gives any other block-holding expression a frame of its own; this pins that none exists today,
    // so a new one (with its own frame decision) fails here first.
    const holds = (fields: object): boolean => Object.values(fields).some((shape) => shape === "block" || shape === "bodyOrExpr")
    const holders = Object.entries(FIELD_SHAPES.expr).filter(([, fields]) => holds(fields)).map(([kind]) => kind)
    expect(holders).toEqual(["lambda"])
    // The untagged and nested records an expression holds (object sources, array items, object fields) hold no block.
    for (const kind of Object.values(FIELD_SHAPES.source)) expect(holds(kind)).toBe(false)
    for (const kind of Object.values(FIELD_SHAPES.item)) expect(holds(kind)).toBe(false)
    expect(holds(FIELD_SHAPES.exprField)).toBe(false)
  })
})

describe("T-P0-47 the corpus", () => {
  const root = repositoryRoot()
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("tsconfig.json", resolve(root, "fixtures")))
  })

  it("refuses no corpus declaration with TSL-E313: the explicit stacks take their elements out (T-P0-79) and extract (T-P0-75); both copies of groupByHead extract (T-P2-31)", () => {
    // roleNames (T-P0-31) and flattenPermissions (T-P0-74) walk an explicit stack: `const current = stack.pop()` was the
    // refusal until T-P0-79 made a `pop()` whose result initialises a local the taking call of an owned local builder (the
    // element is read, then the builder rebound). Their `Set<Role>` keyed by object identity (TSL-E304, R-Identity) was
    // the next refusal until T-P0-75: the visited set of a last-in-first-out walk changes nothing the walk returns on an
    // acyclic graph, and the lowering drops it (`lower/visited-set.ts`, spec 007 §5a). exceedsJsonDepth's stack of
    // frames extracts. T-P2-31: both copies of groupByHead are owned local Map builders, and flattenAll's `keys.add(k)` an
    // owned local Set builder; flattenAll calls flattenPermissions, so it extracts with it.
    expect(outcomes.filter((o) => o.codes.includes("TSL-E313")).map((o) => o.decl)).toEqual([])
    expect(program.diagnostics.filter((d) => d.code === "TSL-E313")).toEqual([])
    for (const decl of [
      "v:apps/field-path-project.ts#groupByHead",
      "v:apps/group-by-head.ts#groupByHead",
      "v:apps/iterative-json-depth-guard.ts#exceedsJsonDepth",
      "v:apps/iterative-role-names.ts#flattenPermissions",
      "v:apps/iterative-role-names.ts#flattenAll",
      "v:apps/iterative-role-names.ts#roleNames",
    ]) {
      expect(outcomes.find((o) => o.decl === decl), decl).toMatchObject({ status: "extracted", codes: [] })
    }
    expect(program.diagnostics.filter((d) => d.code === "TSL-E304" && d.span.file === "apps/iterative-role-names.ts")).toEqual([])
  })

  it("finds no receiver mutation left in any extracted declaration (the census of fresh storage is in value-sources.test.ts)", () => {
    for (const module of program.modules) {
      for (const fn of module.functions) {
        // The same walk the lowering uses must agree that nothing is left.
        expect(findReceiverMutations(fn.body), fn.id).toEqual([])
        expect(refuseReceiverMutation(fn.body), fn.id).toBeUndefined()
      }
      for (const constant of module.constants) {
        expect(findReceiverMutations(constant.value), constant.id).toEqual([])
      }
    }
  })
})

// --- synthetic TSIR: every catalogue writer x operand kind x position -----------------

const idOf = (member: Writer): string => member.id

/** Storage-typed metadata: `valueShape` reads a primitive-typed node as carrying no reference, so a
 * synthetic container operand must not be typed `num`. */
const container = { type: { k: "array", elem: { k: "num" }, readonly: false } as const, span: meta.span }

const varOf = (ref: string): TsirExpr => ({ k: "var", ref: ref as never, ...meta })
/** A local or parameter that holds an array: a member of `Array` on any other type is judged as one on a tuple (T-P6-300). */
const arrayVar = (ref: string): TsirExpr => ({ k: "var", ref: ref as never, ...container })
const freshArray: TsirExpr = { k: "array", items: [{ k: "spread", value: varOf("l:src") }], ...container }
const call = (id: string, operand: TsirExpr, member: Writer): TsirExpr =>
  member.operand === "receiver"
    ? { k: "extCall", ext: id as never, receiver: operand, args: [lit(1)], ...meta }
    : { k: "extCall", ext: id as never, args: [operand, lit(1)], ...meta }

const PARAMS = new Set(["l:p"])
const SHARED_OPERANDS: ReadonlyArray<readonly [string, TsirExpr, string]> = [
  ["local", varOf("l:out"), "the local `out`"],
  ["parameter", varOf("l:p"), "the parameter `p`"],
  ["field of parameter", { k: "field", obj: varOf("l:p"), name: "items", optionalChain: false, ...container }, "the field `items` of the parameter `p`"],
  ["element of local", { k: "index", arr: varOf("l:out"), index: lit(0), ...container }, "an element of the local `out`"],
  ["module constant", varOf("v:input.ts#shared"), "the module constant `shared`"],
  ["user call result", { k: "call", callee: "v:input.ts#f" as never, args: [], ...container }, "the result of a call"],
  ["conditional with a shared arm", { k: "cond", test: lit(1), then: freshArray, else: varOf("l:out"), ...container }, "the local `out`"],
  ["logical expression with a shared operand", { k: "logic", op: "or", l: varOf("l:p"), r: freshArray, ...container }, "the parameter `p`"],
  ["cast of a local", { k: "assumeCast", arg: varOf("l:out"), to: { k: "num" }, assumption: "a:1" as never, ...container }, "the local `out`"],
]
const FRESH_OPERANDS: ReadonlyArray<readonly [string, TsirExpr]> = [
  ["array literal", freshArray],
  ["object literal", { k: "object", decl: "t:r" as never, fields: [], ...container }],
  ["spread update", { k: "spreadUpdate", base: varOf("l:p"), fields: [], ...container }],
  ["new Map", { k: "libCall", model: "lib:es/Map#constructor" as never, form: "Map.new", receiver: null, args: [], ...container }],
  ["slice copy", { k: "extCall", ext: "x:es/ReadonlyArray#prototype.slice" as never, receiver: varOf("l:p"), args: [], ...container }],
  ["map result", { k: "libCall", model: "lib:es/ReadonlyArray#prototype.map" as never, form: "Array.map", receiver: varOf("l:p"), args: [], ...container }],
  ["cast of a literal", { k: "assumeCast", arg: freshArray, to: { k: "num" }, assumption: "a:1" as never, ...container }],
  ["conditional of literals", { k: "cond", test: lit(1), then: freshArray, else: freshArray, ...container }],
  ["logical expression of literals (T-SRC-04; was TSL-E313)", { k: "logic", op: "or", l: freshArray, r: freshArray, ...container }],
  ["logical expression of a cast and a fresh copy (T-SRC-04)", { k: "logic", op: "and", l: { k: "assumeCast", arg: freshArray, to: { k: "num" }, assumption: "a:1" as never, ...container }, r: { k: "extCall", ext: "x:es/ReadonlyArray#prototype.slice" as never, receiver: varOf("l:p"), args: [], ...container }, ...container }],
  ["opaque constructor (extCall): the catalogue says it allocates (T-SRC-04)", { k: "extCall", ext: "x:es/Map#constructor" as never, args: [], ...container }],
]

describe("T-P0-47 the check over TSIR: every catalogue writer x operand kind", () => {
  it("refuses each mutating member on each shared operand, naming the operand", () => {
    for (const member of WRITERS) {
      for (const [kind, operand, what] of SHARED_OPERANDS) {
        const found = findReceiverMutations([{ k: "expr", expr: call(idOf(member), operand, member) }], PARAMS)
        expect(found, `${member.owner}.${member.member} on ${kind}`).toHaveLength(1)
        expect(found[0]?.what).toBe(what)
        const diagnostic = refuseReceiverMutation([{ k: "expr", expr: call(idOf(member), operand, member) }], PARAMS)
        expect(diagnostic?.code).toBe("TSL-E313")
        expect(diagnostic?.category).toBe("error")
      }
    }
  })

  it("refuses the libCall form of a mutating model as well", () => {
    const expr: TsirExpr = { k: "libCall", model: "lib:es/Array#prototype.push" as never, form: null, receiver: varOf("l:out"), args: [lit(1)], ...meta }
    expect(findReceiverMutations([{ k: "expr", expr }])).toHaveLength(1)
  })

  it("refuses an instance member whose receiver the lowering did not keep", () => {
    const expr: TsirExpr = { k: "extCall", ext: "x:es/Array#prototype.push" as never, args: [lit(1)], ...meta }
    const found = findReceiverMutations([{ k: "expr", expr }])
    expect(found).toHaveLength(1)
    expect(found[0]?.what).toBe("a receiver the lowering did not keep")
  })

  it("refuses an indirect invocation whatever it is called on: the invoked function is not in the IR", () => {
    // The real lowering keeps NO receiver for `xs.push.call(xs, 1)`: the pushed-to array is an argument.
    for (const id of ["x:es/CallableFunction#call", "x:es/CallableFunction#apply", "x:es/CallableFunction#bind", "x:es/NewableFunction#call", "x:es/Function#prototype.call", "x:es/Reflect#apply"]) {
      const expr: TsirExpr = { k: "extCall", ext: id as never, args: [varOf("l:xs"), lit(1)], ...meta }
      const found = findReceiverMutations([{ k: "expr", expr }])
      expect(found, id).toHaveLength(1)
      expect(refuseReceiverMutation([{ k: "expr", expr }])?.message, id).toContain("invokes a function value the IR does not carry")
      const onFresh: TsirExpr = { k: "extCall", ext: id as never, receiver: freshArray, args: [freshArray, lit(1)], ...meta }
      expect(findReceiverMutations([{ k: "expr", expr: onFresh }]), `${id} on a fresh operand`).toHaveLength(1)
    }
  })

  it("accepts each mutating member on each fresh temporary", () => {
    for (const member of WRITERS.filter((m) => !m.indirect)) {
      for (const [kind, operand] of FRESH_OPERANDS) {
        expect(findReceiverMutations([{ k: "expr", expr: call(idOf(member), operand, member) }], PARAMS), `${member.owner}.${member.member} on ${kind}`).toEqual([])
      }
    }
  })

  // T-BLT-11: an ALLOCATING constructor is a fresh temporary whichever node spells it. The front lowers `new Map` / `new Set` to a
  // modelled `libCall` (one per form, with its argument), but an `extCall` constructor (the opaque `new X()`) allocates its result
  // too: the catalogue row of such a constructor says `fresh`, so no owner is judged by name. T-BLT-29: a constructor that can
  // return or alias an existing reference (`Object(o)`, `Proxy`, a typed array or `DataView` on a buffer, `RegExp(re)`) is NOT
  // fresh in the catalogue, so a write through it is a write of a shared operand and the check refuses it.
  const CONSTRUCTOR_FORMS: ReadonlyArray<readonly [string, string, readonly TsirExpr[]]> = [
    ["lib:es/Map#constructor", "Map.new", []],
    ["lib:es/Map#constructor", "Map.new:copy", [varOf("l:p")]],
    ["lib:es/Map#constructor", "Map.new:entries", [freshArray]],
    ["lib:es/Set#constructor", "Set.new", []],
    ["lib:es/Set#constructor", "Set.new:array", [varOf("l:p")]],
    ["lib:es/Set#constructor", "Set.new:copy", [varOf("l:p")]],
  ]
  const constructors = catalogueRows().filter((row) => row.ref.placement === "constructor")

  it("accepts each mutating member on a modelled constructor of every form, whatever it was built from", () => {
    for (const member of WRITERS.filter((m) => !m.indirect)) {
      for (const [model, form, args] of CONSTRUCTOR_FORMS) {
        const operand: TsirExpr = { k: "libCall", model: model as never, form: form as never, receiver: null, args, ...container }
        expect(findReceiverMutations([{ k: "expr", expr: call(idOf(member), operand, member) }], PARAMS), `${member.owner}.${member.member} on ${form}`).toEqual([])
      }
    }
  })

  it("accepts each mutating member on an opaque allocating constructor (an extCall) of every catalogue owner that allocates and of an owner the catalogue does not list", () => {
    expect(constructors.length).toBeGreaterThan(20)
    const allocating = constructors.filter((row) => row.facts.result.k === "fresh")
    expect(allocating.length).toBeGreaterThan(10)
    const ids = [...allocating.map((row) => `x:es/${row.ref.owner}#constructor`), "x:es/Unlisted#constructor"]
    for (const member of WRITERS.filter((m) => !m.indirect)) {
      for (const id of ids) {
        for (const args of [[], [varOf("l:p")]]) {
          const operand: TsirExpr = { k: "extCall", ext: id as never, args, ...container }
          expect(findReceiverMutations([{ k: "expr", expr: call(idOf(member), operand, member) }], PARAMS), `${member.owner}.${member.member} on new ${id}`).toEqual([])
        }
      }
    }
  })

  it("refuses each mutating member on a constructor that can return or alias an existing reference (T-BLT-29: Object, Proxy, a typed array, DataView, RegExp)", () => {
    const aliasing = constructors.filter((row) => row.facts.result.k !== "fresh")
    expect(aliasing.map((row) => row.ref.owner)).toEqual(expect.arrayContaining(["Object", "Proxy", "DataView", "RegExp", "Uint8Array"]))
    for (const member of WRITERS.filter((m) => !m.indirect)) {
      for (const row of aliasing) {
        for (const args of [[], [varOf("l:p")]]) {
          const operand: TsirExpr = { k: "extCall", ext: `x:es/${row.ref.owner}#constructor` as never, args, ...container }
          expect(findReceiverMutations([{ k: "expr", expr: call(idOf(member), operand, member) }], PARAMS), `${member.owner}.${member.member} on new ${row.ref.owner}`).toHaveLength(1)
        }
      }
    }
  })

  it("controls: the same ids spelled as members are not fresh (a method of a Map or Set, a static of an unlisted owner)", () => {
    const push = WRITERS.find((m) => m.owner === "Array" && m.member === "push")!
    for (const id of ["x:es/Map#prototype.get", "x:es/Set#prototype.has", "x:es/Unlisted#prototype.make", "x:es/UnlistedConstructor#make"]) {
      const operand: TsirExpr = { k: "extCall", ext: id as never, receiver: varOf("l:p"), args: [], ...container }
      expect(findReceiverMutations([{ k: "expr", expr: call(idOf(push), operand, push) }], PARAMS), id).toHaveLength(1)
    }
  })

  it("keeps a fresh receiver fresh through the mutators that return it, and no further", () => {
    const sort = (operand: TsirExpr): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.sort" as never, receiver: operand, args: [], ...container })
    const reverse = (operand: TsirExpr): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.reverse" as never, receiver: operand, args: [], ...container })
    const pop = (operand: TsirExpr): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.pop" as never, receiver: operand, args: [], ...meta })
    expect(findReceiverMutations(reverse(sort(freshArray)))).toEqual([])
    // Both calls mutate the shared local: sort's receiver, and reverse's (the local itself, returned by sort).
    expect(findReceiverMutations(reverse(sort(varOf("l:out"))))).toHaveLength(2)
    // `pop` returns an ELEMENT, not the array: reversing what it returned is not on a fresh array.
    expect(findReceiverMutations(reverse(pop(freshArray)))).toHaveLength(1)
  })

  it("does not flag reads of a local or parameter, or a package external", () => {
    for (const id of ["x:es/ReadonlyArray#prototype.slice", "x:es/Map#prototype.get", "x:es/ReadonlySet#prototype.has", "x:es/ObjectConstructor#keys", "x:effect/Ref#set", "lib:es/Math#max"]) {
      const expr: TsirExpr = { k: "extCall", ext: id as never, receiver: varOf("l:out"), args: [varOf("l:p")], ...meta }
      expect(findReceiverMutations([{ k: "expr", expr }]), id).toEqual([])
    }
  })

  it("finds the call in every statement and expression child position of the total walker", () => {
    const shared = call("x:es/Array#prototype.push", varOf("l:out"), writerOf("Array", "push"))
    for (const [name, place] of stmtPositions) {
      expect(findReceiverMutations([place(shared)]), `statement position ${name}`).toHaveLength(1)
    }
    for (const [name, wrap] of exprPositions) {
      expect(findReceiverMutations([{ k: "expr", expr: wrap(shared) }]), `expression position ${name}`).toHaveLength(1)
    }
  })

  it("reports the first offending call's span and counts the others", () => {
    const a: TsirExpr = { ...call("x:es/Array#prototype.push", varOf("l:out"), writerOf("Array", "push")), span: { file: "input.ts", start: 1, end: 2, line: 3, column: 4 } }
    const b: TsirExpr = { ...call("x:es/Map#prototype.set", varOf("l:m"), writerOf("Map", "set")), span: { file: "input.ts", start: 5, end: 6, line: 7, column: 8 } }
    const diagnostic = refuseReceiverMutation([{ k: "expr", expr: a }, { k: "expr", expr: b }])
    expect(diagnostic?.span.line).toBe(3)
    expect(diagnostic?.message).toContain("and 1 more")
  })
})

describe("T-P0-47 the test-only opt-out", () => {
  it("keeps the declarations the lowering refuses, for the ownership-pass tests only", async () => {
    // T-P3-08: the ownership passes now run in extraction and refuse `groupBuilder`
    // themselves (TSL-E300/E307); this test is about the lowering's opt-out, so
    // it reads the raw IR (`ownership-integration.test.ts` covers the passes).
    const kept = await extractProgram("packages/front/test/fixtures/receiver-mutation/tsconfig.json", { repoRoot: repositoryRoot(), keepReceiverMutation: true, reportOwnershipOnly: true })
    const status = (name: string) => kept.outcomes.find((o) => o.decl === `v:${REL}#${name}`)?.status
    expect(status("localPush")).toBe("extracted")
    expect(status("groupBuilder")).toBe("extracted")
    expect(status("pushedLength")).toBe("extracted")
    // and it is the only difference: the default is to refuse
    expect(status("localSort")).toBe("extracted")
    const refused = await extractProgram("packages/front/test/fixtures/receiver-mutation/tsconfig.json", { repoRoot: repositoryRoot() })
    expect(refused.outcomes.find((o) => o.decl === `v:${REL}#localSort`)?.status).toBe("refused")
  })

  it("is set by no production source: not the CLI, not a generator, not a script", () => {
    const root = repositoryRoot()
    const users: string[] = []
    const reportUsers: string[] = []
    const recorderUsers: string[] = []
    const scan = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        if (name === "node_modules" || name === ".lake" || name === ".git" || name === "test" || name === "tests") continue
        const path = join(dir, name)
        if (statSync(path).isDirectory()) scan(path)
        else if (/\.(?:ts|mts|mjs|js)$/.test(name) && readFileSync(path, "utf8").includes("keepReceiverMutation")) users.push(path.slice(root.length + 1))
        // T-P3-08's test-only twin: refuse nothing, report the ownership findings.
        if (/\.(?:ts|mts|mjs|js)$/.test(name) && !statSync(path).isDirectory() && readFileSync(path, "utf8").includes("reportOwnershipOnly")) reportUsers.push(path.slice(root.length + 1))
        if (/\.(?:ts|mts|mjs|js)$/.test(name) && !statSync(path).isDirectory() && /(?:from|import|import\()\s*["'][^"']*record-tsir/.test(readFileSync(path, "utf8"))) recorderUsers.push(path.slice(root.length + 1))
      }
    }
    for (const dir of ["packages", "scripts"]) scan(join(root, dir))
    // The plumbing (option, context field, wrapper), and the recorder of the translator's tests (T-P6-363).
    expect(users.sort()).toEqual(["packages/front/src/extract.ts", "packages/front/src/lower/context.ts", "packages/front/src/lower/module.ts", "scripts/record-tsir.mjs"])
    // The recorder hands on what a test asked for: it never sets the option itself, and nothing but a test loads it.
    const recorder = readFileSync(join(root, "scripts/record-tsir.mjs"), "utf8").split("\n").filter((line) => line.includes("keepReceiverMutation"))
    expect(recorder.map((line) => line.trim())).toEqual(["...(request.keepReceiverMutation === undefined ? {} : { keepReceiverMutation: request.keepReceiverMutation }),"])
    expect(recorderUsers).toEqual([])
    expect(reportUsers.sort()).toEqual(["packages/front/src/extract.ts"])
  })
})

/** T-SRC-04: the TSL-E313 check calls `isFreshStorage` (`value-sources.ts`). A logical expression of fresh operands was
 * refused only because the old fresh-temporary predicate did not list `logic`; each admission below fails on `main` and passes here.
 * Extracted as production does, no test flag. */
describe("T-SRC-04 a mutation of fresh storage (TSL-E313)", () => {
  let program!: Extraction["program"], outcomes!: Extraction["outcomes"]
  beforeEach(async () => {
    ;({ program, outcomes } = await extractCached("packages/front/test/fixtures/fresh-shapes/tsconfig.json", repositoryRoot()))
  })
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:packages/front/test/fixtures/fresh-shapes/input.ts#${name}`)

  it("admits (xs.slice() || [1]).push(2) (T-SRC-04; was TSL-E313)", () => {
    expect(outcome("logicTemp")).toMatchObject({ status: "extracted", codes: [] })
  })
  it("admits (xs.slice() || [0]).sort() (T-SRC-04; was TSL-E313)", () => {
    expect(outcome("logicTempSorted")).toMatchObject({ status: "extracted", codes: [] })
  })
  it("admits (xs.slice() && xs.slice().reverse()).sort() (T-SRC-04; was TSL-E313)", () => {
    expect(outcome("logicAndTempSorted")).toMatchObject({ status: "extracted", codes: [] })
  })
  it("admits a mutation of fresh storage in a function that reflects on an object: it writes no object `o` is exact against (exact.ts reads isFreshStorage)", () => {
    expect(outcome("exactAfterFreshMutation")).toMatchObject({ status: "extracted", codes: [] })
  })
  it("controls stay accepted: (c ? [0] : [1]).push(2) was accepted (a conditional), and so is a cast of a literal", () => {
    expect(outcome("condTemp")).toMatchObject({ status: "extracted" })
    expect(outcome("castTemp")).toMatchObject({ status: "extracted" })
  })
  it("controls stay refused: a conditional or a logical expression with a shared operand, and a returned operand that is shared", () => {
    for (const name of ["condSharedTemp", "logicSharedTemp", "sortSharedTemp"]) {
      expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
    }
  })
  it("names the shared source, not a generic reason", () => {
    const source = readFileSync(resolve(repositoryRoot(), "packages/front/test/fixtures/fresh-shapes/input.ts"), "utf8").split("\n")
    for (const name of ["condSharedTemp", "logicSharedTemp", "sortSharedTemp"]) {
      const line = source.findIndex((l) => l.startsWith(`export const ${name} `)) + 1
      const found = program.diagnostics.filter((d) => d.code === "TSL-E313" && d.span.line === line)
      expect(found, name).toHaveLength(1)
      expect(found[0]?.message, name).toContain("the parameter `xs`")
    }
  })
})

/** T-OUT-09 (C05.3, D-10 §2): the TSL-E313 message reads a local's source name through `idName`
 * (`@ts-lean/tsir`), the only parser of `l:` ids. A numbered local (`l:x#2`, a shadowing binding,
 * T-P0-58 §5.1) was named by its number: the old hand parse dropped everything up to the last `#`
 * and reported "the local `2`". The message text is pinned whole, not as a fragment. */
describe("T-OUT-09 a numbered local is named by its source name", () => {
  const message = (operand: string): string =>
    `A built-in changes a value in place where the model has no update for it: \`Array#push\` mutates its receiver, ${operand}; the value semantics cannot carry that update, so the caller and any later read would see the value from before the call`
  const push = writerOf("Array", "push")
  const NUMBERED_PARAMS = new Set(["l:p", "l:q#2"])

  it("names `l:x#2`, `l:x#0` and `l:out#12` by their source name, never by the number", () => {
    for (const [ref, name] of [["l:x#2", "x"], ["l:x#0", "x"], ["l:out#12", "out"], ["l:x", "x"]] as const) {
      const found = findReceiverMutations([{ k: "expr", expr: call(idOf(push), varOf(ref), push) }], PARAMS)
      expect(found.map((f) => f.what), ref).toEqual([`the local \`${name}\``])
    }
  })

  it("renders the whole TSL-E313 message for Array#push and Map#set on `l:x#2` as it does for `l:x`", () => {
    for (const [owner, member] of [["Array", "push"], ["Map", "set"]] as const) {
      const writer = writerOf(owner, member)
      const text = `A built-in changes a value in place where the model has no update for it: \`${owner}#${member}\` mutates its receiver, the local \`x\`, and it does not start as a new value that the function made: a local is updated in place only while no other name can hold its value`
      for (const ref of ["l:x", "l:x#2"]) {
        const diagnostic = refuseReceiverMutation([{ k: "expr", expr: call(idOf(writer), arrayVar(ref), writer) }], PARAMS)
        expect(diagnostic?.code, `${owner}#${member} on ${ref}`).toBe("TSL-E313")
        expect(diagnostic?.message, `${owner}#${member} on ${ref}`).toBe(text)
      }
    }
  })

  it("keeps the module constant and parameter wording, and composes an element, a field and a cast of a numbered local", () => {
    const cases: ReadonlyArray<readonly [TsirExpr, string]> = [
      [arrayVar("v:input.ts#c"), "the module constant `c`"],
      [arrayVar("v:src/m.ts#c"), "the module constant `c`"],
      [arrayVar("l:p"), "the parameter `p`"],
      [arrayVar("l:q#2"), "the parameter `q`"],
      [{ k: "index", arr: varOf("l:x#2"), index: lit(0), ...container }, "an element of the local `x`"],
      [{ k: "field", obj: varOf("l:x#2"), name: "items", optionalChain: false, ...container }, "the field `items` of the local `x`"],
      [{ k: "assumeCast", arg: varOf("l:x#2"), to: { k: "num" }, assumption: "a:1" as never, ...container }, "the local `x`"],
    ]
    for (const [operand, what] of cases) {
      const diagnostic = refuseReceiverMutation([{ k: "expr", expr: call(idOf(push), operand, push) }], NUMBERED_PARAMS)
      expect(diagnostic?.message, what).toBe(message(what))
    }
  })

  it("names a shadowing bare-block local of a source program by its source name", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tslean-receiver-mutation-"))
    try {
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./**/*.ts"] }))
      writeFileSync(
        join(dir, "index.ts"),
        "export function shadowPush(): number {\n  const x: number[] = []\n  {\n    const x: number[] = [1]\n    const y = x\n    x.push(2)\n    return y.length\n  }\n}\n",
      )
      const { program, outcomes } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
      expect(outcomes.find((o) => o.decl === "v:index.ts#shadowPush")).toMatchObject({ status: "refused", codes: ["TSL-E313"] })
      const found = program.diagnostics.filter((d) => d.code === "TSL-E313")
      expect(found.map((d) => d.message)).toEqual([expect.stringContaining("`Array#push` mutates its receiver, the local `x`, and it is used as a whole at line 5:")])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("localSourceName strips the numbering of a local id (the front suite pins it, not only ids.test.ts)", () => {
    expect(localSourceName("l:x#2")).toBe("x")
    expect(localSourceName("l:x#0")).toBe("x")
    expect(localSourceName("l:out#12")).toBe("out")
    expect(localSourceName("l:x")).toBe("x")
  })
})

// --- T-P2-139: the argument shapes the splice rebinding takes -------------------------------------------------

describe("T-P2-139 `out.splice(…)` on an owned local builder: admitted only with the arguments `TsLean.Array.splice` takes", () => {
  const str: TsirExpr = { k: "lit", value: "a", type: { k: "str" }, span: meta.span }
  const numLit: TsirExpr = { k: "lit", value: 1, type: { k: "lit", value: 1 }, span: meta.span }
  const strLit: TsirExpr = { k: "lit", value: "a", type: { k: "lit", value: "a" }, span: meta.span }
  const maybe: TsirExpr = { k: "var", ref: "l:n" as never, type: { k: "option", some: { k: "num" }, none: "undef" }, span: meta.span }
  const out = arrayVar("l:out")
  const splice = (args: readonly TsirExpr[]): TsirExpr => ({ k: "extCall", ext: "x:es/Array#prototype.splice" as never, receiver: out, args, ...container })
  const admitted = (args: readonly TsirExpr[]): boolean => {
    const update = splice(args)
    const body: TsirStmt[] = [
      { k: "let", id: "l:out" as never, name: "out", type: container.type, mutable: false, init: freshArray },
      { k: "expr", expr: update },
      { k: "return", value: varOf("l:out") },
    ]
    return admittedLocalBuilders(body).has(update)
  }

  it("admits a `number` or numeric-literal start and delete count, with or without items, and the omitted count", () => {
    expect(admitted([lit(1)])).toBe(true)
    expect(admitted([lit(1), lit(2)])).toBe(true)
    expect(admitted([lit(1), numLit, lit(7), lit(8)])).toBe(true)
    expect(admitted([numLit, lit(0)])).toBe(true)
  })

  it("refuses a missing start, a non-number start, a delete count that may be `undefined`, or a non-number count", () => {
    expect(admitted([])).toBe(false)
    expect(admitted([str])).toBe(false)
    expect(admitted([strLit, lit(1)])).toBe(false)
    expect(admitted([lit(0), maybe])).toBe(false)
    expect(admitted([lit(0), str])).toBe(false)
    expect(admitted([lit(0), strLit])).toBe(false)
  })

  it("the guard is splice's own: a push of a string item on the same builder is admitted", () => {
    const update: TsirExpr = { k: "extCall", ext: "x:es/Array#prototype.push" as never, receiver: out, args: [str], ...container }
    const body: TsirStmt[] = [
      { k: "let", id: "l:out" as never, name: "out", type: container.type, mutable: false, init: freshArray },
      { k: "expr", expr: update },
      { k: "return", value: varOf("l:out") },
    ]
    expect(admittedLocalBuilders(body).has(update)).toBe(true)
  })
})

/** T-P6-296: the write into a union local on a body built by hand; the programs are in the fixture below and in
 * `packages/translate/test/accepted-then-rejected.test.ts`. */
describe("T-P6-296 rebuildUnionWrites", () => {
  const span = { file: REL, start: 0, end: 0, line: 1, column: 1 }
  const ref = (decl: string) => ({ k: "ref", decl })
  const decls = new Map<string, TsirTypeDecl>([
    ["t:U", { k: "union", id: "t:U", name: "U", tagField: "kind", variants: [{ tag: "c", record: "t:C" }, { tag: "d", record: "t:D" }] }],
    ["t:C", { k: "record", id: "t:C", name: "C", exact: true, fields: [{ name: "r", type: { k: "num" }, optional: false, readonly: false }], constants: [{ name: "kind", value: "c" }] }],
    ["t:Other", { k: "record", id: "t:Other", name: "Other", exact: true, fields: [{ name: "r", type: { k: "num" }, optional: false, readonly: false }] }],
  ] as unknown as [string, TsirTypeDecl][])
  /** `let s: U = { r: 1 }; if (true) { true }; s.r = s.r; return s`, the write's place recorded as read at `type`. */
  const bodyOf = (type?: string): readonly TsirStmt[] => {
    const read = { k: "var", ref: "l:s", type: ref(type ?? "t:U"), span }
    const target = { k: "field", base: { k: "local", local: "l:s" }, name: "r" }
    if (type !== undefined) recordWrittenValue(target as never, read as never)
    const yes = { k: "lit", value: true, type: { k: "bool" }, span }
    return [
      { k: "let", id: "l:s", name: "s", type: ref("t:U"), mutable: true, init: { k: "object", decl: "t:C", fields: [], type: ref("t:C"), span } },
      { k: "if", cond: yes, then: [{ k: "expr", expr: { ...yes } }], else: [] },
      { k: "assign", target, value: { k: "field", obj: read, name: "r", optionalChain: false, type: { k: "num" }, span } },
      { k: "return", value: { k: "var", ref: "l:s", type: ref("t:C"), span } },
    ] as unknown as TsirStmt[]
  }

  it("rebuilds the record the place is read at, shares no expression, and changes no other statement", () => {
    const body = bodyOf("t:C")
    expect(uncarriedWriteRefusal(body, decls)).toBeUndefined()
    rebuildUnionWrites(body, decls)
    expect(body[2]).toMatchObject({ k: "assign", target: { k: "local", local: "l:s" }, value: { k: "spreadUpdate", base: { k: "var", ref: "l:s", type: ref("t:C") }, fields: [{ name: "r" }], type: ref("t:C") } })
    for (const i of [0, 1, 3]) expect(body[i]).toEqual(bodyOf("t:C")[i])
    // The write reads the old field: the read of `s` in it and the spread's are two nodes.
    const [, , write] = body as unknown as readonly { readonly value: { readonly base: unknown; readonly fields: readonly { readonly value: { readonly obj: unknown } }[] } }[]
    expect(write!.value.fields[0]!.value.obj).toEqual(write!.value.base)
    expect(write!.value.fields[0]!.value.obj).not.toBe(write!.value.base)
  })

  it("a constant of a record is a field of its values, and of no other record's", () => {
    const tagWrite = (record: string) => {
      return [
        { k: "let", id: "l:s", name: "s", type: ref(record), mutable: true, init: { k: "object", decl: record, fields: [], type: ref(record), span } },
        { k: "assign", target: { k: "field", base: { k: "local", local: "l:s" }, name: "kind" }, value: { k: "lit", value: "c", type: { k: "lit", value: "c" }, span } },
      ] as unknown as TsirStmt[]
    }
    expect(uncarriedWriteRefusal(tagWrite("t:C"), decls)).toBeUndefined()
    expect(uncarriedWriteRefusal(tagWrite("t:Other"), decls)?.message).toContain("`s.kind` is assigned in place")
  })

  it("leaves a write whose variant is not known in place, and refuses it", () => {
    for (const body of [bodyOf(), bodyOf("t:U")]) {
      rebuildUnionWrites(body, decls)
      expect(body).toEqual(bodyOf())
      expect(uncarriedWriteRefusal(body, decls)?.message).toContain("`s.r` is assigned in place")
    }
  })

  it("the refusal is at the first of the writes, and counts the others", () => {
    const [declaration, , write] = bodyOf("t:U") as unknown as [TsirStmt, TsirStmt, { readonly value: TsirExpr }]
    const later = { ...write, value: { ...write.value, span: { ...span, line: 2 } } } as unknown as TsirStmt
    const refused = uncarriedWriteRefusal([declaration, write as unknown as TsirStmt, later], decls)
    expect(refused?.span).toEqual(span)
    expect(refused?.message).toContain("(and 1 more in this declaration)")
  })

  it("the test-only extraction that keeps what is refused keeps these writes, in place", async () => {
    const fixtureDir = "packages/translate/test/fixtures/accepted-then-rejected"
    const writes = async (file: string, name: string) => {
      const { program } = await extractProgram(`${fixtureDir}/tsconfig.json`, { repoRoot: repositoryRoot(), keepReceiverMutation: true, reportOwnershipOnly: true, onlyModule: `${fixtureDir}/${file}` })
      return program.modules.flatMap((m) => m.functions).find((f) => f.name === name)?.body.flatMap((s) => (s.k === "assign" ? [s.target.k] : []))
    }
    expect(await writes("input.ts", "own")).toEqual(["field"])
    expect(await writes("refused.ts", "sharedUnknown")).toEqual(["field"])
  })
})

/** T-P6-296: the programs of the Lean test `packages/translate/test/accepted-then-rejected.test.ts`, as the front end makes them. */
describe("T-P6-296 a field write on a `let` of a union: the fixture", () => {
  const DIR = "packages/translate/test/fixtures/accepted-then-rejected"
  const extracted = () => extractCached(`${DIR}/tsconfig.json`, repositoryRoot())
  /** What each refusal says, by the name the rows below give it. */
  const REASONS = {
    unknown: "no single record with that field is known here",
    aliased: "rebinds only the root name",
    "handed out": "in a finally block after `return` moved it out",
  }

  it("every write of the accepted programs is the rebuild of a union local, or a write into a local declared at a record", async () => {
    const { program, outcomes } = await extracted()
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/input.ts#`) && o.status !== "extracted")).toEqual([])
    const module = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const inPlace = new Set<string>()
    let rebuilt = 0
    const bodies: readonly { readonly name: string; readonly root: readonly TsirStmt[] | TsirExpr }[] = [...module.functions.map((f) => ({ name: f.name, root: f.body })), ...module.constants.map((c) => ({ name: c.name, root: c.value }))]
    for (const { name, root } of bodies) {
      const stmt = (s: TsirStmt): void => {
        if (s.k !== "assign") return
        if (s.target.k !== "local") inPlace.add(name)
        else if (s.value.k === "spreadUpdate") rebuilt++
      }
      if (Array.isArray(root)) walkStmts(root as readonly TsirStmt[], { stmt })
      else walkExpr(root as TsirExpr, { stmt })
    }
    expect([...inPlace].sort()).toEqual(["tagOfVariant", "untagged"])
    // Each of the other writes of the file, counted there.
    expect(rebuilt).toBe(52)
  })

  it("a write with no known variant, of no field of the record, or that another name may see is refused at its place", async () => {
    const { program, outcomes } = await extracted()
    const answersOf = (rel: string): Record<string, readonly unknown[]> => {
      const lines = readFileSync(resolve(repositoryRoot(), rel), "utf8").split("\n")
      const messages = new Map(program.diagnostics.filter((d) => d.span.file === rel).map((d) => [d.span.line, d.message]))
      return Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${rel}#`)).map((o) => {
        const name = o.decl.slice(o.decl.indexOf("#") + 1)
        const found = messages.get(lines.findIndex((l) => new RegExp(`^export (?:function|const) ${name}\\b`).test(l)) + 1)
        return [name, [o.codes.join(), Object.entries(REASONS).find(([, text]) => found?.includes(text) === true)?.[0] ?? found]]
      }))
    }
    const all = (names: readonly string[], why: string, code = "TSL-E314") => Object.fromEntries(names.map((name) => [name, [code, why]]))
    expect(answersOf(`${DIR}/refused.ts`)).toEqual({
      ...all(["sharedUnknown", "sharedByKey", "sharedByCast", "severalLeft", "sharedInLambda", "SHARED_IN_CONSTANT"], "unknown"),
      ...all(["handedOut", "handedOutRecord"], "handed out", "TSL-E300"),
      ...all(["aliased", "closure", "reassigned", "fixed", "parameter", "nested"], "aliased"),
    })
    expect(answersOf(`${DIR}/no-field.ts`)).toEqual(all(["noField", "noFieldOfVariant"], "unknown"))
    // Every write the emission does not carry is counted, and the first is named.
    expect(program.diagnostics.find((d) => d.message.includes(`\`s.n\` is assigned in place`) && d.message.includes("(and 1 more in this declaration)"))).toBeDefined()
  })
})

/** T-P6-336: the programs of the Lean test `packages/translate/test/call-of-a-claimed-function.test.ts`, which reads a recording and so runs no front end. */
it("T-P6-336: a write to a field that the variants of a union have at different types, and a call of a claimed function, end no extraction", async () => {
  const DIR = "packages/translate/test/fixtures/call-of-a-claimed-function"
  const { outcomes } = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot())
  const own = outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`))
  expect(own.length).toBeGreaterThan(30)
  expect(own.filter((o) => o.status !== "extracted")).toEqual([])
})
