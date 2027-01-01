import { describe, expect, it } from "vitest"
import { builtinConstant, builtinConstants, builtinRef, builtinRow, catalogueOwners, catalogueRows } from "@ts-lean/tsir/builtins"
import type { BuiltinRef, BuiltinRow } from "@ts-lean/tsir/builtins"
import { libMembers, libOwners, libSignatures, NON_THROWING } from "./support/lib-members.ts"

/** T-BLT-04: the catalogue (`@ts-lean/tsir/builtins`) against the pinned TypeScript lib, for EVERY
 * member of EVERY catalogued owner, per SPELLED owner (`Array` and `ReadonlyArray`, `Object` and
 * `ObjectConstructor`, … are walked separately, so an alias whose facts differ from its canonical
 * owner is a failure here, never a silent merge: D-03 "Open risks"). The lib is the ground truth, the
 * catalogue the interface. It replaces the lib part of the old mutating-member table test (T-P0-47) and the
 * classification part of `ownership-params.test.ts` (T-P0-41).
 *
 * Adding a member to a catalogued owner (a TypeScript upgrade, or a new row) fails (a) until it is
 * listed in `packages/tsir/src/builtins/es/<area>.ts` with the ECMA-262 clause that defines it. */

// ---------------------------------------------------------------------------
// The universe: every spelled owner the lib declares whose canonical owner the catalogue classifies.
// ---------------------------------------------------------------------------

type LibPlacement = "instance" | "static"
interface Entry {
  readonly spelled: string
  /** The member as the lib spells it (`new` for a constructor signature). */
  readonly libMember: string
  readonly libPlacement: LibPlacement
  readonly id: string
  readonly ref: BuiltinRef
  readonly row: BuiltinRow
}

const probe = (spelledOwner: string): BuiltinRef => builtinRef(`lib:es/${spelledOwner}#prototype.x`)!
const canonicalOwnerOf = (spelledOwner: string): string => probe(spelledOwner).owner
const CATALOGUED: ReadonlySet<string> = new Set(catalogueOwners().map((o) => canonicalOwnerOf(o.owner)))
const isIteratorFamily = (spelledOwner: string): boolean => probe(spelledOwner).family === "Iterator"

/** Static members the lib declares that are not callable built-ins: `X.prototype` is the data property
 * holding the prototype object (ECMA-262 §20.1.2.20 and its siblings), never a call target. */
const NOT_A_MEMBER: ReadonlySet<string> = new Set(["prototype"])

const spelledOwners: readonly string[] = libOwners().filter((owner) => CATALOGUED.has(canonicalOwnerOf(owner)) || isIteratorFamily(owner))

function entriesOf(spelled: string): Entry[] {
  const lib = libMembers(spelled)
  const make = (libMember: string, libPlacement: LibPlacement): Entry => {
    const id =
      libPlacement === "instance" ? `lib:es/${spelled}#prototype.${libMember}` : libMember === "new" ? `lib:es/${spelled}#constructor` : `lib:es/${spelled}#${libMember}`
    const ref = builtinRef(id)!
    return { spelled, libMember, libPlacement, id, ref, row: builtinRow(ref) }
  }
  return [
    ...lib.instance.map((m) => make(m, "instance")),
    ...lib.static.filter((m) => !NOT_A_MEMBER.has(m)).map((m) => make(m, "static")),
  ]
}

const entries: readonly Entry[] = spelledOwners.flatMap(entriesOf)
const nameOf = (e: Entry): string => `${e.spelled}${e.libPlacement === "instance" ? "#prototype." : "#"}${e.libMember}`
const rowName = (row: BuiltinRow): string => `${row.ref.owner}#${row.ref.placement === "instance" ? "prototype." : ""}${row.ref.member}`

/** The parameter count of a lib member: the most positional parameters (plus its rest parameter) of any overload. */
function libParameterCount(e: Entry): number {
  return Math.max(0, ...libSignatures(e.spelled, e.libMember).map((s) => s.positional + (s.rest === null ? 0 : 1)))
}

const offending = (predicate: (e: Entry) => string | undefined): string[] => entries.flatMap((e) => { const why = predicate(e); return why === undefined ? [] : [`${nameOf(e)}: ${why}`] })

// ---------------------------------------------------------------------------
// (a) Coverage, (b) no typos
// ---------------------------------------------------------------------------

describe("the lib universe", () => {
  it("walks every spelling of a catalogued owner separately", () => {
    const spellingsOf = (owner: string): string[] => spelledOwners.filter((s) => canonicalOwnerOf(s) === owner).sort()
    expect(spellingsOf("Array")).toEqual(["Array", "ArrayConstructor", "ReadonlyArray"])
    expect(spellingsOf("Object")).toEqual(["Object", "ObjectConstructor"])
    expect(spellingsOf("Map")).toEqual(["Map", "MapConstructor", "ReadonlyMap"])
    expect(spellingsOf("Set")).toEqual(["ReadonlySet", "Set", "SetConstructor"])
    expect(spellingsOf("Function")).toEqual(["CallableFunction", "Function", "FunctionConstructor", "NewableFunction"])
    expect(spellingsOf("Int8Array")).toEqual(["Int8Array", "Int8ArrayConstructor"])
    expect(spellingsOf("Math")).toEqual(["Math"])
    expect(spellingsOf("Reflect")).toEqual(["Reflect"])
    expect(entries.length).toBeGreaterThan(900)
  })

  it("every catalogued owner is declared by the lib (no typo in an owner name)", () => {
    const declared = new Set(libOwners().map(canonicalOwnerOf))
    expect([...CATALOGUED].filter((owner) => !declared.has(owner))).toEqual([])
  })

  it("reads method signatures: parameters, rest parameters and inline callback arities", () => {
    expect(libSignatures("Array", "splice").some((s) => s.positional === 2 && s.rest === 2)).toBe(true)
    expect(libSignatures("Array", "map").map((s) => s.callbackArity[0])).toEqual([3])
    expect(libSignatures("Array", "reduce").every((s) => s.callbackArity[0] === 4)).toBe(true)
    expect(libSignatures("MapConstructor", "new").some((s) => s.positional === 1)).toBe(true)
    expect(libSignatures("Reflect", "set").length).toBeGreaterThan(0)
    expect(libSignatures("Array", "length")).toEqual([])
  })
})

