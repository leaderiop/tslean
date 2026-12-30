import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm, scalarTerm } from "./support/scalar-terms.ts"
import { ENDS, thrownTest } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-190: a function no local holds carries its type where it is read (measured, tested, indexed, iterated, discarded),
 * and in a block of a `try` that carries locals a call that takes a function, or gives one back, runs at the declared error
 * type. Every row runs the fixture function in Node and becomes a `#guard` on the emitted Lean (the value, or that it
 * throws), through the real compiler. */

const DIR = "packages/translate/test/fixtures/function-value-in-place"
const REL = `${DIR}/input.ts`
/** The functions that hand on what they read under a key nobody knows: a program of their own (T-P6-461). */
const ANY_CODE = `${DIR}/any-code.ts`

type Js = (...args: readonly unknown[]) => unknown

const NUMBERS = [0, 1, 2, 7]


/** An argument of the type, in Node and in Lean: the identity (or `true`) for a function, a present option above 1. */
function argument(type: TsirType, n: number): readonly [unknown, string] {
  switch (type.k) {
    case "fn":
      return type.result.k === "bool" ? [() => true, "(fun _ => pure true)"] : [(x: unknown) => x, "(fun n => pure n)"]
    case "array": {
      const [js, text] = argument(type.elem, n)
      return [[js], `[${text}]`]
    }
    case "option": {
      const [js, text] = argument(type.some, n)
      return n > 1 ? [js, `(some ${text})`] : [undefined, "none"]
    }
    case "ref":
      return [{ run: (x: unknown) => x }, "{ run := (fun n => pure n) }"]
    default:
      return [n, numberTerm(n)]
  }
}

type Observed = { readonly value: unknown } | { readonly thrown: unknown }

/** What the function does in Node; a function it returns is called with 5, of an array of them the length is read. */
function observe(fn: Js, args: readonly unknown[]): Observed {
  try {
    const value = fn(...args)
    return { value: typeof value === "function" ? (value as Js)(5) : Array.isArray(value) ? value.length : value }
  } catch (thrown) {
    return { thrown }
  }
}

interface Fixture {
  readonly mod: TsirModule
  readonly text: string
  readonly js: Readonly<Record<string, unknown>>
  /** The exported functions. */
  readonly names: readonly string[]
}

