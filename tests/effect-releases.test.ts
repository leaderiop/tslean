import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { ARRANGES } from "../packages/front/src/adapters/effect-types.ts"
import { KEEPING_RULES, OTHER_RULES, SCHEMA_RULES } from "../packages/front/src/adapters/effect-schema.ts"
import { compareReleases, releaseAt } from "../scripts/effect-releases.mjs"
import { hardCalls } from "../scripts/effect-releases-programs.mjs"
import { runCommand } from "./support/run-command.mjs"

/** T-P6-806: the script that compares two releases of `effect`. Here the one that is installed stands for both, and for a changed one with a function exchanged. */

const FOLDER = join(dirname(fileURLToPath(import.meta.resolve("effect"))), "..")
const installed = await releaseAt(FOLDER)
type Release = typeof installed
type Changed = Record<string, (...given: any[]) => unknown>
const changed = (module: string, functions: Changed): Release => ({ ...installed, [module]: { ...installed[module], ...functions } })
const names = (found: readonly { readonly name: string }[]): readonly string[] => [...new Set(found.map(({ name }) => name))].sort()

describe("effect-releases", () => {
  it("calls every function that the rule for schemas lists", () => {
    const called = new Set(hardCalls().map(({ name }) => name.toLowerCase()))
    const listed = [...[...SCHEMA_RULES.keys()].map((name) => `schema.${name}`), ...[...OTHER_RULES.keys()].map((name) => name.replace("/", ".")), ...[...KEEPING_RULES, ...ARRANGES].filter(([module]) => module !== "pipeable").flatMap(([module, list]) => [...list].map((name) => `${module === "schemaast" ? "schema" : module}.${name}`))]
    expect(listed.length).toBeGreaterThan(150)
    expect(listed.filter((name) => !called.has(name.toLowerCase()))).toEqual([])
  })

  it("finds nothing between a release and itself, and the rows say what it does", () => {
    const { counts, known, once, unknown } = compareReleases([installed, installed], { programs: 300, seed: 3 })
    expect({ known, unknown }).toEqual({ known: [], unknown: [] })
    expect(once).not.toContain("Schema.isMinLength")
    expect(counts).toEqual({ calls: expect.any(Number), effects: 300, schemas: 300 })
    expect(counts.calls).toBeGreaterThan(1500)
  })

  it("finds a function that does something else, whichever of the two is changed", () => {
    const other = changed("String", { trim: (text: string) => text.trimStart() })
    for (const releases of [[installed, other], [other, installed]]) {
      const { known, unknown } = compareReleases(releases, { programs: 0 })
      expect([known, names(unknown)]).toEqual([[], ["String.trim"]])
    }
  })

  it("knows a difference by what both do, and not by the name of the function", () => {
    const stricter = (isRefused: (length: number) => boolean): Release =>
      changed("Schema", {
        isMaxLength: (length: number) => {
          if (isRefused(length)) throw new RangeError("Expected a finite number, got it")
          return installed["Schema"].isMaxLength(length)
        },
      })
    const finite = compareReleases([installed, stricter((length) => !Number.isFinite(length))], { programs: 0 })
    expect([finite.known.map(({ found }) => found.length), finite.unknown]).toEqual([[3], []])
    const negative = compareReleases([installed, stricter((length) => length < 0)], { programs: 0 })
    expect(negative.unknown.map(({ text }) => text)).toEqual(["Schema.isMaxLength(-1)"])
  })

  it("knows a difference of schemas by its cause, and not one that is there without it (T-P6-819)", () => {
    const { Result, Schema: S } = installed as { readonly Result: any; readonly Schema: any }
    const anywhere = (holds: (value: unknown) => boolean, value: unknown): boolean =>
      holds(value) || (typeof value === "object" && value !== null && Object.values(value).some((part) => anywhere(holds, part)))
    /** A release whose `is` has another answer where `holds` is true of the value or of a part of it. */
    const other = (holds: (value: unknown) => boolean): Release =>
      changed("Schema", { is: (schema: unknown) => (value: unknown) => (anywhere(holds, value) ? "another answer" : S.is(schema)(value)) })
    const found = (release: Release) => {
      const { known, unknown } = compareReleases([installed, release], { programs: 1000 })
      return [known.map(({ why }) => why.slice(0, 40)), names(unknown)]
    }
    const [FIELD, ZERO] = ["4.2.3 takes no `constructor` of a protot", "4.2.3 encodes -0 with `NumberFromString`"]
    const isObject = (value: unknown): value is object => typeof value === "object" && value !== null
    // What 4.2.3 does: the field `constructor` is missing in an object that only inherits it, and "-0" is the text of -0.
    const encodes = changed("Schema", {
      encodeUnknownResult: (schema: unknown) => (value: unknown) => {
        const result = S.encodeUnknownResult(schema)(value)
        return Object.is(value, -0) && Result.isSuccess(result) && result.success === "0" ? Result.succeed("-0") : result
      },
    })
    expect(found(encodes)).toEqual([[ZERO], []])
    const fields = changed("Schema", {
      Struct: (given: object) => S.Struct(given),
      is: (schema: any) => (value: unknown) => S.is(schema)(value) && !(Object.hasOwn(schema.fields ?? {}, "constructor") && isObject(value) && !Object.hasOwn(value, "constructor") && "constructor" in value),
    })
    expect(found(fields)).toEqual([[FIELD], []])
    // No such cause: a field of its own; a zero; -0 where it is no text, in a schema of numbers and in any.
    expect(found(other((value) => isObject(value) && Object.hasOwn(value, "constructor")))).toEqual([[], ["a random schema"]])
    expect(found(other((value) => value === 0))).toEqual([[], ["a random schema"]])
    expect(found(other((value) => Object.is(value, -0)))).toEqual([[], ["a random schema"]])
    const strict = changed("Schema", { Number: S.Number.check(S.makeFilter((value: number) => !Object.is(value, -0))) })
    expect(found(strict)).toEqual([[], ["a random schema"]])
  })

  it("finds a row that both releases contradict", () => {
    const wrong = changed("Effect", { catch: (effect: unknown) => effect })
    expect(names(compareReleases([wrong, wrong], { programs: 200 }).unknown)).toEqual(["Effect.catch hands on what it was given", "a random effect"])
  })

  it("finds a row that hands on another object than it was given, in one release and in both (T-P6-342)", () => {
    const { Effect } = installed as { readonly Effect: any }
    const copies = changed("Effect", { map: (effect: unknown, call: (value: unknown) => unknown) => Effect.map(effect, (value: any) => call(typeof value === "object" ? { ...value } : value)) })
    for (const releases of [[installed, copies], [copies, copies]]) {
      expect(names(compareReleases(releases, { programs: 0 }).unknown)).toContain("Effect.map hands on what it was given")
    }
  })

  it("finds a `Brand.nominal` that changes a value, in one release and in both (T-P6-827)", () => {
    const wrong = changed("Brand", { nominal: () => Object.assign((value: unknown) => (Object.is(value, -0) ? 0 : value), { option: null, result: null, is: null }) })
    for (const releases of [[installed, wrong], [wrong, wrong]]) expect(compareReleases(releases, { programs: 0 }).unknown.map(({ text }) => text)).toEqual(["Brand.nominal: each value comes back as it is"])
  })

  it("finds an arm of `Match` that fits another value, in one release and in both (T-P6-825)", () => {
    const { Match } = installed as { readonly Match: any }
    const wrong = changed("Match", { whenOr: (...given: readonly unknown[]) => Match.when(given[0], given.at(-1)) })
    for (const releases of [[installed, wrong], [wrong, wrong]]) expect(compareReleases(releases, { programs: 0 }).unknown.map(({ text }) => text)).toEqual(["Match: whenOr"])
  })

  it("finds a schema that takes another value", () => {
    const wrong = changed("Schema", { NonEmptyArray: installed["Schema"].Array })
    expect(names(compareReleases([installed, wrong], { programs: 200 }).unknown)).toEqual(["a random schema"])
  })

  it("ends with 0, and with 2 where a folder holds no release", () => {
    const run = (...given: readonly string[]) => runCommand(process.execPath, [join(import.meta.dirname, "../scripts/effect-releases.mjs"), ...given])
    const same = run(FOLDER, FOLDER, "20")
    expect([same.code, same.stdout]).toEqual([0, expect.stringContaining("20 effects, 20 schemas, seed 1: 0 differences that are not known")])
    for (const given of [[FOLDER], [FOLDER, import.meta.dirname], [FOLDER, FOLDER, "x"]]) expect(run(...given).code).toBe(2)
  })
})
