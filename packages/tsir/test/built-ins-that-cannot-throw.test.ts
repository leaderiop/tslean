import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { arbitraryFor } from "../../drt/src/arbitrary.ts"
import { typeTable } from "../src/decls.ts"
import type { TsirExpr, TsirType, TsirTypeDecl } from "../src/schema.ts"
import { valueCodec } from "../src/value.ts"
import { builtinCallThrows, builtinRow, catalogueRows, GLOBAL_OWNER, GREATEST_TEXT_LENGTH, type BuiltinRow, type TypeResolver } from "../src/builtins/index.ts"

/** T-P6-322: what each built-in can throw by itself is a fact of its catalogue row, read from ECMA-262. This file runs every
 * row that claims anything in Node: on the values the differential test generates at the types of the signature, and on
 * directed ones. Three claims are tested:
 *  - whatever Node throws, the row names (or it says `anything`);
 *  - at a literal the row is exact: it claims a throw exactly when Node throws;
 *  - every error a row names is one Node throws on some call, so no row claims a throw that cannot happen. */

const span = { file: "probe.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const BIG: TsirType = { k: "bigint" }
const UNDEF: TsirType = { k: "undef" }
const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
const lib = (name: string): TsirType => ({ k: "opaque", origin: { k: "lib", name: `es/${name}` } })
const FN: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null }
const RECORD: TsirTypeDecl = { k: "record", id: "t:probe.ts#R" as never, name: "R", fields: [{ name: "n", type: NUM, optional: false }] as never, exact: false }
const REF: TsirType = { k: "ref", decl: RECORD.id }
const NUMS = list(NUM)
const NUM_MAP: TsirType = { k: "map", key: STR, value: NUM }
const NUM_SET: TsirType = { k: "set", elem: NUM }

const TYPES: TypeResolver = { resolve: (type) => type, declares: (type) => type.k === "ref" }
const CODEC = valueCodec(typeTable([RECORD]))

/** A value at a type. `expr`: the TSIR of an argument whose form counts. */
interface At {
  readonly type: TsirType
  readonly value: () => unknown
  readonly expr?: TsirExpr
}
const at = (type: TsirType, value: () => unknown, expr?: TsirExpr): At => ({ type, value, ...(expr === undefined ? {} : { expr }) })
/** The value as the source would write it: a literal, or `undefined`. */
const literal = (value: unknown): At => {
  if (value === undefined) return at(UNDEF, () => undefined, { k: "libConst", model: "lib:es/undefined#value", type: UNDEF, span } as unknown as TsirExpr)
  const type = typeof value === "number" ? NUM : typeof value === "string" ? STR : BOOL
  return at(type, () => value, { k: "lit", value, type, span } as TsirExpr)
}
const exprOf = (arg: At): TsirExpr => arg.expr ?? ({ k: "var", ref: "l:probe_v", type: arg.type, span } as TsirExpr)

interface Outcome {
  readonly thrown: string | null
  /** The error says that a text is longer than the engine allows. */
  readonly tooLong?: true
}
/** The pinned Node is 22.22.0 (H-8). These members of the catalogue came later, so nothing can be run there. */
const NODE = Number((process as unknown as { readonly versions: { readonly node: string } }).versions.node.split(".")[0])
const NOT_IN_NODE_22: ReadonlySet<string> = new Set(["Math.f16round"])
/** The user code of these tests throws this. */
class Boom {}
/** What Node does: the name of a built-in error, `user code` for anything else, or `null`. */
function nodeOf(row: BuiltinRow, self: unknown, args: readonly unknown[]): Outcome {
  const { owner, member, placement } = row.ref
  if (NODE < 24 && NOT_IN_NODE_22.has(`${owner}.${member}`)) return { thrown: null }
  const target = placement === "instance" ? self : owner === GLOBAL_OWNER ? globalThis : (globalThis as Record<string, unknown>)[owner]
  try {
    const found = (target as Record<string, unknown>)[member]
    if (typeof found === "function") found.apply(target, args as unknown[])
    else expect(found, `${owner}#${member} is not in this Node`).not.toBeUndefined()
    return { thrown: null }
  } catch (error) {
    if (error instanceof RangeError && error.message === "Invalid string length") return { thrown: error.name, tooLong: true }
    return { thrown: error instanceof Error ? error.name : "user code" }
  }
}

function claimOf(row: BuiltinRow, self: At | null, args: readonly At[], writable: boolean): readonly string[] {
  const { owner, member, placement } = row.ref
  const id = placement === "instance" ? `x:es/${owner}#prototype.${member}` : /^(Math|JSON|Reflect|globalThis)$/.test(owner) ? `x:es/${owner}#${member}` : `x:es/${owner}Constructor#${member}`
  const call = { k: "extCall", ext: id, ...(self === null ? {} : { receiver: exprOf(self) }), args: args.map(exprOf), type: NUM, span } as unknown as Extract<TsirExpr, { k: "extCall" }>
  return builtinCallThrows(call, { types: TYPES, writable: () => writable, initialiser: () => undefined })
}