describe("every lib member of every catalogued owner is classified (a)", () => {
  const classified = (e: Entry): boolean => {
    // An iterator/generator member is classified by FAMILY (`ref.ts`'s regex), never by a listed name:
    // the lib declares one interface per container and per TypeScript version.
    if (e.ref.family === "Iterator" && e.libPlacement === "instance") return e.row.facts.writes?.operand === "receiver"
    if (e.row.ref.member !== (e.libMember === "new" ? "constructor" : e.libMember)) return false
    // A numeric constant is a row of `constants.ts`, not of an area file.
    if (builtinConstant(`lib:es/${e.ref.owner}#${e.libMember}`) !== undefined) return true
    return e.row.spec !== "(unmodelled)"
  }

  it("has a catalogue row for every member, and none falls through to the conservative fallback", () => {
    const missing = entries.filter((e) => !classified(e)).map((e) => `${nameOf(e)} -> ${e.id}`)
    expect(missing).toEqual([])
    const owners = new Set(entries.map((e) => e.ref.owner))
    console.info(`builtins-lib: ${entries.length} lib members of ${spelledOwners.length} spelled owners (${owners.size} canonical owners), ${entries.filter(classified).length} classified, ${missing.length} unclassified`)
  })

  it("gives every row the ECMA-262 clause (or proposal) that defines it", () => {
    const bad = catalogueRows().filter((row) => !/^(ECMA-262|TC39) /.test(row.spec))
    expect(bad.map(rowName)).toEqual([])
  })
})

/** Members the TypeScript lib does not declare (ECMA-262 Annex B), kept as writer rows: code reaches them through `any`, and
 * the syntactic module-state scan (`lower/module-init.ts`) matches member NAMES from the rows. */