async function fixture(rel = REL): Promise<Fixture> {
  const { program, outcomes } = await recorded(`${DIR}/${rel === REL ? "tsconfig.json" : "tsconfig.any-code.json"}`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  const mod = program.modules.find((m) => m.path === rel) as TsirModule
  const js = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, unknown>
  return { mod, text: moduleText(mod).join("\n"), js, names: Object.keys(js).filter((name) => typeof js[name] === "function") }
}

/** The texts of both programs. */
const texts = async (): Promise<{ readonly text: string }> => ({ text: `${(await fixture()).text}\n${(await fixture(ANY_CODE)).text}` })

/** The text of one declaration. */
function declaration(text: string, name: string): string {
  const found = new RegExp(`^def ${name} [\\s\\S]*?(?=^(?:def|end|theorem|partial_fixpoint) ?|(?![\\s\\S]))`, "m").exec(text)
  if (found === null) throw new Error(`no declaration ${name}`)
  return found[0]
}

function guardFor({ mod, text }: Fixture, name: string, n: number, node: Observed): string {
  const fn = mod.functions.find((f) => f.name === name)!
  const applied = [name, ...fn.params.map((p) => argument(p.type, n)[1])].join(" ")
  const call = fn.result.k === "fn" ? `(${applied}) >>= fun g => g (TsLean.JsNum.int 5)` : fn.result.k === "array" ? `(${applied}) >>= fun g => pure (TsLean.Array.length g)` : applied
  const error = /: TsLean\.JsResult (\S+) /.exec(declaration(text, name).split("\n")[0]!)![1]!
  const arm = "thrown" in node ? `| ${ENDS.throws(thrownTest(node.thrown, fn.throws, mod))}` : `| some (.ok v) => v == ${numberTerm(node.value)}`
  return `#guard (match ((${call} : TsLean.JsResult ${error === "ε" ? "TsLean.TslValue" : error} TsLean.JsNum)).run with ${arm} | _ => false)`
}

const observed = ({ mod, js }: Fixture, name: string, n: number): Observed =>
  observe(js[name] as Js, mod.functions.find((f) => f.name === name)!.params.map((p) => argument(p.type, n)[0]))

const probe = ({ mod, text }: Fixture, guards: readonly string[]): string =>
  [HEADER([mod]), text, `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

describe("a function value that no `let` types (T-P6-190)", () => {
  it.each([[REL, 170, 8, [true, false]], [ANY_CODE, 10, 0, [false]]] as const)("every row agrees with Node in the real Lean compiler, for every function and constant of %s", { timeout: 900000 }, async (rel, functions, numbers, thrown) => {
    const f = await fixture(rel)
    expect(f.names.length).toBeGreaterThan(functions)
    const rows = f.names.flatMap((name) => NUMBERS.map((n) => ({ name, n, node: observed(f, name, n) })))
    // Both outcomes occur in the first program, so neither arm of the guard is idle.
    expect(new Set(rows.map((row) => "thrown" in row.node))).toEqual(new Set(thrown))
    const constants = Object.entries(f.js).filter(([, value]) => typeof value === "number" || typeof value === "boolean")
    expect(constants).toHaveLength(numbers)
    const guards = [
      ...rows.map((row) => guardFor(f, row.name, row.n, row.node)),
      ...constants.map(([name, value]) => `#guard ${name} == ${scalarTerm(value)}`),
    ]
    const outcome = await lean(probe(f, guards), { name: `FunctionValueInPlace${rel === REL ? "" : "AnyCode"}Probe` })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards with a wrong outcome are rejected by the same probe", { timeout: 900000 }, async () => {
    const f = await fixture()
    const wrong = [guardFor(f, "inPlace", 7, { value: 2 }), guardFor(f, "passed", 0, { value: 0 }), guardFor(f, "carriedFunction", 0, { thrown: true }), "#guard cLen == TsLean.JsNum.int 2"]
    const outcome = await lean(probe(f, wrong), { name: "FunctionValueInPlaceControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(4)
  })

  it("a value read in place carries its type, once for each time it is written, and a value a use types keeps its text", async () => {
    const { text } = await texts()
    const FNS = "(List (TsLean.JsNum → TsLean.JsResult ε TsLean.JsNum))"
    const INCREMENT = `${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}.increment`
    const LIST = `(TsLean.List.ofArray [${INCREMENT}])`
    expect(declaration(text, "incInPlace")).toContain(`return (TsLean.Array.length (${LIST} : ${FNS}))`)
    expect(declaration(text, "slicedDropped").replaceAll(/_\d+/g, "_N")).toContain(`let slice_N ← TsLean.Array.slice (${LIST} : ${FNS}) (TsLean.JsNum.int 0) (TsLean.Array.length (${LIST} : ${FNS}))\n    let _ : ${FNS} := slice_N\n`)
    // Only what the row writes is a copy of its receiver: the text of an argument stands as it is.
    const NAMES = namespacePrefix(REL, DEFAULT_LEAN_ROOT)
    for (const [name, argument] of [["fixedPrefixConcat", "steps2"], ["fixedSelfConcat", "steps"]]) expect(declaration(text, name!), name).toContain(`(TsLean.Array.concat ${NAMES}.steps ${NAMES}.${argument})`)
    expect(declaration(text, "prefixSlice")).toContain(`← TsLean.Array.slice (${NAMES}.steps : ${FNS}) (TsLean.Array.length (${NAMES}.steps2 : ${FNS})) (TsLean.Array.length (${NAMES}.steps : ${FNS}))\n`)
    // A receiver that has a type of its own is written twice as it is.
    expect(declaration(text, "fixedSliceParameter")).toContain("← TsLean.Array.slice hs (TsLean.JsNum.int 1) (TsLean.Array.length hs)\n")
    // A name holds the value of a binding: the comparison with `undefined` is decided from the type and drops the value.
    expect(declaration(text, "assertedIdx")).toMatch(/let held_\d+ : \(TsLean\.JsNum → TsLean\.JsResult ε TsLean\.JsNum\) := nonNull_\d+\n/)
    // A constant that holds no function has no error type to bind.
    expect(declaration(text, "cInc")).toContain("TsLean.JsResult _root_.Empty TsLean.JsNum")
    expect(declaration(text, "fixedConstants")).toContain("TsLean.JsResult ε TsLean.JsNum")
    // What a loop iterates carries its type, as a local does (T-P6-722).
    expect(declaration(text, "fixedIterCalled")).toMatch(new RegExp(`for g in \\(.* : ${FNS.replaceAll(/[().]/g, "\\$&")}\\) do`, "s"))
    // A local has the type of its function, so its value needs none; nor does what a callback or a parameter takes.
    const typed = (name: string, local: string): void => expect(declaration(text, name), name).toMatch(new RegExp(`let (?:mut )?${local} : `))
    const untyped = (name: string, local: string): void => expect(declaration(text, name), name).not.toMatch(new RegExp(`let (?:mut )?${local} : `))
    for (const name of ["fixedPassedLen", "fixedNzIndex", "fixedAdderArr", "fixedMapGet", "fixedThrowerToProgram", "fixedExprStmt"]) expect(declaration(text, name).split("\n").slice(1).join("\n").replaceAll(/^( *let (?:mut )?\w+) : .*? := /gm, "$1 := "), name).not.toContain("JsResult")
    for (const name of ["tryAfterMapped", "fixedCarriedUsedBefore", "fixedFieldNumber"]) typed(name, "f")
    for (const name of ["tupleUncalled", "nullishLeftOpen"]) typed(name, "g")
    expect(declaration(text, "fixedOrLeftOpen")).toMatch(/let or_l_\d+ := TsLean\.Array\.getIndex/)
    for (const name of ["fixedExprStmt", "fixedDiscardedParameter", "fixedDiscardedCall"]) untyped(name, "_")
    // A result of numbers needs no type, whatever it was made from; an operand that lands as it is carries its type once.
    expect(declaration(text, "fixedCalledInPlace")).not.toContain("held_")
    expect(declaration(text, "nullishLeftOpen").match(/ : \(Option \(/g)).toHaveLength(1)
    expect(declaration(text, "fixedCalledInPlace").match(/JsResult ε TsLean\.JsNum\)/g)).toHaveLength(1)
  })

  it("in a block of a carrying `try` a call that hands a function on names the declared error type, and no other call does", async () => {
    const { text } = await texts()
    const named = (name: string, error = "TsLean.TslValue"): number => declaration(text, name).split(` : TsLean.JsResult ${error} _)`).length - 1
    const calls = {
      passed: 1, mapped: 1, fixedAdderLocal: 2, twiceIn: 1, finallyFn: 1, handlerFn: 1, loopInTry: 1, nestedTry: 2, chainIn: 1,
      // A function whose error type is fixed, a local's own, a call outside the `try`, a lambda's body, a `try` that carries nothing.
      fixedPassedPos: 0, fixedParamCalled: 0, fixedPlainCall: 0, fixedLocalHandsOutside: 0, fixedLocalHandsOn: 0, fixedInnerPlainOnly: 0, ownParameter: 0,
    }
    expect(Object.fromEntries(Object.keys(calls).map((name) => [name, named(name)]))).toEqual(calls)
    expect(declaration(text, "declaredError")).toMatch(/← \(\S+\.apply h v : TsLean\.JsResult \S+\.Record_Failure _\)/)
  })
})