/** One group of members with the calls to run. */
interface Group {
  readonly owner: string
  readonly placement: "instance" | "static"
  readonly members: string
  /** The receivers: a type the DRT generates, or values. */
  readonly self?: TsirType | readonly At[]
  /** Argument lists: each a list of types the DRT generates, or of values. */
  readonly args?: readonly (readonly (TsirType | At)[])[]
  /** Literal argument lists, where the claim is exact on the receivers `exactOn`. */
  readonly literals?: readonly (readonly unknown[])[]
  readonly exactOn?: At
  /** Calls that run user code, or meet an error only the values decide. */
  readonly odd?: readonly (readonly [self: At | null, ...args: At[]])[]
}

const boom = (): never => {
  throw new Boom()
}
const boomText = at(REF, () => ({ n: 1, toString: boom }))
const boomList = at(list(REF), () => [{ n: 1, toString: boom }, { n: 2, toString: boom }])
const boomPattern = (symbol: symbol): At => at(REF, () => ({ [symbol]: boom }))
const boomIterable = at(lib("Iterable"), () => ({ [Symbol.iterator]: boom }))
const TEXT = literal("abab")
const regexp = (source: string, flags: string): At => at(lib("RegExp"), () => new RegExp(source, flags))
const frozenRegexp = at(lib("RegExp"), () => Object.freeze(/a/g))
const add = at(FN, () => (a: number, b: number) => a + b)
const isBig = at(FN, () => (x: number) => x > 1)
const DATES = [0, 951782400000, -1, 8.64e15, Number.NaN].map((t) => at(lib("Date"), () => new Date(t)))
const VALID_DATES = DATES.slice(0, 4)
const REGEXPS = [regexp("a", ""), regexp("a", "g"), regexp("(b)|c", "y")]
const DIGITS = [[], [undefined], [0], [0.5], [-0.5], [1], [2], [2.5], [36], [36.5], [37], [100], [100.5], [101], [-1], [Number.POSITIVE_INFINITY], [Number.NaN]]
const LOCALE = [[], [undefined], [undefined, undefined]]
const BAD_LOCALE = literal("not a locale!")
const FIELDS = "FullYear Month Date Hours Minutes Seconds Milliseconds".split(" ")

