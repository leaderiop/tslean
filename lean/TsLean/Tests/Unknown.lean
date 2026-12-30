import TsLean.Value

/-!
`TsLean.Unknown` (T-P0-45): the inspections of a value typed `unknown`, each `#guard` on the answer Node gives for the
JavaScript value the term encodes (recorded from `node -e`, Node 22; the DRT test
`packages/drt/test/unknown-carrier.test.ts` checks the same predicates against Node on generated values).
-/

namespace TsLean.Tests.Unknown

open TsLean

/-- The string `s`, for short guards. -/
private def s (text : String) : JsString := JsString.ofString text

/-- `{ "0": 3, "10": 1, a: 2 }`: Node lists integer keys first, ascending, then the others in insertion order. -/
private def record : Unknown := .obj [(s "0", .num (.int 3)), (s "10", .num (.int 1)), (s "a", .num (.int 2))]

-- typeof null === "object", typeof [] === "object", typeof (() => 1) === "function", typeof Symbol() === "symbol",
-- typeof 1n === "bigint", typeof new Date(0) === "object", typeof undefined === "undefined"
#guard Unknown.typeOf .null == s "object"
#guard Unknown.typeOf (.arr []) == s "object"
#guard Unknown.typeOf (.other .function) == s "function"
#guard Unknown.typeOf (.other .symbol) == s "symbol"
#guard Unknown.typeOf (.other .bigint) == s "bigint"
#guard Unknown.typeOf (.other .object) == s "object"
#guard Unknown.typeOf .undef == s "undefined"
-- Array.isArray([]) === true, Array.isArray({}) === false, Array.isArray(new Date(0)) === false
#guard Unknown.isArray (.arr [])
#guard !Unknown.isArray (.obj [])
#guard !Unknown.isArray (.other .object)
-- null === null, undefined === undefined, null !== undefined
#guard Unknown.isNull .null && !Unknown.isNull .undef && Unknown.isUndef .undef && !Unknown.isUndef .null
-- Object.keys({ 10: 1, a: 2, 0: 3 }) is ["0", "10", "a"]; Object.keys([7, 8]) is ["0", "1"]
#guard (Unknown.keys (ε := Unit) record).run = some (.ok [s "0", s "10", s "a"])
#guard (Unknown.keys (ε := Unit) (.arr [.num (.int 7), .num (.int 8)])).run = some (.ok [s "0", s "1"])
-- Object.hasOwn({ a: 1 }, "toString") === false; Object.hasOwn([1], "length") === true
#guard (Unknown.hasOwn (ε := Unit) (.obj [(s "a", .num (.int 1))]) (s "toString")).run = some (.ok false)
#guard (Unknown.hasOwn (ε := Unit) (.arr [.num (.int 1)]) (s "length")).run = some (.ok true)
-- "toString" in {} === true, "__proto__" in {} === true, "zz" in { a: 1 } === false
#guard Unknown.hasProperty (.obj []) (s "toString") == some true
#guard Unknown.hasProperty (.obj []) (s "__proto__") == some true
#guard Unknown.hasProperty (.obj [(s "a", .num (.int 1))]) (s "zz") == some false
-- [NaN].includes(NaN) === true, [0].includes(-0) === true, ["1"].includes(1) === false
#guard (Unknown.includes (ε := Unit) [.num .nan] (.num .nan)).run = some (.ok true)
#guard (Unknown.includes (ε := Unit) [.num (.int 0)] (.num (.int 0))).run = some (.ok true)
#guard (Unknown.includes (ε := Unit) [.str (s "1")] (.num (.int 1))).run = some (.ok false)
-- [{}].includes({}) is false in Node (two objects); the carrier has no identity: a model failure, never `true`
#guard (Unknown.includes (ε := Unit) [.obj []] (.obj [])).run = some (.error (.model .unsupported))
-- two `Date`s (or functions, symbols, bigints) of one tag: Node answers by identity, which the carrier does not have
#guard Unknown.sameValueZero (.other .object) (.other .object) == none
#guard (Unknown.includes (ε := Unit) [.other .function] (.other .function)).run = some (.error (.model .unsupported))
#guard Unknown.sameValueZero (.other .object) (.other .bigint) == some false
-- [0.5].includes(0.25) === false and [0.5].includes(0.5) === true in Node,
-- SameValueZero of two fractions is not decided by the model and `includes` fails the model, never `true` for 0.25
#guard Unknown.sameValueZero (.num (.frac .oneHalf)) (.num (.frac .oneHalf)) == none
#guard (Unknown.includes (ε := Unit) [.num (.frac .oneHalf)] (.num (.frac .oneHalf))).run = some (.error (.model .unsupported))
-- an integer never equals a fraction: [0.5].includes(1) === false, [1].includes(0.5) === false
#guard Unknown.sameValueZero (.num (.int 1)) (.num (.frac .oneHalf)) == some false
#guard (Unknown.includes (ε := Unit) [.num (.frac .oneHalf)] (.num (.int 1))).run = some (.ok false)
#guard (Unknown.includes (ε := Unit) [.num (.int 1)] (.num (.frac .oneHalf))).run = some (.ok false)
-- the narrowed reads: `v === null` / `v === undefined` hold exactly when their extractor succeeds
#guard Unknown.asNull .null == some () && Unknown.asNull .undef == none && Unknown.asNull (.obj []) == none
#guard Unknown.asUndef .undef == some () && Unknown.asUndef .null == none && Unknown.asUndef (.bool false) == none
-- ...but a decided match settles it: [{}, 1].includes(1) === true
#guard (Unknown.includes (ε := Unit) [.obj [], .num (.int 1)] (.num (.int 1))).run = some (.ok true)
-- ({ a: 1 })["toString"] is Object.prototype.toString: not an own key, a model failure (never `undefined`)
#guard (match (Unknown.getProp (ε := Unit) (.obj [(s "a", .num (.int 1))]) (s "toString")).run with
  | some (.error (.model .unsupported)) => true
  | _ => false)

end TsLean.Tests.Unknown