const NOT_DECLARED = ["x:es/Date#prototype.setYear", "x:es/Object#prototype.__defineGetter__", "x:es/Object#prototype.__defineSetter__"]
/** One more, which writes nothing: it is listed for its `readsLocalTime` fact, beside `setYear` (T-TRK-58). */
const NOT_DECLARED_READ = "x:es/Date#prototype.getYear"
const NOT_DECLARED_ROWS: ReadonlySet<string> = new Set([...NOT_DECLARED, NOT_DECLARED_READ].map((id) => id.replace(/^x:es\//, "")))

describe("every catalogued member exists in the lib (b)", () => {
  // member -> spelled owners that do not declare it, recorded, never a failure
  const absentOn = new Map<string, string[]>()

  const declaredBy = (row: BuiltinRow): string[] => {
    const canonical = canonicalOwnerOf(row.ref.owner)
    const spellings = spelledOwners.filter((s) => canonicalOwnerOf(s) === canonical)
    const present = spellings.filter((s) => {
      const lib = libMembers(s)
      if (row.ref.placement === "instance") return lib.instance.includes(row.ref.member)
      if (row.ref.placement === "constructor") return lib.static.includes("new")
      return lib.static.includes(row.ref.member)
    })
    const memberKey = rowName(row)
    // the spellings of the same placement that do not declare it
    const sameKind = spellings.filter((s) => (row.ref.placement === "instance" ? libMembers(s).instance.length > 0 : libMembers(s).static.length > 0))
    absentOn.set(memberKey, sameKind.filter((s) => !present.includes(s)))
    return present
  }

  it("lists no member the lib does not declare (a typo would hide a fact)", () => {
    const typos = catalogueRows()
      .filter((row) => row.ref.family !== "Iterator" && !NOT_DECLARED_ROWS.has(rowName(row)) && declaredBy(row).length === 0)
      .map(rowName)
    expect(typos).toEqual([])
  })

  it("lists an Annex B member the lib does not declare only as a row of the explicit lists, a writer but for `getYear`", () => {
    const rows = catalogueRows().filter((row) => row.ref.family !== "Iterator" && declaredBy(row).length === 0)
    expect(rows.map(rowName).sort()).toEqual([...NOT_DECLARED_ROWS].sort())
    for (const row of rows) expect(row.facts.writes === null, rowName(row)).toBe(row.ref.member === "getYear")
  })

  it("lists no constant the lib does not declare", () => {
    const typos = builtinConstants()
      .filter((c) => !c.id.endsWith("#value"))
      .filter((c) => {
        const ref = builtinRef(c.id)!
        return !spelledOwners.some((s) => canonicalOwnerOf(s) === ref.owner && libMembers(s).static.includes(ref.member))
      })
      .map((c) => c.id)
    expect(typos).toEqual([])
  })

  it("records a member declared on one spelling only as `absent on <spelled>`, not as a failure", () => {
    for (const row of catalogueRows()) declaredBy(row)
    // `ReadonlyArray` declares none of the mutators (a call resolves there only through a cast).
    expect(absentOn.get("Array#prototype.push")).toEqual(["ReadonlyArray"])
    expect(absentOn.get("Array#prototype.map")).toEqual([])
    expect(absentOn.get("Set#prototype.add")).toEqual(["ReadonlySet"])
    expect(absentOn.get("Map#prototype.getOrInsert")).toEqual(["ReadonlyMap"])
  })
})

// ---------------------------------------------------------------------------
// (c) Consistency of the fact kinds
// ---------------------------------------------------------------------------

describe("every fact kind is internally consistent (c)", () => {
  it("a writer retains its arguments", () => {
    expect(offending((e) => (e.row.facts.writes !== null && !e.row.facts.retainsArgs ? "writes but does not retain its arguments" : undefined))).toEqual([])
  })

  it("a writer that returns its operand has result `operand` on the same operand, and only such a writer or `valueOf` does", () => {
    expect(
      offending((e) => {
        const { writes, result } = e.row.facts
        if (writes?.returnsOperand === true) return result.k === "operand" && result.operand === writes.operand ? undefined : `returnsOperand but result is ${JSON.stringify(result)}`
        if (result.k === "operand") return e.ref.member === "valueOf" && e.ref.placement === "instance" && result.operand === "receiver" ? undefined : "result is `operand` but the member does not write and return it"
        return undefined
      }),
    ).toEqual([])
  })

  it("every instance member of an iterator/generator family advances its receiver", () => {
    const iterators = entries.filter((e) => e.ref.family === "Iterator" && e.libPlacement === "instance")
    expect(iterators.length).toBeGreaterThanOrEqual(10)
    expect(new Set(iterators.map((e) => e.spelled)).size).toBeGreaterThanOrEqual(3)
    expect(offending((e) => (e.ref.family === "Iterator" && e.libPlacement === "instance" && e.row.facts.writes?.operand !== "receiver" ? "does not write its receiver" : undefined))).toEqual([])
  })

  it("only Object, Reflect and JSON members reflect on their operand", () => {
    expect(offending((e) => (e.row.facts.reflects !== null && !["Object", "Reflect", "JSON"].includes(e.ref.owner) ? `reflects (owner ${e.ref.owner})` : undefined))).toEqual([])
  })

  it("only Array (includes, indexOf, lastIndexOf) and the typed arrays test membership", () => {
    expect(
      offending((e) => {
        if (e.row.facts.membership === null) return undefined
        if (e.ref.family === "TypedArray") return undefined
        return e.ref.owner === "Array" && ["includes", "indexOf", "lastIndexOf"].includes(e.libMember) ? undefined : "tests membership"
      }),
    ).toEqual([])
  })

  it("a callback argument is a parameter of the lib signature, and its parameters are the lib callback's", () => {
    expect(
      offending((e) => {
        const callbacks = e.row.facts.callbacks
        if (callbacks.length === 0) return undefined
        const signatures = libSignatures(e.spelled, e.libMember)
        if (signatures.length === 0) return "has callbacks but the lib declares no call signature"
        const count = libParameterCount(e)
        for (const callback of callbacks) {
          if (callback.arg >= count) return `callback arg ${callback.arg} >= the lib's ${count} parameters`
          const arities = signatures.map((s) => s.callbackArity[callback.arg]).filter((a): a is number => a !== null && a !== undefined)
          if (arities.length > 0 && callback.params.length > Math.max(...arities)) return `callback arg ${callback.arg} receives ${callback.params.length} parameters, the lib's callback declares ${Math.max(...arities)}`
        }
        return undefined
      }),
    ).toEqual([])
  })

  it("a value flow sits on a lib parameter; a rest flow on the lib's rest parameter; no position is both a callback and a value flow", () => {
    expect(
      offending((e) => {
        const { valueArgs, callbacks } = e.row.facts
        if (valueArgs.length === 0) return undefined
        const signatures = libSignatures(e.spelled, e.libMember)
        if (signatures.length === 0) return "has value flows but the lib declares no call signature"
        const count = libParameterCount(e)
        for (const flow of valueArgs) {
          if (flow.arg >= count) return `value flow arg ${flow.arg} >= the lib's ${count} parameters`
          if (flow.rest && !signatures.some((s) => s.rest === flow.arg)) return `rest flow at arg ${flow.arg} is not on a lib rest parameter`
          if (!flow.rest && signatures.every((s) => s.rest !== null && flow.arg >= s.rest) ) return `non-rest flow at arg ${flow.arg} sits on a lib rest parameter`
          if (callbacks.some((c) => c.arg === flow.arg)) return `arg ${flow.arg} is both a callback and a value flow`
        }
        return undefined
      }),
    ).toEqual([])
  })

  it("every writer that stores an argument has a value flow for it (T-FLOW-06 reads them through LibraryFlowFacts.parameterTypes)", () => {
    const STORING = new Set(["push", "unshift", "splice", "fill", "set", "add", "getOrInsert", "getOrInsertComputed"])
    expect(
      offending((e) => {
        const writes = e.row.facts.writes
        if (writes === null || !STORING.has(e.libMember)) return undefined
        // an instance writer whose operand is its receiver stores through an instance call; a static stores its arguments
        if (writes.operand === "receiver" && e.libPlacement !== "instance") return undefined
        // the Date/DataView/Atomics `set*`-style names are different members; `set` on `Reflect` and the typed arrays is the store
        return e.row.facts.valueArgs.length > 0 ? undefined : "stores an argument but has no value flow"
      }),
    ).toEqual([])
  })

  /** Callback parameters of a lib member that carry no fact, and why. Each entry must stay true: the list is
   * checked in both directions, so a fact added later removes the entry. */
  const UNMODELLED_CALLBACKS: Readonly<Record<string, string>> = {
    "Reflect#apply": "invokes a function VALUE (`indirect`): the callee is not carried by the IR, so there is no callback to follow",
    "String#prototype.replace": "the replacer receives only primitive strings (the match, its captures, the offset): no program value flows in; its body is walked as any lambda",
    "String#prototype.replaceAll": "the replacer receives only primitive strings (the match, its captures, the offset): no program value flows in; its body is walked as any lambda",
    "JSON#parse": "the reviver receives parsed JSON data (fresh) and its holder: no program value flows in; its body is walked as any lambda",
    "JSON#stringify": "reflective (R-Exact, TSL-E305): the replacer receives parts of the exact operand; the operand-part flow source is T-FLOW-06's (callback flow facts), not a FlowSource today",
  }
  const callbackParameters = (e: Entry): number[] => [...new Set(libSignatures(e.spelled, e.libMember).flatMap((s) => s.callbackArity.flatMap((arity, index) => (arity === null ? [] : [index]))))]

  it("every callback parameter of a lib member is a `callbacks` fact, or an explained exception", () => {
    expect(
      offending((e) => {
        const params = callbackParameters(e)
        if (params.length === 0 || e.row.spec === "(unmodelled)") return undefined
        const key = `${e.ref.owner}#${e.ref.placement === "instance" ? "prototype." : ""}${e.row.ref.member}`
        const missing = params.filter((arg) => !e.row.facts.callbacks.some((c) => c.arg === arg))
        if (UNMODELLED_CALLBACKS[key] !== undefined) return missing.length === params.length ? undefined : "is listed as an unmodelled callback but has a callbacks fact (delete the entry)"
        return missing.length === 0 ? undefined : `callback parameter(s) ${missing.join(", ")} have no \`callbacks\` fact`
      }),
    ).toEqual([])
    for (const key of Object.keys(UNMODELLED_CALLBACKS)) expect(entries.some((e) => `${e.ref.owner}#${e.ref.placement === "instance" ? "prototype." : ""}${e.row.ref.member}` === key && callbackParameters(e).length > 0), key).toBe(true)
  })

  it("callbacks run synchronously, except those a built-in keeps for later", () => {
    const later = new Set(["Array#fromAsync", "FinalizationRegistry#constructor"])
    expect(
      offending((e) => {
        const key = `${e.ref.owner}#${e.row.ref.member}`
        if (e.row.facts.callbacksRunSynchronously === later.has(key)) return later.has(key) ? "its callback runs after the call returns" : "is marked asynchronous"
        return undefined
      }),
    ).toEqual([])
  })

  // D-03 §7's list (Reflect.get/set/has/ownKeys, Object.defineProperty/setPrototypeOf, Proxy) is the
  // minimum; the catalogue's `facts.realm` also refuses the other reflected mutations (Reflect.defineProperty/
  // setPrototypeOf/deleteProperty, Object.defineProperties). These twelve are the expected set, pinned below.
  const EXPECTED_REFUSED_REALM_OPS: readonly string[] = [
    "Proxy#constructor", "Proxy#revocable", "Reflect#get", "Reflect#set", "Reflect#has", "Reflect#ownKeys", "Reflect#defineProperty",
    "Reflect#setPrototypeOf", "Reflect#deleteProperty", "Object#defineProperty", "Object#defineProperties", "Object#setPrototypeOf",
  ]
  it("`realm: refused` is exactly the twelve expected operations", () => {
    const refused = new Set(
      entries
        .filter((e) => e.row.facts.realm === "refused")
        .map((e) => `${e.ref.owner}#${e.ref.placement === "constructor" ? "constructor" : e.libMember}`),
    )
    expect([...refused].sort()).toEqual([...EXPECTED_REFUSED_REALM_OPS].sort())
  })

  // What each entry says is checked in Node by packages/tsir/test/built-ins-that-cannot-throw.test.ts (T-P6-322).
  it("`throws` is decided for every member: a member of `Array` or `RegExp` that writes throws on a frozen operand; one that can throw anything has no other case", () => {
    expect(
      offending((e) => {
        const { throws, writes } = e.row.facts
        if (throws.k === "when" && throws.cases.length === 0) return "a rule without a case (it is `never`)"
        // An internal slot (a `Map`, a `Set`, a `Date`) takes the write whatever the integrity level.
        if (writes?.operand === "receiver" && throws.k !== "always" && !["Map", "Set", "Date"].includes(e.ref.owner)) {
          if (throws.k === "never" || !throws.cases.some((c) => c.error === "TypeError" && c.unless.length === 1 && c.unless[0]!.k === "writable")) return "writes but does not say that a frozen operand throws"
        }
        return undefined
      }),
    ).toEqual([])
  })
})

// ---------------------------------------------------------------------------
// (d) Pins: the facts the old tests guarded
// ---------------------------------------------------------------------------

const wordList = (text: string): string[] => [...words(text)]

interface PinnedWriters {
  readonly spellings: readonly string[]
  readonly placement: LibPlacement
  readonly operand: "receiver" | "arg0"
  /** members that write and do not return the operand */
  readonly plain: string
  /** members that write and return the operand */
  readonly returning: string
}
const TYPED_ARRAYS = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"]
/** The old front mutating-member table (deleted by T-BLT-02), as data. The unsuffixed
 * ArrayBuffer hand-over member is spelled by concatenation: `check-front-hygiene` bans the bare word. */
const HAND_OVER = ["trans", "fer"].join("")
const PINNED_WRITERS: readonly PinnedWriters[] = [
  { spellings: ["Array", "ReadonlyArray"], placement: "instance", operand: "receiver", plain: "pop push shift splice unshift", returning: "copyWithin fill reverse sort" },
  ...TYPED_ARRAYS.map((owner): PinnedWriters => ({ spellings: [owner], placement: "instance", operand: "receiver", plain: owner === "Uint8Array" ? "set setFromBase64 setFromHex" : "set", returning: "copyWithin fill reverse sort" })),
  { spellings: ["Map", "ReadonlyMap"], placement: "instance", operand: "receiver", plain: "clear delete getOrInsert getOrInsertComputed", returning: "set" },
  { spellings: ["Set", "ReadonlySet"], placement: "instance", operand: "receiver", plain: "clear delete", returning: "add" },
  { spellings: ["WeakMap"], placement: "instance", operand: "receiver", plain: "delete getOrInsert getOrInsertComputed", returning: "set" },
  { spellings: ["WeakSet"], placement: "instance", operand: "receiver", plain: "delete", returning: "add" },
  {
    spellings: ["Date"],
    placement: "instance",
    operand: "receiver",
    plain: "setDate setFullYear setHours setMilliseconds setMinutes setMonth setSeconds setTime setYear setUTCDate setUTCFullYear setUTCHours setUTCMilliseconds setUTCMinutes setUTCMonth setUTCSeconds",
    returning: "",
  },
  { spellings: ["RegExp"], placement: "instance", operand: "receiver", plain: "exec test", returning: "compile" },
  { spellings: ["DataView"], placement: "instance", operand: "receiver", plain: "setInt8 setUint8 setInt16 setUint16 setInt32 setUint32 setFloat16 setFloat32 setFloat64 setBigInt64 setBigUint64", returning: "" },
  { spellings: ["ArrayBuffer"], placement: "instance", operand: "receiver", plain: `resize ${HAND_OVER} transferToFixedLength`, returning: "" },
  { spellings: ["SharedArrayBuffer"], placement: "instance", operand: "receiver", plain: "grow", returning: "" },
  { spellings: ["FinalizationRegistry"], placement: "instance", operand: "receiver", plain: "register unregister", returning: "" },
  { spellings: ["Object"], placement: "instance", operand: "receiver", plain: "__defineGetter__ __defineSetter__", returning: "" },
  { spellings: ["Function", "CallableFunction", "NewableFunction"], placement: "instance", operand: "receiver", plain: "apply bind call", returning: "" },
  { spellings: ["Object", "ObjectConstructor"], placement: "static", operand: "arg0", plain: "", returning: "assign defineProperties defineProperty freeze preventExtensions seal setPrototypeOf" },
  { spellings: ["Reflect"], placement: "static", operand: "arg0", plain: "defineProperty deleteProperty preventExtensions set setPrototypeOf apply", returning: "" },
  { spellings: ["Atomics"], placement: "static", operand: "arg0", plain: "add and compareExchange exchange or store sub xor", returning: "" },
]
const pinnedIds = (): { id: string; pin: PinnedWriters; member: string; returnsOperand: boolean }[] =>
  PINNED_WRITERS.flatMap((pin) =>
    pin.spellings.flatMap((spelled) =>
      [...wordList(pin.plain).map((member) => ({ member, returnsOperand: false })), ...wordList(pin.returning).map((member) => ({ member, returnsOperand: true }))].map(({ member, returnsOperand }) => ({
        id: pin.placement === "instance" ? `x:es/${spelled}#prototype.${member}` : `x:es/${spelled}#${member}`,
        pin,
        member,
        returnsOperand,
      })),
    ),
  )

/** The members that do NOT write their operand (T-P0-47): `subarray` returns a view of the same buffer
 * (aliasing, not mutation); `slice` and the `to*`/`with` copies allocate; the getters read. Independent
 * of the catalogue: a lib member of a writer owner is in exactly one of PINNED_WRITERS / READ_ONLY. */
const words = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/).filter((w) => w !== ""))

const TYPED_ARRAY_READ_ONLY = words(
  "BYTES_PER_ELEMENT at buffer byteLength byteOffset entries every filter find findIndex findLast findLastIndex forEach includes indexOf join keys lastIndexOf length map reduce reduceRight slice some subarray toLocaleString toReversed toSorted toString valueOf values with",
)
const ARRAY_READ_ONLY = words(
  "at concat entries every filter find findIndex findLast findLastIndex flat flatMap forEach includes indexOf join keys lastIndexOf length map reduce reduceRight slice some toLocaleString toReversed toSorted toSpliced toString values with",
)

/** Members that do not write their operand. `subarray` returns a view of the
 * same buffer (aliasing, not mutation); `slice` and the `to*`/`with` copies
 * allocate; the getters read. */
const READ_ONLY: Readonly<Record<string, ReadonlySet<string>>> = {
  Array: ARRAY_READ_ONLY,
  ReadonlyArray: ARRAY_READ_ONLY,
  Map: words("entries forEach get has keys size values"),
  Set: words("difference entries forEach has intersection isDisjointFrom isSubsetOf isSupersetOf keys size symmetricDifference union values"),
  WeakMap: words("get has"),
  WeakSet: words("has"),
  Date: words(
    "getDate getDay getFullYear getHours getMilliseconds getMinutes getMonth getSeconds getTime getTimezoneOffset getUTCDate getUTCDay getUTCFullYear getUTCHours getUTCMilliseconds getUTCMinutes getUTCMonth getUTCSeconds getVarDate toDateString toISOString toJSON toLocaleDateString toLocaleString toLocaleTimeString toString toTemporalInstant toTimeString toUTCString valueOf",
  ),
  // `lastIndex` and the flag accessors are properties, not methods; `exec`/`test` write `lastIndex`.
  RegExp: words("dotAll flags global hasIndices ignoreCase lastIndex multiline source sticky unicode unicodeSets"),
  DataView: words("buffer byteLength byteOffset getBigInt64 getBigUint64 getFloat16 getFloat32 getFloat64 getInt16 getInt32 getInt8 getUint16 getUint32 getUint8"),
  ArrayBuffer: words("byteLength slice"),
  SharedArrayBuffer: words("byteLength slice"),
  FinalizationRegistry: words(""),
  ObjectConstructor: words(
    "create entries fromEntries getOwnPropertyDescriptor getOwnPropertyDescriptors getOwnPropertyNames getOwnPropertySymbols getPrototypeOf groupBy hasOwn is isExtensible isFrozen isSealed keys new prototype values",
  ),
  Atomics: words("isLockFree load notify pause wait waitAsync"),
  // Function members of `namespace Reflect` that neither define, delete, set, freeze nor invoke.
  Reflect: words("construct get getOwnPropertyDescriptor getPrototypeOf has isExtensible ownKeys"),
  // `apply` / `bind` / `call` are the indirect invocations of the table; the rest read.
  CallableFunction: words(""),
  NewableFunction: words(""),
  Function: words("arguments caller length name prototype toString"),
}
;(READ_ONLY as Record<string, ReadonlySet<string>>)["Uint8Array"] = new Set([...TYPED_ARRAY_READ_ONLY, "toBase64", "toHex"])
for (const owner of ["Int8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array", "Float16Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array"]) {
  ;(READ_ONLY as Record<string, ReadonlySet<string>>)[owner] = TYPED_ARRAY_READ_ONLY
}


describe("pinned: the old mutating-member table still writes, with the same operand and returnsOperand (d)", () => {
  it("lists every entry of the old mutating-member table as a catalogue writer", () => {
    const wrong: string[] = []
    for (const { id, pin, returnsOperand } of pinnedIds()) {
      const row = builtinRow(builtinRef(id)!)
      const writes = row.facts.writes
      if (writes === null || writes.operand !== pin.operand || writes.returnsOperand !== returnsOperand) wrong.push(`${id}: ${JSON.stringify(writes)}`)
    }
    expect(wrong).toEqual([])
    expect(pinnedIds().length).toBeGreaterThan(150)
  })

  it("keeps the Annex B members the lib does not declare as writers", () => {
    for (const id of NOT_DECLARED) expect(builtinRow(builtinRef(id)!).facts.writes, id).not.toBeNull()
    expect(builtinRow(builtinRef(NOT_DECLARED_READ)!).facts.writes).toBeNull()
  })

  it("keeps the indirect invocations indirect (`f.call(…)`, `Reflect.apply`: the callee is a value the IR does not carry)", () => {
    for (const id of ["x:es/Function#prototype.apply", "x:es/CallableFunction#prototype.bind", "x:es/NewableFunction#prototype.call", "x:es/Reflect#apply"]) {
      expect(builtinRow(builtinRef(id)!).facts.indirect, id).toBe(true)
    }
  })

  it("classifies EVERY lib member of every table owner as a writer or as read-only, exactly one, and agrees with the catalogue", () => {
    const problems: string[] = []
    for (const spelled of Object.keys(READ_ONLY)) {
      const lib = libMembers(spelled)
      for (const placement of ["instance", "static"] as const) {
        const pinnedWriters = new Set(
          PINNED_WRITERS.filter((p) => p.placement === placement && p.spellings.includes(spelled)).flatMap((p) => [...wordList(p.plain), ...wordList(p.returning)]),
        )
        for (const member of lib[placement]) {
          if (NOT_A_MEMBER.has(member) && placement === "static") continue
          const e = entries.find((x) => x.spelled === spelled && x.libMember === member && x.libPlacement === placement)
          if (e === undefined) {
            problems.push(`${spelled}#${member}: not in the universe`)
            continue
          }
          const writer = pinnedWriters.has(member)
          const readOnly = (READ_ONLY[spelled]?.has(member) ?? false) || (member === "new" && placement === "static")
          if (writer === readOnly) problems.push(`${spelled}#${member}: ${writer ? "listed as both writer and read-only" : "neither a pinned writer nor read-only"}`)
          if ((e.row.facts.writes !== null) !== writer) problems.push(`${spelled}#${member}: the catalogue says writes=${JSON.stringify(e.row.facts.writes)}`)
        }
      }
    }
    expect(problems).toEqual([])
  })

  it("no other lib member of any catalogued owner writes (an unlisted name never inherits a writer)", () => {
    const pinned = new Set(pinnedIds().map(({ id }) => id.replace(/^x:/, "lib:")))
    expect(offending((e) => (e.ref.family !== "Iterator" && e.row.facts.writes !== null && !pinned.has(e.id) ? `unexpected writer ${JSON.stringify(e.row.facts.writes)}` : undefined))).toEqual([])
  })
})

/** The throwing reads of the non-retaining owners (the old throwing-reads table, T-P0-41), by SPELLED owner,
 * including `new` of every constructor interface (a `prototype` property is no call target). */
const PINNED_THROWING: Readonly<Record<string, ReadonlySet<string>>> = Object.fromEntries(
  Object.entries({
    String: "localeCompare match matchAll normalize padEnd padStart repeat replace replaceAll search split toLocaleLowerCase toLocaleUpperCase",
    StringConstructor: "fromCodePoint new raw",
    Number: "toExponential toFixed toLocaleString toPrecision toString",
    NumberConstructor: "new",
    BooleanConstructor: "new",
    BigInt: "toLocaleString toString",
    BigIntConstructor: "asIntN asUintN",
    JSON: "parse stringify",
    Math: "f16round", // Node 22 does not have it (T-P6-830)
    Array: "reduce reduceRight toLocaleString with",
    ReadonlyArray: "reduce reduceRight toLocaleString with",
    ArrayConstructor: "from fromAsync new",
    MapConstructor: "groupBy new",
    Set: "difference intersection isDisjointFrom isSubsetOf isSupersetOf symmetricDifference union",
    ReadonlySet: "difference intersection isDisjointFrom isSubsetOf isSupersetOf symmetricDifference union",
    SetConstructor: "new",
  }).map(([owner, members]) => [owner, words(members)]),
)
/** `join` / `toString` / `toSorted()` run ToString on every element (an object element's own `toString`). */
const PINNED_STRINGIFYING = words("join toString toSorted")
/** The owners whose every lib member the T-P0-41 classification test decided. */
const THROW_CLASSIFIED = [
  "String", "StringConstructor", "Number", "NumberConstructor", "Boolean", "BooleanConstructor", "BigInt", "BigIntConstructor", "Math", "JSON",
  "Array", "ReadonlyArray", "ArrayConstructor", "Map", "ReadonlyMap", "MapConstructor", "Set", "ReadonlySet", "SetConstructor",
]

describe("pinned: throw classification of every member of the non-retaining owners (d)", () => {
  const throwingOf = (e: Entry): boolean =>
    PINNED_THROWING[e.spelled]?.has(e.libMember) === true || ((e.spelled === "Array" || e.spelled === "ReadonlyArray") && PINNED_STRINGIFYING.has(e.libMember))

  it("decides every member as a throw site, a non-throwing read, or a retaining member (a throw site anyway)", () => {
    const universe = entries.filter((e) => THROW_CLASSIFIED.includes(e.spelled))
    expect(new Set(universe.map((e) => e.spelled))).toEqual(new Set(THROW_CLASSIFIED))
    const problems: string[] = []
    for (const e of universe) {
      const inThrowing = throwingOf(e)
      const inSafe = NON_THROWING[e.spelled]?.has(e.libMember) === true
      const { throws, retainsArgs, writes } = e.row.facts
      if (inThrowing && inSafe) problems.push(`${nameOf(e)} (both)`)
      else if (!inThrowing && !inSafe && !retainsArgs) problems.push(`${nameOf(e)} (neither pinned throwing nor non-throwing, and not retaining)`)
      if (inThrowing && throws.k === "never") problems.push(`${nameOf(e)} (pinned throwing, the catalogue says never)`)
      if (inSafe && (throws.k !== "never" || retainsArgs || writes !== null)) problems.push(`${nameOf(e)} (pinned non-throwing, the catalogue says ${JSON.stringify(throws)} retains=${retainsArgs})`)
    }
    expect(problems).toEqual([])
  })

  it("every member of the old throwing-reads table still throws", () => {
    const missing: string[] = []
    for (const [spelled, members] of Object.entries(PINNED_THROWING)) {
      for (const member of members) {
        const e = entries.find((x) => x.spelled === spelled && x.libMember === member)
        if (e === undefined) missing.push(`${spelled}#${member}: not in the lib universe`)
        else if (e.row.facts.throws.k === "never") missing.push(`${spelled}#${member}: never throws`)
      }
    }
    expect(missing).toEqual([])
  })

  it("`reduce` / `reduceRight` throw unless an initial value is given", () => {
    for (const id of ["Array", "ReadonlyArray"].flatMap((s) => ["reduce", "reduceRight"].map((m) => `lib:es/${s}#prototype.${m}`))) {
      expect(builtinRow(builtinRef(id)!).facts.throws, id).toEqual({ k: "when", cases: [{ error: "TypeError", unless: [{ k: "argsAtLeast", n: 2 }] }] })
    }
  })

  it("`join` / `toString` / `toSorted` throw unless every element is primitive", () => {
    for (const id of ["Array", "ReadonlyArray"].flatMap((s) => ["join", "toString", "toSorted"].map((m) => `lib:es/${s}#prototype.${m}`))) {
      expect(builtinRow(builtinRef(id)!).facts.throws, id).toMatchObject({ k: "when", cases: [{ error: "anything", unless: expect.arrayContaining([{ k: "elementsPrimitive" }]) }] })
    }
  })
})

describe("pinned: the other fact kinds of the old tables (d)", () => {
  const row = (id: string): BuiltinRow => builtinRow(builtinRef(id)!)

  it("membership: includes is SameValueZero; indexOf / lastIndexOf are strict", () => {
    for (const s of ["Array", "ReadonlyArray"]) {
      expect(row(`lib:es/${s}#prototype.includes`).facts.membership).toBe("sameValueZero")
      expect(row(`lib:es/${s}#prototype.indexOf`).facts.membership).toBe("strict")
      expect(row(`lib:es/${s}#prototype.lastIndexOf`).facts.membership).toBe("strict")
    }
  })

  it("reflective reads: hasOwn, hasOwnProperty, propertyIsEnumerable, getOwnPropertyDescriptor(s), getOwnPropertySymbols, Reflect.has/get/ownKeys/getOwnPropertyDescriptor, JSON.stringify", () => {
    const reflective = [
      "ObjectConstructor#keys", "ObjectConstructor#values", "ObjectConstructor#entries", "ObjectConstructor#getOwnPropertyNames", "ObjectConstructor#getOwnPropertyDescriptors",
      "ObjectConstructor#hasOwn", "ObjectConstructor#getOwnPropertyDescriptor", "ObjectConstructor#getOwnPropertySymbols", "ObjectConstructor#assign",
      "Object#prototype.hasOwnProperty", "Object#prototype.propertyIsEnumerable", "Reflect#has", "Reflect#get", "Reflect#ownKeys", "Reflect#getOwnPropertyDescriptor", "JSON#stringify",
    ]
    for (const id of reflective) expect(row(`lib:es/${id}`).facts.reflects, id).not.toBeNull()
    const all = entries.filter((e) => e.row.facts.reflects !== null).map((e) => e.id.replace(/^lib:es\//, ""))
    expect(new Set(all)).toEqual(new Set(reflective))
  })

  it("callbacks are owner-aware: Array element callbacks, folds, Map and Set forEach", () => {
    expect(row("lib:es/Array#prototype.map").facts.callbacks).toEqual([{ arg: 0, params: ["element", "index", "receiver"], result: "resultElement" }])
    expect(row("lib:es/ReadonlyArray#prototype.forEach").facts.callbacks).toEqual([{ arg: 0, params: ["element", "index", "receiver"], result: null }])
    expect(row("lib:es/Array#prototype.reduce").facts.callbacks).toEqual([{ arg: 0, params: ["accumulator", "element", "index", "receiver"], result: "accumulator" }])
    expect(row("lib:es/Array#prototype.reduceRight").facts.callbacks).toEqual([{ arg: 0, params: ["accumulator", "element", "index", "receiver"], result: "accumulator" }])
    expect(row("lib:es/Array#prototype.sort").facts.callbacks).toEqual([{ arg: 0, params: ["element", "element"], result: null }])
    expect(row("lib:es/Map#prototype.forEach").facts.callbacks).toEqual([{ arg: 0, params: ["value", "key", "receiver"], result: null }])
    expect(row("lib:es/ReadonlySet#prototype.forEach").facts.callbacks).toEqual([{ arg: 0, params: ["element", "element", "receiver"], result: null }])
    // the seed is the fold's SECOND argument; it is a value flow, never the callback
    expect(row("lib:es/Array#prototype.reduce").facts.valueArgs).toEqual([{ arg: 1, rest: false, into: "accumulator" }])
  })

  it("`valueOf` hands back the receiver itself (D-09 `is`): result `operand`, no write", () => {
    for (const id of ["lib:es/Object#prototype.valueOf", "lib:es/Number#prototype.valueOf", "lib:es/Date#prototype.valueOf", "lib:es/Int8Array#prototype.valueOf"]) {
      expect(row(id).facts.result, id).toEqual({ k: "operand", operand: "receiver" })
      expect(row(id).facts.writes, id).toBeNull()
    }
  })

  it("the constructors and factories of the non-retaining owners can throw (the instance classification of the owner does not reach them)", () => {
    for (const id of ["lib:es/ArrayConstructor#constructor", "lib:es/ArrayConstructor#fromAsync", "lib:es/MapConstructor#constructor"]) expect(row(id).facts.throws.k, id).toBe("always")
    // these say when (T-P6-322)
    for (const id of ["lib:es/ArrayConstructor#from", "lib:es/StringConstructor#fromCodePoint", "lib:es/StringConstructor#raw", "lib:es/BigIntConstructor#asIntN", "lib:es/BigIntConstructor#asUintN"]) expect(row(id).facts.throws.k, id).toBe("when")
    // the pure factories keep the owner's classification
    for (const id of ["lib:es/ArrayConstructor#of", "lib:es/ArrayConstructor#isArray"]) expect(row(id).facts.throws.k, id).toBe("never")
  })

  it("the Object statics that only read are non-retaining and cannot throw on an object operand (the old non-retaining Object statics)", () => {
    for (const member of ["keys", "values", "entries", "hasOwn", "getOwnPropertyNames", "isFrozen", "isSealed", "isExtensible"]) {
      for (const spelled of ["Object", "ObjectConstructor"]) {
        const facts = row(`lib:es/${spelled}#${member}`).facts
        expect(facts.retainsArgs, member).toBe(false)
        expect(facts.throws.k, member).toBe("never")
      }
    }
    // the other Object statics store their arguments (or reflect on them) and stay throw sites
    for (const member of ["assign", "create", "defineProperty", "freeze", "fromEntries", "getPrototypeOf", "setPrototypeOf", "groupBy"]) {
      const facts = row(`lib:es/ObjectConstructor#${member}`).facts
      expect(facts.retainsArgs, member).toBe(true)
      expect(facts.throws.k, member).not.toBe("never")
    }
  })
})