const GROUPS: readonly Group[] = [
  { owner: "String", placement: "instance", members: "at charAt charCodeAt codePointAt", self: STR, args: [[], [NUM]] },
  { owner: "String", placement: "instance", members: "concat", self: STR, args: [[], [STR], [STR, STR]] },
  { owner: "String", placement: "instance", members: "endsWith includes indexOf lastIndexOf startsWith", self: STR, args: [[STR], [STR, NUM]] },
  { owner: "String", placement: "instance", members: "slice substring substr", self: STR, args: [[NUM], [NUM, NUM]] },
  { owner: "String", placement: "instance", members: "padEnd padStart", self: STR, args: [[NUM], [NUM, STR]], literals: [...DIGITS, ...[0, 0.5, 1, Number.POSITIVE_INFINITY].flatMap((over) => [[], [undefined], [""], ["b"], ["bcd"]].map((filler) => [GREATEST_TEXT_LENGTH + over, ...filler]))], exactOn: TEXT },
  { owner: "String", placement: "instance", members: "isWellFormed length toLowerCase toString toUpperCase toWellFormed trim trimEnd trimStart trimLeft trimRight valueOf big blink bold fixed italics small strike sub sup", self: STR },
  { owner: "String", placement: "instance", members: "anchor fontcolor link", self: STR, args: [[STR]] },
  { owner: "String", placement: "instance", members: "fontsize", self: STR, args: [[STR], [NUM]] },
  { owner: "String", placement: "instance", members: "repeat", self: STR, args: [[NUM]], literals: [...DIGITS.slice(2), ...[0, 0.5, 1].map((over) => [GREATEST_TEXT_LENGTH / 4 + over]), [Number.MAX_VALUE]], exactOn: TEXT },
  { owner: "String", placement: "instance", members: "normalize", self: STR, args: [[STR]], literals: [[], [undefined], ["NFC"], ["NFD"], ["NFKC"], ["NFKD"], ["nfc"], [""]], exactOn: TEXT },
  { owner: "String", placement: "instance", members: "localeCompare", self: STR, args: [[STR]], literals: [["a"], ["a", undefined], ["a", undefined, undefined]], exactOn: TEXT, odd: [[TEXT, TEXT, BAD_LOCALE]] },
  { owner: "String", placement: "instance", members: "toLocaleLowerCase toLocaleUpperCase", self: STR, literals: [[], [undefined]], exactOn: TEXT, odd: [[TEXT, BAD_LOCALE]] },
  { owner: "String", placement: "instance", members: "split", self: STR, args: [[STR], [STR, NUM], ...REGEXPS.map((r) => [r]), [frozenRegexp]], odd: [[TEXT, boomPattern(Symbol.split)]] },
  { owner: "String", placement: "instance", members: "replace", self: STR, args: [[STR, STR], ...REGEXPS.map((r) => [r, STR])], odd: [[TEXT, boomPattern(Symbol.replace), TEXT], [TEXT, frozenRegexp, TEXT]] },
  { owner: "String", placement: "instance", members: "match", self: STR, args: [[STR], ...REGEXPS.map((r) => [r])], odd: [[TEXT, boomPattern(Symbol.match)], [TEXT, frozenRegexp], [TEXT, literal("(")]] },
  { owner: "String", placement: "instance", members: "search", self: STR, args: [[STR], ...REGEXPS.map((r) => [r])], odd: [[TEXT, boomPattern(Symbol.search)], [literal("ba"), at(lib("RegExp"), () => Object.freeze(Object.assign(/a/g, { lastIndex: 1 })))], [TEXT, literal("(")]] },
  { owner: "String", placement: "instance", members: "matchAll", self: STR, args: [[STR], ...REGEXPS.map((r) => [r]), [frozenRegexp]], odd: [[TEXT, boomPattern(Symbol.matchAll)], [TEXT, literal("(")]] },
  { owner: "String", placement: "instance", members: "replaceAll", self: STR, args: [[STR, STR], ...REGEXPS.map((r) => [r, STR])], odd: [[TEXT, boomPattern(Symbol.replace), TEXT], [TEXT, frozenRegexp, TEXT]] },
  { owner: "String", placement: "static", members: "fromCharCode", args: [[], [NUM], [NUM, NUM]] },
  { owner: "String", placement: "static", members: "fromCodePoint", args: [[NUM], [NUM, NUM]], literals: [[], [0], [0x10ffff], [0x110000], [1.5], [-1], [97, 98], [97, -1], [undefined], [97, undefined]], exactOn: TEXT },
  { owner: "String", placement: "static", members: "raw", args: [[at(REF, () => ({ raw: ["a", "b", "c"] })), NUM, STR]], odd: [[null, at(REF, () => ({ raw: ["a", "b"] })), boomText]] },

  { owner: "Number", placement: "instance", members: "toFixed toExponential toPrecision toString", self: NUM, args: [[NUM]], literals: DIGITS, exactOn: literal(1.5) },
  { owner: "Number", placement: "instance", members: "toLocaleString", self: NUM, literals: LOCALE, exactOn: literal(1.5), odd: [[literal(1.5), BAD_LOCALE]] },
  { owner: "Number", placement: "instance", members: "valueOf", self: NUM },
  { owner: "Number", placement: "static", members: "EPSILON MAX_SAFE_INTEGER MAX_VALUE MIN_SAFE_INTEGER MIN_VALUE NEGATIVE_INFINITY NaN POSITIVE_INFINITY" },
  { owner: "Number", placement: "static", members: "isFinite isInteger isNaN isSafeInteger", args: [[NUM], [STR]] },
  { owner: "Number", placement: "static", members: "parseFloat parseInt", args: [[STR]] },
  { owner: "BigInt", placement: "instance", members: "toString", self: [at(BIG, () => 255n)], literals: DIGITS, exactOn: at(BIG, () => 255n) },
  { owner: "BigInt", placement: "instance", members: "toLocaleString", literals: LOCALE, exactOn: at(BIG, () => 255n), odd: [[at(BIG, () => 1n), BAD_LOCALE]] },
  { owner: "BigInt", placement: "instance", members: "valueOf", self: [at(BIG, () => 255n)] },
  { owner: "BigInt", placement: "static", members: "asIntN asUintN", args: [[NUM, at(BIG, () => 5n)]], odd: [[null, literal(-1), at(BIG, () => 5n)], [null, literal(2 ** 53), at(BIG, () => 5n)], [null, literal(64), at(BIG, () => 5n)]] },
  { owner: "Boolean", placement: "instance", members: "valueOf", self: BOOL },

  { owner: "Array", placement: "instance", members: "at flat", self: NUMS, args: [[], [NUM]] },
  { owner: "Array", placement: "instance", members: "concat", self: NUMS, args: [[NUMS], [NUM, NUMS]] },
  { owner: "Array", placement: "instance", members: "entries keys length toReversed values", self: NUMS },
  { owner: "Array", placement: "instance", members: "every filter find findIndex findLast findLastIndex flatMap forEach map some", self: NUMS, args: [[isBig]] },
  { owner: "Array", placement: "instance", members: "includes indexOf lastIndexOf", self: NUMS, args: [[NUM], [NUM, NUM]] },
  { owner: "Array", placement: "instance", members: "slice", self: NUMS, args: [[], [NUM], [NUM, NUM]] },
  { owner: "Array", placement: "instance", members: "toSpliced", self: NUMS, args: [[NUM], [NUM, NUM], [NUM, NUM, NUM]] },
  { owner: "Array", placement: "instance", members: "reduce reduceRight", self: NUMS, args: [[add], [add, NUM], [add, literal(undefined)]] },
  { owner: "Array", placement: "instance", members: "with", self: NUMS, args: [[NUM, NUM]] },
  { owner: "Array", placement: "instance", members: "join", self: list(option(STR)), args: [[], [STR]], odd: [[boomList]] },
  { owner: "Array", placement: "instance", members: "toString", self: list(list(NUM)), odd: [[boomList]] },
  { owner: "Array", placement: "instance", members: "toLocaleString", self: NUMS, odd: [[at(list(REF), () => [{ toLocaleString: boom }])], [at(NUMS, () => [1]), BAD_LOCALE]] },
  { owner: "Array", placement: "instance", members: "toSorted sort", self: NUMS, args: [[], [add], [literal(undefined)]], odd: [[boomList], [boomList, literal(undefined)], [boomList, at(FN, () => () => 0)]] },
  { owner: "Array", placement: "instance", members: "pop reverse shift", self: NUMS },
  { owner: "Array", placement: "instance", members: "push unshift", self: NUMS, args: [[NUM], [NUM, NUM]] },
  { owner: "Array", placement: "instance", members: "splice", self: NUMS, args: [[NUM], [NUM, NUM], [NUM, NUM, NUM]] },
  { owner: "Array", placement: "instance", members: "fill copyWithin", self: NUMS, args: [[NUM, NUM], [NUM, NUM, NUM]] },
  { owner: "Array", placement: "static", members: "isArray", args: [[NUMS], [STR]] },
  { owner: "Array", placement: "static", members: "of", args: [[], [NUM, STR]] },
  {
    owner: "Array",
    placement: "static",
    members: "from",
    args: [[NUMS], [STR], [NUM_MAP], [NUM_SET], [NUMS, isBig], [at(lib("MapIterator"), () => new Map([[1, 2]]).keys(), { k: "extCall", ext: "x:es/Map#prototype.keys", receiver: { k: "var", ref: "l:m", type: NUM_MAP, span }, args: [], type: lib("MapIterator"), span } as unknown as TsirExpr)]],
    odd: [[null, boomIterable], [null, at(REF, () => ({ length: 2 ** 32 }))]],
  },

  { owner: "Map", placement: "instance", members: "clear entries keys size values", self: NUM_MAP },
  { owner: "Map", placement: "instance", members: "delete get has", self: NUM_MAP, args: [[STR]] },
  { owner: "Map", placement: "instance", members: "forEach", self: NUM_MAP, args: [[isBig]] },
  { owner: "Map", placement: "instance", members: "set", self: NUM_MAP, args: [[STR, NUM]] },
  { owner: "Map", placement: "static", members: "groupBy", args: [[NUMS, isBig], [STR, isBig]], odd: [[null, boomIterable, isBig]] },
  { owner: "Set", placement: "instance", members: "clear entries keys size values", self: NUM_SET },
  { owner: "Set", placement: "instance", members: "add delete has", self: NUM_SET, args: [[NUM]] },
  { owner: "Set", placement: "instance", members: "forEach", self: NUM_SET, args: [[isBig]] },
  { owner: "Set", placement: "instance", members: "difference intersection isDisjointFrom isSubsetOf isSupersetOf symmetricDifference union", self: NUM_SET, args: [[NUM_SET], [NUM_MAP]], odd: [[at(NUM_SET, () => new Set([1])), at(REF, () => ({ get size(): number { return boom() } }))]] },

  { owner: "Date", placement: "instance", members: [...FIELDS.flatMap((f) => [`get${f}`, `getUTC${f}`]), "getDay getTime getTimezoneOffset getUTCDay getYear toDateString toJSON toString toTimeString toUTCString valueOf"].join(" "), self: DATES },
  { owner: "Date", placement: "instance", members: [...FIELDS.flatMap((f) => [`set${f}`, `setUTC${f}`]), "setTime setYear"].join(" "), self: DATES, args: [[NUM], [NUM, NUM]] },
  { owner: "Date", placement: "instance", members: "toISOString", self: DATES },
  { owner: "Date", placement: "instance", members: "toLocaleDateString toLocaleString toLocaleTimeString", self: DATES, literals: LOCALE, exactOn: VALID_DATES[0]!, odd: [[VALID_DATES[0]!, BAD_LOCALE]] },
  { owner: "Date", placement: "static", members: "UTC", args: [[NUM], [NUM, NUM]] },
  { owner: "Date", placement: "static", members: "parse", args: [[STR]] },
  { owner: "Date", placement: "static", members: "now" },

  { owner: "RegExp", placement: "instance", members: "dotAll flags global hasIndices ignoreCase lastIndex multiline source sticky unicode unicodeSets", self: REGEXPS },
  { owner: "RegExp", placement: "instance", members: "exec test", self: REGEXPS, args: [[STR]], odd: [[frozenRegexp, TEXT]] },

  { owner: "Object", placement: "static", members: "entries getOwnPropertyNames isExtensible isFrozen isSealed keys values", args: [[REF], [NUMS], [NUM_MAP]] },
  { owner: "Object", placement: "static", members: "hasOwn", args: [[REF, STR]] },
  { owner: "Object", placement: "static", members: "is", args: [[NUM, NUM], [REF, REF]] },
  { owner: "Object", placement: "static", members: "freeze", args: [[REF], [NUMS], [NUM_MAP], [NUM_SET], [STR]], odd: [[null, at(lib("Uint8Array"), () => new Uint8Array(1))]] },
  { owner: "Object", placement: "static", members: "preventExtensions seal", args: [[REF], [NUMS], [NUM_MAP], [NUM_SET], [STR]], odd: [[null, at(lib("Proxy"), () => new Proxy({}, { preventExtensions: () => false }))]] },
  { owner: "Reflect", placement: "static", members: "has", args: [[REF, STR]] },
  { owner: "JSON", placement: "static", members: "parse", args: [[STR], [STR, at(FN, () => (_: string, v: unknown) => v)]] },
  { owner: GLOBAL_OWNER, placement: "static", members: "Boolean Number String", args: [[NUM], [STR], [BOOL]] },
  { owner: GLOBAL_OWNER, placement: "static", members: "isFinite isNaN", args: [[NUM]] },
  { owner: GLOBAL_OWNER, placement: "static", members: "parseFloat parseInt", args: [[STR]] },
]

const isAt = (x: TsirType | At): x is At => typeof (x as Partial<At>).value === "function"
const copy = (value: unknown): unknown => (typeof value === "function" ? value : structuredClone(value))
/** The values the differential test generates at `type`, the same on every run. */
const generated = (type: TsirType, seed: number): At[] => fc.sample(arbitraryFor(type, CODEC), { numRuns: 60, seed }).map((value) => at(type, () => copy(value)))
const columns = (types: readonly (TsirType | At)[]): At[][] => types.map((x, i) => (isAt(x) ? [x] : generated(x, 322 + i)))
const rowsOf = (group: Group): BuiltinRow[] =>
  group.members.split(" ").map((member) => builtinRow({ owner: group.owner, member, placement: group.placement, spelledOwner: group.owner, readonlyView: false }))
const keyOf = ({ ref }: Pick<BuiltinRow, "ref">): string => `${ref.owner} ${ref.placement} ${ref.member}`

/** Every member of `Math` that has a row converts numbers, and the constants convert nothing. */
const MATH: Group = { owner: "Math", placement: "static", members: [...new Set(["E LN10 LN2 LOG10E LOG2E PI SQRT1_2 SQRT2 f16round".split(" "), catalogueRows().filter((row) => row.ref.owner === "Math").map((row) => row.ref.member)].flat())].join(" "), args: [[], [NUM], [NUM, NUM]] }
const ALL = [...GROUPS, MATH]

describe("what a built-in can throw by itself (T-P6-322)", () => {
  it("every row that claims anything is run here, and every row run here claims something", () => {
    // The members the catalogue names, and every member this Node has: a claim about a member no row names is found too.
    const namespaces = new Set(["Math", "JSON", "Reflect", "Atomics", GLOBAL_OWNER])
    const own = (value: unknown): string[] => (value === null || value === undefined ? [] : Object.getOwnPropertyNames(value).filter((name) => name !== "prototype"))
    const members = [...new Set(catalogueRows().map((row) => row.ref.owner))].filter((owner) => !owner.startsWith("Readonly")).flatMap((owner) => {
      const value = owner === GLOBAL_OWNER ? undefined : (globalThis as unknown as Record<string, { prototype?: unknown } | undefined>)[owner]
      return [...own(value).map((member) => [owner, "static", member] as const), ...(namespaces.has(owner) ? [] : own(value?.prototype).map((member) => [owner, "instance", member] as const))]
    })
    const rows = [...catalogueRows(), ...members.map(([owner, placement, member]) => builtinRow({ owner, member, placement, spelledOwner: owner, readonlyView: false }))]
    const claimed = rows.filter((row) => row.facts.throws.k !== "always" && !row.ref.owner.startsWith("Readonly")).map(keyOf)
    const run = ALL.flatMap(rowsOf).map(keyOf)
    expect(run.filter((k) => !claimed.includes(k)), "run, nothing claimed").toEqual([])
    expect(claimed.filter((k) => !run.includes(k)), "claimed, not run").toEqual([])
  })

  it("a member that the pinned Node does not have is missing in Node 22, and only there", () => {
    for (const name of NOT_IN_NODE_22) {
      const [owner, member] = name.split(".") as [string, string]
      expect(member in ((globalThis as Record<string, unknown>)[owner] as object), name).toBe(NODE >= 24)
    }
  })

  it.each(ALL.map((group) => [`${group.owner} ${group.placement} ${group.members}`, group] as const))("%s", (_name, group) => {
    for (const row of rowsOf(group)) {
      const reached = new Set<string>()
      const check = (self: At | null, args: readonly At[], what: string, freezes = true, written = false): void => {
        const operand = row.facts.writes?.operand
        for (const frozen of operand === undefined || !freezes ? [false] : [false, true]) {
          const receiver = self?.value()
          const values = args.map((arg) => arg.value())
          if (frozen) Object.freeze(operand === "receiver" ? receiver : values[0])
          const { thrown, tooLong } = nodeOf(row, receiver, values)
          const claimed = claimOf(row, self, args, !frozen && !Object.isFrozen(receiver) && !(values[0] instanceof RegExp && Object.isFrozen(values[0])))
          const where = `${keyOf(row)} on ${String(what)}${frozen ? ", frozen" : ""}: Node ${thrown}, the row ${JSON.stringify(claimed)}`
          // That no text is too long is a realm assumption, which only what the source writes can show to be false.
          if (thrown === null || (tooLong === true && !written)) continue
          expect(claimed.includes(thrown) || claimed.includes("anything"), where).toBe(true)
          reached.add(claimed.includes(thrown) ? thrown : "anything")
        }
      }
      const selves: readonly (At | null)[] = group.self === undefined ? [group.exactOn !== undefined && group.placement === "instance" ? group.exactOn : null] : "k" in group.self ? generated(group.self, 7) : (group.self as readonly At[])
      for (const types of group.args ?? (group.placement === "instance" || group.literals === undefined ? [[]] : [])) {
        const cells = columns(types)
        const runs = Math.max(selves.length, ...cells.map((c) => c.length))
        for (let i = 0; i < runs; i += 1) check(selves[i % selves.length]!, cells.map((c) => c[i % c.length]!), `sample ${i}`)
        // The same values written as literals.
        for (let i = 0; i < runs; i += 1) check(selves[i % selves.length]!, cells.map((c) => (["number", "string"].includes(typeof c[i % c.length]!.value()) ? literal(c[i % c.length]!.value()) : c[i % c.length]!)), `literal sample ${i}`, true, true)
      }
      for (const [self, ...args] of group.odd ?? []) check(self, args, "a directed call", false)
      for (const values of group.literals ?? []) {
        const args = values.map(literal)
        const { thrown } = nodeOf(row, group.exactOn!.value(), values)
        const claimed = claimOf(row, group.exactOn!, args, true)
        expect(claimed, `${keyOf(row)}(${values.map(String).join(", ")})`).toEqual(thrown === null ? [] : [thrown])
        if (thrown !== null) reached.add(thrown)
      }
      const named = row.facts.throws.k === "when" ? row.facts.throws.cases.map((c) => c.error as string) : []
      expect([...reached].sort(), `${keyOf(row)}: the errors Node threw`).toEqual([...new Set(named)].sort())
    }
  })

  it("a read-only view throws what its owner throws", () => {
    for (const row of catalogueRows().filter((r) => r.ref.owner.startsWith("Readonly"))) {
      expect(row.facts.throws, keyOf(row)).toEqual(builtinRow({ ...row.ref, owner: row.ref.owner.slice("Readonly".length), spelledOwner: row.ref.owner, readonlyView: true }).facts.throws)
    }
  })

  const call = (ext: string, receiver: TsirExpr | undefined, args: readonly TsirExpr[]) => ({ k: "extCall", ext, ...(receiver === undefined ? {} : { receiver }), args, type: NUM, span }) as unknown as Extract<TsirExpr, { k: "extCall" }>
  const value = (type: TsirType): TsirExpr => ({ k: "var", ref: "l:probe_v", type, span }) as TsirExpr
  const claims = (c: Extract<TsirExpr, { k: "extCall" | "libCall" }>, types: TypeResolver = TYPES, inits: ReadonlyMap<string, TsirExpr> = new Map()) =>
    builtinCallThrows(c, { types, writable: () => false, initialiser: (use) => inits.get(use.ref) })

  it("reads a type through its alias, and the element of an optional receiver", () => {
    const alias: TsirType = { k: "ref", decl: "t:probe.ts#Alias" as never }
    const through = (target: TsirType): TypeResolver => ({ resolve: (type) => (type === alias ? target : type), declares: () => false })
    expect(claims(call("x:es/Array#prototype.join", value(option(NUMS)), []))).toEqual([])
    expect(claims(call("x:es/Array#prototype.join", value(option(list(REF))), []))).toEqual(["anything"])
    expect(claims(call("x:es/Array#prototype.join", value(list(alias)), []), through(STR))).toEqual([])
    expect(claims(call("x:es/Array#prototype.join", value({ k: "tuple", elems: [NUM, REF], readonly: false }), []))).toEqual(["anything"])
    expect(claims(call("x:es/Array#prototype.join", value({ k: "tuple", elems: [NUM, STR], readonly: false }), []))).toEqual([])
    expect(claims(call("x:es/ArrayConstructor#from", undefined, [value({ k: "lit", value: "ab" })]))).toEqual([])
  })

  it("a type that claims a value is no value: nothing tests it", () => {
    const two = value({ k: "lit", value: 2 })
    const toFixed = (digits: TsirExpr, inits?: ReadonlyMap<string, TsirExpr>) => claims(call("x:es/Number#prototype.toFixed", value(NUM), [digits]), TYPES, inits)
    expect(toFixed(two)).toEqual(["RangeError"])
    expect(toFixed(value(UNDEF))).toEqual(["RangeError"])
    expect(claims(call("x:es/String#prototype.normalize", value(STR), [value({ k: "lit", value: "NFC" })]))).toEqual(["RangeError"])
    expect(claims(call("x:es/String#prototype.toLocaleUpperCase", value(STR), [value(UNDEF)]))).toEqual(["anything"])
    const cast = (arg: TsirExpr): TsirExpr => ({ k: "assumeCast", arg, to: two.type, assumption: "a:cast.1", type: two.type, span }) as TsirExpr
    expect([toFixed(cast(value(NUM))), toFixed(cast(exprOf(literal(101)))), toFixed(cast(exprOf(literal(2))))]).toEqual([["RangeError"], ["RangeError"], []])
  })

  it("a `const` has the value of its initialiser, through other names, and two that initialise each other have none", () => {
    const name = (ref: string): TsirExpr => ({ k: "var", ref, type: { k: "lit", value: 2 }, span }) as TsirExpr
    const negated = (arg: TsirExpr): TsirExpr => ({ k: "num", op: "neg", args: [arg], type: NUM, span }) as TsirExpr
    const inits = new Map<string, TsirExpr>([["l:d", exprOf(literal(2))], ["l:e", name("l:d")], ["l:minus", negated(name("l:e"))], ["l:none", exprOf(literal(undefined))], ["l:sum", { ...negated(name("l:minus")), op: "add" } as TsirExpr], ["v:a", name("v:b")], ["v:b", name("v:a")]])
    const of = (arg: TsirExpr) => claims(call("x:es/Number#prototype.toFixed", value(NUM), [arg]), TYPES, inits)
    expect(["l:d", "l:e", "l:none"].map((ref) => of(name(ref)))).toEqual([[], [], []])
    expect(["l:minus", "l:sum", "l:param", "v:a"].map((ref) => of(name(ref)))).toEqual(Array(4).fill(["RangeError"]))
    expect(of(negated(name("l:minus")))).toEqual([])
    expect(of(negated(exprOf(literal("-2"))))).toEqual(["RangeError"])
    // One of two values: the second is out of range.
    const choice = (then: TsirExpr, other: TsirExpr): TsirExpr => ({ k: "cond", test: name("l:param"), then, else: other, type: NUM, span }) as TsirExpr
    expect([of(choice(exprOf(literal(2)), exprOf(literal(200)))), of(choice(exprOf(literal(2)), exprOf(literal(2))))]).toEqual([["RangeError"], []])
    expect(of({ k: "libConst", model: "lib:es/NaN#value", type: NUM, span } as unknown as TsirExpr)).toEqual(["RangeError"])
  })

  it("the greatest length of a text is Node's, and a call names the RangeError only where its arguments alone pass it", () => {
    expect("a".repeat(GREATEST_TEXT_LENGTH)).toHaveLength(GREATEST_TEXT_LENGTH)
    expect(() => "a".repeat(GREATEST_TEXT_LENGTH + 1)).toThrow(RangeError)
    const of = (member: string, receiver: TsirExpr, ...args: TsirExpr[]) => claims(call(`x:es/String#prototype.${member}`, receiver, args))
    const over = exprOf(literal(GREATEST_TEXT_LENGTH + 1))
    const most = exprOf(literal(GREATEST_TEXT_LENGTH))
    // A text that is not known has at least one unit in some call.
    expect([of("repeat", value(STR), over), of("repeat", exprOf(literal("a")), over), of("repeat", exprOf(literal("ab")), most)]).toEqual(Array(3).fill(["RangeError"]))
    expect([of("repeat", value(STR), most), of("repeat", exprOf(literal("")), over)]).toEqual([[], []])
    expect("".repeat(GREATEST_TEXT_LENGTH + 1)).toBe("")
    expect([of("padEnd", value(STR), over), of("padEnd", value(STR), over, value(STR)), of("padStart", exprOf(literal("")), over)]).toEqual(Array(3).fill(["RangeError"]))
    expect([of("padEnd", value(STR), value(NUM)), of("padEnd", value(STR), most, exprOf(literal("bcd"))), of("padEnd", value(STR), over, exprOf(literal("")))]).toEqual([[], [], []])
  })

  it("a member of `Math` that is not named can throw anything", () => {
    for (const member of ["sumPrecise", "toString", "somethingNew"]) expect(claims(call(`x:es/Math#${member}`, undefined, [value(NUMS)])), member).toEqual(["anything"])
    expect(claims(call("x:es/Math#max", undefined, [value(NUM)]))).toEqual([])
  })

  it("a separator that may be absent is a primitive, a text writes no `lastIndex`, and a text is no number of digits", () => {
    expect(["ab", "ab,c"].map((s) => [s.split(undefined as never), s.split(",")])).toEqual([[["ab"], ["ab"]], [["ab,c"], ["ab", "c"]]])
    expect(claims(call("x:es/String#prototype.split", value(STR), [value(option(STR))]))).toEqual([])
    expect(claims(call("x:es/String#prototype.split", value(STR), [value(option(REF))]))).toEqual(["anything"])
    // `claims` says that nothing is writable.
    expect(claims(call("x:es/String#prototype.replace", value(STR), [value(STR), value(STR)]))).toEqual([])
    expect(claims(call("x:es/String#prototype.replace", value(STR), [value(lib("RegExp")), value(STR)]))).toEqual(["TypeError"])
    expect(claims(call("x:es/Number#prototype.toFixed", value(NUM), [exprOf(literal("2"))]))).toEqual(["RangeError"])
  })

  it("a substitution whose type repeats a part at each of 24 levels is asked once for each of them (T-P6-382)", () => {
    let asked = 0
    const pair = (elem: TsirType): TsirType => ({ k: "tuple", readonly: true, get elems() { asked++; return [elem, elem] } })
    const raw = (leaf: TsirType) => claims(call("x:es/StringConstructor#raw", undefined, [value(REF), value(Array.from({ length: 24 }).reduce<TsirType>(pair, leaf))]))
    expect([raw(NUM), raw(REF)]).toEqual([[], ["anything"]])
    expect(asked).toBeLessThan(500)
  })

  it("every substitution of `String.raw` counts, and a live iterator of a map is a built-in one", () => {
    const raw = (...substitutions: TsirType[]) => claims(call("x:es/StringConstructor#raw", undefined, [value(REF), ...substitutions.map(value)]))
    expect([raw(), raw(NUM, STR), raw(NUM, REF), raw(REF, NUM)]).toEqual([[], [], ["anything"], ["anything"]])
    const keys = call("x:es/Map#prototype.keys", value(NUM_MAP), [])
    expect(claims(call("x:es/ArrayConstructor#from", undefined, [keys]))).toEqual([])
    expect(claims(call("x:es/ArrayConstructor#from", undefined, [value(lib("MapIterator"))]))).toEqual(["anything"])
  })

  it("a plain object is no iterable, an unknown name is no record, and a value of unknown type is nothing known", () => {
    const plain: TsirType = { k: "map", key: STR, value: NUM, plain: true }
    expect(claims(call("x:es/ArrayConstructor#from", undefined, [value(plain)]))).toEqual(["anything"])
    expect(claims(call("x:es/Set#prototype.union", value(NUM_SET), [value(plain)]))).toEqual(["anything"])
    expect(claims(call("x:es/ObjectConstructor#freeze", undefined, [value(plain)]))).toEqual([])
    expect(claims(call("x:es/ObjectConstructor#freeze", undefined, [value(REF)]), { resolve: (type) => type })).toEqual(["TypeError"])
    for (const id of ["ArrayConstructor#from", "ObjectConstructor#freeze"]) expect(claims(call(`x:es/${id}`, undefined, [value(lib("unknown"))])), id).toHaveLength(1)
  })

  it("a call without a row, of another package, or without the operand it is judged on can throw anything", () => {
    for (const id of ["x:es/Crypto#prototype.randomUUID", "x:effect/Effect#runSync", "x:es/JSON#stringify", "x:es/ArrayConstructor#constructor", "x:es/Function#prototype.call"]) expect(claims(call(id, undefined, [])), id).toEqual(["anything"])
    expect(claims(call("x:es/Array#prototype.join", undefined, []))).toEqual(["anything"])
    expect(claims(call("x:es/String#prototype.split", value(STR), []))).toEqual(["anything"])
  })

  it("a modelled call is judged by its form, not by its row", () => {
    const lib = (model: string, form: string | null) => ({ k: "libCall", model, form, receiver: null, args: [], type: NUM, span }) as unknown as Extract<TsirExpr, { k: "libCall" }>
    expect(claims(lib("lib:es/Map#constructor", "Map.new"))).toEqual([])
    expect(claims(lib("lib:es/JSON#parse", "JSON.parse"))).toEqual(["SyntaxError"])
    expect(claims(lib("lib:es/Array#prototype.flat", null))).toEqual(["anything"])
    expect(claims(lib("pkg:probe/mod#f", null))).toEqual(["anything"])
  })
})
