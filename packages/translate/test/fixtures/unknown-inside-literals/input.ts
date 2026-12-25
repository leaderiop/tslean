// T-P6-204: an `unknown` value read after a nil test, a `typeof` or a type predicate, at an `unknown` place inside a literal, a conditional
// or a function. Each constant calls one of the functions; the test compares Node's value of it with the emitted Lean.

interface Box { readonly v: unknown }
type Shape = { readonly k: "a"; readonly v: unknown } | { readonly k: "b"; readonly n: number }
function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : Array.isArray(v) ? "list" : typeof v }
function box(b: { readonly v: unknown }): string { return show(b.v) }
function named(b: Box): string { return show(b.v) }
function pair(p: readonly [unknown, unknown]): string { return `${show(p[0])},${show(p[1])}` }
function outer(o: { readonly a: { readonly v: unknown }; readonly n: number }): string { return show(o.a.v) }
function mixed(p: readonly [string, { readonly v: unknown }]): string { return p[0] + show(p[1].v) }
function optional(o: { readonly v: unknown } | undefined): string { return o === undefined ? "none" : show(o.v) }
function shape(s: Shape): string { return s.k === "a" ? show(s.v) : "b" }
function made(f: () => { readonly v: unknown }): string { return show(f().v) }
function run(f: () => unknown): string { return show(f()) }
function isKey(v: unknown): v is string | number { return typeof v === "string" || typeof v === "number" }
function isList(v: unknown): v is unknown[] { return Array.isArray(v) }
function isA(v: unknown): v is "a" { return typeof v === "string" }
function isNumbers(v: unknown): v is number[] { return Array.isArray(v) }
function isMap(v: unknown): v is Map<string, unknown> { return Array.isArray(v) }
function isCounts(v: unknown): v is Record<string, number> { return Array.isArray(v) }
function isRecord(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v) }

// An element of `unknown[]`.
function elementBox(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? box({ v: xs[0] }) : "nil" }
export const ELEMENT_BOX_STR = elementBox(["a", "a"])
export const ELEMENT_BOX_NUM = elementBox([1, 1])
export const ELEMENT_BOX_BOOL = elementBox([true, true])
export const ELEMENT_BOX_NUL = elementBox([null, null])
export const ELEMENT_BOX_UND = elementBox([undefined, undefined])
export const ELEMENT_BOX_LIST = elementBox([["b"], ["b"]])
function elementNamed(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? named({ v: (xs[0]) }) : "nil" }
export const ELEMENT_NAMED_STR = elementNamed(["a", "a"])
export const ELEMENT_NAMED_NUM = elementNamed([1, 1])
export const ELEMENT_NAMED_BOOL = elementNamed([true, true])
export const ELEMENT_NAMED_NUL = elementNamed([null, null])
export const ELEMENT_NAMED_UND = elementNamed([undefined, undefined])
export const ELEMENT_NAMED_LIST = elementNamed([["b"], ["b"]])
function elementPair(xs: unknown[], y: unknown): string { return xs[0] !== null && xs[0] !== undefined ? pair([xs[0], y]) : "nil" }
export const ELEMENT_PAIR_STR = elementPair(["a", "a"], 1)
export const ELEMENT_PAIR_NUM = elementPair([1, 1], 1)
export const ELEMENT_PAIR_BOOL = elementPair([true, true], 1)
export const ELEMENT_PAIR_NUL = elementPair([null, null], 1)
export const ELEMENT_PAIR_UND = elementPair([undefined, undefined], 1)
export const ELEMENT_PAIR_LIST = elementPair([["b"], ["b"]], 1)
function elementSecond(xs: unknown[], y: unknown): string { return xs[0] !== null && xs[0] !== undefined ? pair([y, xs[0]]) : "nil" }
export const ELEMENT_SECOND_STR = elementSecond(["a", "a"], null)
export const ELEMENT_SECOND_NUM = elementSecond([1, 1], null)
export const ELEMENT_SECOND_BOOL = elementSecond([true, true], null)
export const ELEMENT_SECOND_NUL = elementSecond([null, null], null)
export const ELEMENT_SECOND_UND = elementSecond([undefined, undefined], null)
export const ELEMENT_SECOND_LIST = elementSecond([["b"], ["b"]], null)
function elementArm(xs: unknown[], b: boolean): string { return xs[0] !== null && xs[0] !== undefined ? show(b ? xs[0] : "z") : "nil" }
export const ELEMENT_ARM_STR = elementArm(["a", "a"], true)
export const ELEMENT_ARM_NUM = elementArm([1, 1], true)
export const ELEMENT_ARM_BOOL = elementArm([true, true], true)
export const ELEMENT_ARM_NUL = elementArm([null, null], true)
export const ELEMENT_ARM_UND = elementArm([undefined, undefined], true)
export const ELEMENT_ARM_LIST = elementArm([["b"], ["b"]], true)
export const ELEMENT_ARM_STR_ELSE = elementArm(["a", "a"], false)
function elementNested(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? outer({ a: { v: xs[0] }, n: 1 }) : "nil" }
export const ELEMENT_NESTED_STR = elementNested(["a", "a"])
export const ELEMENT_NESTED_NUM = elementNested([1, 1])
export const ELEMENT_NESTED_BOOL = elementNested([true, true])
export const ELEMENT_NESTED_NUL = elementNested([null, null])
export const ELEMENT_NESTED_UND = elementNested([undefined, undefined])
export const ELEMENT_NESTED_LIST = elementNested([["b"], ["b"]])
function elementMixed(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? mixed(["k", { v: xs[0] }]) : "nil" }
export const ELEMENT_MIXED_STR = elementMixed(["a", "a"])
export const ELEMENT_MIXED_NUM = elementMixed([1, 1])
export const ELEMENT_MIXED_BOOL = elementMixed([true, true])
export const ELEMENT_MIXED_NUL = elementMixed([null, null])
export const ELEMENT_MIXED_UND = elementMixed([undefined, undefined])
export const ELEMENT_MIXED_LIST = elementMixed([["b"], ["b"]])
function elementArmInside(xs: unknown[], b: boolean): string { return xs[0] !== null && xs[0] !== undefined ? box({ v: b ? xs[0] : 1 }) : "nil" }
export const ELEMENT_ARM_INSIDE_STR = elementArmInside(["a", "a"], true)
export const ELEMENT_ARM_INSIDE_NUM = elementArmInside([1, 1], true)
export const ELEMENT_ARM_INSIDE_BOOL = elementArmInside([true, true], true)
export const ELEMENT_ARM_INSIDE_NUL = elementArmInside([null, null], true)
export const ELEMENT_ARM_INSIDE_UND = elementArmInside([undefined, undefined], true)
export const ELEMENT_ARM_INSIDE_LIST = elementArmInside([["b"], ["b"]], true)
export const ELEMENT_ARM_INSIDE_STR_ELSE = elementArmInside(["a", "a"], false)
function elementLiteralArm(xs: unknown[], b: boolean): string { return xs[0] !== null && xs[0] !== undefined ? optional(b ? { v: xs[0] } : undefined) : "nil" }
export const ELEMENT_LITERAL_ARM_STR = elementLiteralArm(["a", "a"], true)
export const ELEMENT_LITERAL_ARM_NUM = elementLiteralArm([1, 1], true)
export const ELEMENT_LITERAL_ARM_BOOL = elementLiteralArm([true, true], true)
export const ELEMENT_LITERAL_ARM_NUL = elementLiteralArm([null, null], true)
export const ELEMENT_LITERAL_ARM_UND = elementLiteralArm([undefined, undefined], true)
export const ELEMENT_LITERAL_ARM_LIST = elementLiteralArm([["b"], ["b"]], true)
export const ELEMENT_LITERAL_ARM_STR_ELSE = elementLiteralArm(["a", "a"], false)
function elementShape(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? shape({ k: "a", v: xs[0] }) : "nil" }
export const ELEMENT_SHAPE_STR = elementShape(["a", "a"])
export const ELEMENT_SHAPE_NUM = elementShape([1, 1])
export const ELEMENT_SHAPE_BOOL = elementShape([true, true])
export const ELEMENT_SHAPE_NUL = elementShape([null, null])
export const ELEMENT_SHAPE_UND = elementShape([undefined, undefined])
export const ELEMENT_SHAPE_LIST = elementShape([["b"], ["b"]])
function elementMade(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? made(() => ({ v: xs[0] })) : "nil" }
export const ELEMENT_MADE_STR = elementMade(["a", "a"])
export const ELEMENT_MADE_NUM = elementMade([1, 1])
export const ELEMENT_MADE_BOOL = elementMade([true, true])
export const ELEMENT_MADE_NUL = elementMade([null, null])
export const ELEMENT_MADE_UND = elementMade([undefined, undefined])
export const ELEMENT_MADE_LIST = elementMade([["b"], ["b"]])
function elementRun(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? run(() => xs[0]) : "nil" }
export const ELEMENT_RUN_STR = elementRun(["a", "a"])
export const ELEMENT_RUN_NUM = elementRun([1, 1])
export const ELEMENT_RUN_BOOL = elementRun([true, true])
export const ELEMENT_RUN_NUL = elementRun([null, null])
export const ELEMENT_RUN_UND = elementRun([undefined, undefined])
export const ELEMENT_RUN_LIST = elementRun([["b"], ["b"]])
function elementSatisfies(xs: unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? box({ v: xs[0] } satisfies Box) : "nil" }
export const ELEMENT_SATISFIES_STR = elementSatisfies(["a", "a"])
export const ELEMENT_SATISFIES_NUM = elementSatisfies([1, 1])
export const ELEMENT_SATISFIES_BOOL = elementSatisfies([true, true])
export const ELEMENT_SATISFIES_NUL = elementSatisfies([null, null])
export const ELEMENT_SATISFIES_UND = elementSatisfies([undefined, undefined])
export const ELEMENT_SATISFIES_LIST = elementSatisfies([["b"], ["b"]])
function elementOver(xs: unknown[], o: Box): string { return xs[0] !== null && xs[0] !== undefined ? box({ ...o, v: xs[0] }) : "nil" }
export const ELEMENT_OVER_STR = elementOver(["a", "a"], { v: 1 })
export const ELEMENT_OVER_NUM = elementOver([1, 1], { v: 1 })
export const ELEMENT_OVER_BOOL = elementOver([true, true], { v: 1 })
export const ELEMENT_OVER_NUL = elementOver([null, null], { v: 1 })
export const ELEMENT_OVER_UND = elementOver([undefined, undefined], { v: 1 })
export const ELEMENT_OVER_LIST = elementOver([["b"], ["b"]], { v: 1 })

// A name bound to one.
function nameBox(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return box({ v: x }) }
export const NAME_BOX_STR = nameBox(["a", "a"])
export const NAME_BOX_NUM = nameBox([1, 1])
export const NAME_BOX_BOOL = nameBox([true, true])
export const NAME_BOX_NUL = nameBox([null, null])
export const NAME_BOX_UND = nameBox([undefined, undefined])
export const NAME_BOX_LIST = nameBox([["b"], ["b"]])
function nameNamed(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return named({ v: (x) }) }
export const NAME_NAMED_STR = nameNamed(["a", "a"])
export const NAME_NAMED_NUM = nameNamed([1, 1])
export const NAME_NAMED_BOOL = nameNamed([true, true])
export const NAME_NAMED_NUL = nameNamed([null, null])
export const NAME_NAMED_UND = nameNamed([undefined, undefined])
export const NAME_NAMED_LIST = nameNamed([["b"], ["b"]])
function namePair(xs: unknown[], y: unknown): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return pair([x, y]) }
export const NAME_PAIR_STR = namePair(["a", "a"], 1)
export const NAME_PAIR_NUM = namePair([1, 1], 1)
export const NAME_PAIR_BOOL = namePair([true, true], 1)
export const NAME_PAIR_NUL = namePair([null, null], 1)
export const NAME_PAIR_UND = namePair([undefined, undefined], 1)
export const NAME_PAIR_LIST = namePair([["b"], ["b"]], 1)
function nameSecond(xs: unknown[], y: unknown): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return pair([y, x]) }
export const NAME_SECOND_STR = nameSecond(["a", "a"], null)
export const NAME_SECOND_NUM = nameSecond([1, 1], null)
export const NAME_SECOND_BOOL = nameSecond([true, true], null)
export const NAME_SECOND_NUL = nameSecond([null, null], null)
export const NAME_SECOND_UND = nameSecond([undefined, undefined], null)
export const NAME_SECOND_LIST = nameSecond([["b"], ["b"]], null)
function nameArm(xs: unknown[], b: boolean): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return show(b ? x : "z") }
export const NAME_ARM_STR = nameArm(["a", "a"], true)
export const NAME_ARM_NUM = nameArm([1, 1], true)
export const NAME_ARM_BOOL = nameArm([true, true], true)
export const NAME_ARM_NUL = nameArm([null, null], true)
export const NAME_ARM_UND = nameArm([undefined, undefined], true)
export const NAME_ARM_LIST = nameArm([["b"], ["b"]], true)
export const NAME_ARM_STR_ELSE = nameArm(["a", "a"], false)
function nameNested(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return outer({ a: { v: x }, n: 1 }) }
export const NAME_NESTED_STR = nameNested(["a", "a"])
export const NAME_NESTED_NUM = nameNested([1, 1])
export const NAME_NESTED_BOOL = nameNested([true, true])
export const NAME_NESTED_NUL = nameNested([null, null])
export const NAME_NESTED_UND = nameNested([undefined, undefined])
export const NAME_NESTED_LIST = nameNested([["b"], ["b"]])
function nameMixed(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return mixed(["k", { v: x }]) }
export const NAME_MIXED_STR = nameMixed(["a", "a"])
export const NAME_MIXED_NUM = nameMixed([1, 1])
export const NAME_MIXED_BOOL = nameMixed([true, true])
export const NAME_MIXED_NUL = nameMixed([null, null])
export const NAME_MIXED_UND = nameMixed([undefined, undefined])
export const NAME_MIXED_LIST = nameMixed([["b"], ["b"]])
function nameArmInside(xs: unknown[], b: boolean): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return box({ v: b ? x : 1 }) }
export const NAME_ARM_INSIDE_STR = nameArmInside(["a", "a"], true)
export const NAME_ARM_INSIDE_NUM = nameArmInside([1, 1], true)
export const NAME_ARM_INSIDE_BOOL = nameArmInside([true, true], true)
export const NAME_ARM_INSIDE_NUL = nameArmInside([null, null], true)
export const NAME_ARM_INSIDE_UND = nameArmInside([undefined, undefined], true)
export const NAME_ARM_INSIDE_LIST = nameArmInside([["b"], ["b"]], true)
export const NAME_ARM_INSIDE_STR_ELSE = nameArmInside(["a", "a"], false)
function nameLiteralArm(xs: unknown[], b: boolean): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return optional(b ? { v: x } : undefined) }
export const NAME_LITERAL_ARM_STR = nameLiteralArm(["a", "a"], true)
export const NAME_LITERAL_ARM_NUM = nameLiteralArm([1, 1], true)
export const NAME_LITERAL_ARM_BOOL = nameLiteralArm([true, true], true)
export const NAME_LITERAL_ARM_NUL = nameLiteralArm([null, null], true)
export const NAME_LITERAL_ARM_UND = nameLiteralArm([undefined, undefined], true)
export const NAME_LITERAL_ARM_LIST = nameLiteralArm([["b"], ["b"]], true)
export const NAME_LITERAL_ARM_STR_ELSE = nameLiteralArm(["a", "a"], false)
function nameShape(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return shape({ k: "a", v: x }) }
export const NAME_SHAPE_STR = nameShape(["a", "a"])
export const NAME_SHAPE_NUM = nameShape([1, 1])
export const NAME_SHAPE_BOOL = nameShape([true, true])
export const NAME_SHAPE_NUL = nameShape([null, null])
export const NAME_SHAPE_UND = nameShape([undefined, undefined])
export const NAME_SHAPE_LIST = nameShape([["b"], ["b"]])
function nameMade(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return made(() => ({ v: x })) }
export const NAME_MADE_STR = nameMade(["a", "a"])
export const NAME_MADE_NUM = nameMade([1, 1])
export const NAME_MADE_BOOL = nameMade([true, true])
export const NAME_MADE_NUL = nameMade([null, null])
export const NAME_MADE_UND = nameMade([undefined, undefined])
export const NAME_MADE_LIST = nameMade([["b"], ["b"]])
function nameRun(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return run(() => x) }
export const NAME_RUN_STR = nameRun(["a", "a"])
export const NAME_RUN_NUM = nameRun([1, 1])
export const NAME_RUN_BOOL = nameRun([true, true])
export const NAME_RUN_NUL = nameRun([null, null])
export const NAME_RUN_UND = nameRun([undefined, undefined])
export const NAME_RUN_LIST = nameRun([["b"], ["b"]])
function nameSatisfies(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return box({ v: x } satisfies Box) }
export const NAME_SATISFIES_STR = nameSatisfies(["a", "a"])
export const NAME_SATISFIES_NUM = nameSatisfies([1, 1])
export const NAME_SATISFIES_BOOL = nameSatisfies([true, true])
export const NAME_SATISFIES_NUL = nameSatisfies([null, null])
export const NAME_SATISFIES_UND = nameSatisfies([undefined, undefined])
export const NAME_SATISFIES_LIST = nameSatisfies([["b"], ["b"]])
function nameOver(xs: unknown[], o: Box): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; return box({ ...o, v: x }) }
export const NAME_OVER_STR = nameOver(["a", "a"], { v: 1 })
export const NAME_OVER_NUM = nameOver([1, 1], { v: 1 })
export const NAME_OVER_BOOL = nameOver([true, true], { v: 1 })
export const NAME_OVER_NUL = nameOver([null, null], { v: 1 })
export const NAME_OVER_UND = nameOver([undefined, undefined], { v: 1 })
export const NAME_OVER_LIST = nameOver([["b"], ["b"]], { v: 1 })

// A parameter.
function paramBox(x: unknown): string { return x !== null && x !== undefined ? box({ v: x }) : "nil" }
export const PARAM_BOX_STR = paramBox("a")
export const PARAM_BOX_NUM = paramBox(1)
export const PARAM_BOX_BOOL = paramBox(true)
export const PARAM_BOX_NUL = paramBox(null)
export const PARAM_BOX_UND = paramBox(undefined)
export const PARAM_BOX_LIST = paramBox(["b"])
function paramNamed(x: unknown): string { return x !== null && x !== undefined ? named({ v: (x) }) : "nil" }
export const PARAM_NAMED_STR = paramNamed("a")
export const PARAM_NAMED_NUM = paramNamed(1)
export const PARAM_NAMED_BOOL = paramNamed(true)
export const PARAM_NAMED_NUL = paramNamed(null)
export const PARAM_NAMED_UND = paramNamed(undefined)
export const PARAM_NAMED_LIST = paramNamed(["b"])
function paramPair(x: unknown, y: unknown): string { return x !== null && x !== undefined ? pair([x, y]) : "nil" }
export const PARAM_PAIR_STR = paramPair("a", 1)
export const PARAM_PAIR_NUM = paramPair(1, 1)
export const PARAM_PAIR_BOOL = paramPair(true, 1)
export const PARAM_PAIR_NUL = paramPair(null, 1)
export const PARAM_PAIR_UND = paramPair(undefined, 1)
export const PARAM_PAIR_LIST = paramPair(["b"], 1)
function paramSecond(x: unknown, y: unknown): string { return x !== null && x !== undefined ? pair([y, x]) : "nil" }
export const PARAM_SECOND_STR = paramSecond("a", null)
export const PARAM_SECOND_NUM = paramSecond(1, null)
export const PARAM_SECOND_BOOL = paramSecond(true, null)
export const PARAM_SECOND_NUL = paramSecond(null, null)
export const PARAM_SECOND_UND = paramSecond(undefined, null)
export const PARAM_SECOND_LIST = paramSecond(["b"], null)
function paramArm(x: unknown, b: boolean): string { return x !== null && x !== undefined ? show(b ? x : "z") : "nil" }
export const PARAM_ARM_STR = paramArm("a", true)
export const PARAM_ARM_NUM = paramArm(1, true)
export const PARAM_ARM_BOOL = paramArm(true, true)
export const PARAM_ARM_NUL = paramArm(null, true)
export const PARAM_ARM_UND = paramArm(undefined, true)
export const PARAM_ARM_LIST = paramArm(["b"], true)
export const PARAM_ARM_STR_ELSE = paramArm("a", false)
function paramNested(x: unknown): string { return x !== null && x !== undefined ? outer({ a: { v: x }, n: 1 }) : "nil" }
export const PARAM_NESTED_STR = paramNested("a")
export const PARAM_NESTED_NUM = paramNested(1)
export const PARAM_NESTED_BOOL = paramNested(true)
export const PARAM_NESTED_NUL = paramNested(null)
export const PARAM_NESTED_UND = paramNested(undefined)
export const PARAM_NESTED_LIST = paramNested(["b"])
function paramMixed(x: unknown): string { return x !== null && x !== undefined ? mixed(["k", { v: x }]) : "nil" }
export const PARAM_MIXED_STR = paramMixed("a")
export const PARAM_MIXED_NUM = paramMixed(1)
export const PARAM_MIXED_BOOL = paramMixed(true)
export const PARAM_MIXED_NUL = paramMixed(null)
export const PARAM_MIXED_UND = paramMixed(undefined)
export const PARAM_MIXED_LIST = paramMixed(["b"])
function paramArmInside(x: unknown, b: boolean): string { return x !== null && x !== undefined ? box({ v: b ? x : 1 }) : "nil" }
export const PARAM_ARM_INSIDE_STR = paramArmInside("a", true)
export const PARAM_ARM_INSIDE_NUM = paramArmInside(1, true)
export const PARAM_ARM_INSIDE_BOOL = paramArmInside(true, true)
export const PARAM_ARM_INSIDE_NUL = paramArmInside(null, true)
export const PARAM_ARM_INSIDE_UND = paramArmInside(undefined, true)
export const PARAM_ARM_INSIDE_LIST = paramArmInside(["b"], true)
export const PARAM_ARM_INSIDE_STR_ELSE = paramArmInside("a", false)
function paramLiteralArm(x: unknown, b: boolean): string { return x !== null && x !== undefined ? optional(b ? { v: x } : undefined) : "nil" }
export const PARAM_LITERAL_ARM_STR = paramLiteralArm("a", true)
export const PARAM_LITERAL_ARM_NUM = paramLiteralArm(1, true)
export const PARAM_LITERAL_ARM_BOOL = paramLiteralArm(true, true)
export const PARAM_LITERAL_ARM_NUL = paramLiteralArm(null, true)
export const PARAM_LITERAL_ARM_UND = paramLiteralArm(undefined, true)
export const PARAM_LITERAL_ARM_LIST = paramLiteralArm(["b"], true)
export const PARAM_LITERAL_ARM_STR_ELSE = paramLiteralArm("a", false)
function paramShape(x: unknown): string { return x !== null && x !== undefined ? shape({ k: "a", v: x }) : "nil" }
export const PARAM_SHAPE_STR = paramShape("a")
export const PARAM_SHAPE_NUM = paramShape(1)
export const PARAM_SHAPE_BOOL = paramShape(true)
export const PARAM_SHAPE_NUL = paramShape(null)
export const PARAM_SHAPE_UND = paramShape(undefined)
export const PARAM_SHAPE_LIST = paramShape(["b"])
function paramMade(x: unknown): string { return x !== null && x !== undefined ? made(() => ({ v: x })) : "nil" }
export const PARAM_MADE_STR = paramMade("a")
export const PARAM_MADE_NUM = paramMade(1)
export const PARAM_MADE_BOOL = paramMade(true)
export const PARAM_MADE_NUL = paramMade(null)
export const PARAM_MADE_UND = paramMade(undefined)
export const PARAM_MADE_LIST = paramMade(["b"])
function paramRun(x: unknown): string { return x !== null && x !== undefined ? run(() => x) : "nil" }
export const PARAM_RUN_STR = paramRun("a")
export const PARAM_RUN_NUM = paramRun(1)
export const PARAM_RUN_BOOL = paramRun(true)
export const PARAM_RUN_NUL = paramRun(null)
export const PARAM_RUN_UND = paramRun(undefined)
export const PARAM_RUN_LIST = paramRun(["b"])
function paramSatisfies(x: unknown): string { return x !== null && x !== undefined ? box({ v: x } satisfies Box) : "nil" }
export const PARAM_SATISFIES_STR = paramSatisfies("a")
export const PARAM_SATISFIES_NUM = paramSatisfies(1)
export const PARAM_SATISFIES_BOOL = paramSatisfies(true)
export const PARAM_SATISFIES_NUL = paramSatisfies(null)
export const PARAM_SATISFIES_UND = paramSatisfies(undefined)
export const PARAM_SATISFIES_LIST = paramSatisfies(["b"])
function paramOver(x: unknown, o: Box): string { return x !== null && x !== undefined ? box({ ...o, v: x }) : "nil" }
export const PARAM_OVER_STR = paramOver("a", { v: 1 })
export const PARAM_OVER_NUM = paramOver(1, { v: 1 })
export const PARAM_OVER_BOOL = paramOver(true, { v: 1 })
export const PARAM_OVER_NUL = paramOver(null, { v: 1 })
export const PARAM_OVER_UND = paramOver(undefined, { v: 1 })
export const PARAM_OVER_LIST = paramOver(["b"], { v: 1 })

// A member of a tuple, and a field.
function memberBox(t: readonly [unknown, string]): string { return t[0] !== null && t[0] !== undefined ? box({ v: t[0] }) : "nil" }
export const MEMBER_BOX_STR = memberBox(["a", "s"])
export const MEMBER_BOX_NUM = memberBox([1, "s"])
export const MEMBER_BOX_BOOL = memberBox([true, "s"])
export const MEMBER_BOX_NUL = memberBox([null, "s"])
export const MEMBER_BOX_UND = memberBox([undefined, "s"])
export const MEMBER_BOX_LIST = memberBox([["b"], "s"])
function memberPair(t: readonly [unknown, string], y: unknown): string { return t[0] !== null && t[0] !== undefined ? pair([t[0], y]) : "nil" }
export const MEMBER_PAIR_STR = memberPair(["a", "s"], 1)
export const MEMBER_PAIR_NUM = memberPair([1, "s"], 1)
export const MEMBER_PAIR_BOOL = memberPair([true, "s"], 1)
export const MEMBER_PAIR_NUL = memberPair([null, "s"], 1)
export const MEMBER_PAIR_UND = memberPair([undefined, "s"], 1)
export const MEMBER_PAIR_LIST = memberPair([["b"], "s"], 1)
function memberArm(t: readonly [unknown, string], b: boolean): string { return t[0] !== null && t[0] !== undefined ? show(b ? t[0] : "z") : "nil" }
export const MEMBER_ARM_STR = memberArm(["a", "s"], true)
export const MEMBER_ARM_NUM = memberArm([1, "s"], true)
export const MEMBER_ARM_BOOL = memberArm([true, "s"], true)
export const MEMBER_ARM_NUL = memberArm([null, "s"], true)
export const MEMBER_ARM_UND = memberArm([undefined, "s"], true)
export const MEMBER_ARM_LIST = memberArm([["b"], "s"], true)
export const MEMBER_ARM_STR_ELSE = memberArm(["a", "s"], false)
function memberNested(t: readonly [unknown, string]): string { return t[0] !== null && t[0] !== undefined ? outer({ a: { v: t[0] }, n: 1 }) : "nil" }
export const MEMBER_NESTED_STR = memberNested(["a", "s"])
export const MEMBER_NESTED_NUM = memberNested([1, "s"])
export const MEMBER_NESTED_BOOL = memberNested([true, "s"])
export const MEMBER_NESTED_NUL = memberNested([null, "s"])
export const MEMBER_NESTED_UND = memberNested([undefined, "s"])
export const MEMBER_NESTED_LIST = memberNested([["b"], "s"])
function memberArmInside(t: readonly [unknown, string], b: boolean): string { return t[0] !== null && t[0] !== undefined ? box({ v: b ? t[0] : 1 }) : "nil" }
export const MEMBER_ARM_INSIDE_STR = memberArmInside(["a", "s"], true)
export const MEMBER_ARM_INSIDE_NUM = memberArmInside([1, "s"], true)
export const MEMBER_ARM_INSIDE_BOOL = memberArmInside([true, "s"], true)
export const MEMBER_ARM_INSIDE_NUL = memberArmInside([null, "s"], true)
export const MEMBER_ARM_INSIDE_UND = memberArmInside([undefined, "s"], true)
export const MEMBER_ARM_INSIDE_LIST = memberArmInside([["b"], "s"], true)
export const MEMBER_ARM_INSIDE_STR_ELSE = memberArmInside(["a", "s"], false)
function fieldBox(o: { readonly u: unknown }): string { return o.u !== null && o.u !== undefined ? box({ v: o.u }) : "nil" }
export const FIELD_BOX_STR = fieldBox({ u: "a" })
export const FIELD_BOX_NUM = fieldBox({ u: 1 })
export const FIELD_BOX_BOOL = fieldBox({ u: true })
export const FIELD_BOX_NUL = fieldBox({ u: null })
export const FIELD_BOX_LIST = fieldBox({ u: ["b"] })
function fieldPair(o: { readonly u: unknown }, y: unknown): string { return o.u !== null && o.u !== undefined ? pair([o.u, y]) : "nil" }
export const FIELD_PAIR_STR = fieldPair({ u: "a" }, 1)
export const FIELD_PAIR_NUM = fieldPair({ u: 1 }, 1)
export const FIELD_PAIR_BOOL = fieldPair({ u: true }, 1)
export const FIELD_PAIR_NUL = fieldPair({ u: null }, 1)
export const FIELD_PAIR_LIST = fieldPair({ u: ["b"] }, 1)
function fieldArm(o: { readonly u: unknown }, b: boolean): string { return o.u !== null && o.u !== undefined ? show(b ? o.u : "z") : "nil" }
export const FIELD_ARM_STR = fieldArm({ u: "a" }, true)
export const FIELD_ARM_NUM = fieldArm({ u: 1 }, true)
export const FIELD_ARM_BOOL = fieldArm({ u: true }, true)
export const FIELD_ARM_NUL = fieldArm({ u: null }, true)
export const FIELD_ARM_LIST = fieldArm({ u: ["b"] }, true)
export const FIELD_ARM_STR_ELSE = fieldArm({ u: "a" }, false)
function fieldNested(o: { readonly u: unknown }): string { return o.u !== null && o.u !== undefined ? outer({ a: { v: o.u }, n: 1 }) : "nil" }
export const FIELD_NESTED_STR = fieldNested({ u: "a" })
export const FIELD_NESTED_NUM = fieldNested({ u: 1 })
export const FIELD_NESTED_BOOL = fieldNested({ u: true })
export const FIELD_NESTED_NUL = fieldNested({ u: null })
export const FIELD_NESTED_LIST = fieldNested({ u: ["b"] })
function fieldArmInside(o: { readonly u: unknown }, b: boolean): string { return o.u !== null && o.u !== undefined ? box({ v: b ? o.u : 1 }) : "nil" }
export const FIELD_ARM_INSIDE_STR = fieldArmInside({ u: "a" }, true)
export const FIELD_ARM_INSIDE_NUM = fieldArmInside({ u: 1 }, true)
export const FIELD_ARM_INSIDE_BOOL = fieldArmInside({ u: true }, true)
export const FIELD_ARM_INSIDE_NUL = fieldArmInside({ u: null }, true)
export const FIELD_ARM_INSIDE_LIST = fieldArmInside({ u: ["b"] }, true)
export const FIELD_ARM_INSIDE_STR_ELSE = fieldArmInside({ u: "a" }, false)

// One nil left by the test, `typeof`, no test at all, and a value the test proved to be of one kind.
export function notNullBox(xs: unknown[]): string { return xs[0] !== null ? box({ v: xs[0] }) : "null!" }
export const NOT_NULL_BOX_STR = notNullBox(["a", "a"])
export const NOT_NULL_BOX_NUM = notNullBox([1, 1])
export const NOT_NULL_BOX_BOOL = notNullBox([true, true])
export const NOT_NULL_BOX_NUL = notNullBox([null, null])
export const NOT_NULL_BOX_LIST = notNullBox([["b"], ["b"]])
function notNullPair(xs: unknown[], y: unknown): string { return xs[0] !== null ? pair([xs[0], y]) : "null!" }
export const NOT_NULL_PAIR_STR = notNullPair(["a", "a"], 1)
export const NOT_NULL_PAIR_NUM = notNullPair([1, 1], 1)
export const NOT_NULL_PAIR_BOOL = notNullPair([true, true], 1)
export const NOT_NULL_PAIR_NUL = notNullPair([null, null], 1)
export const NOT_NULL_PAIR_UND = notNullPair([undefined, undefined], 1)
export const NOT_NULL_PAIR_LIST = notNullPair([["b"], ["b"]], 1)
function notNullArm(xs: unknown[], b: boolean): string { return xs[0] !== null ? show(b ? xs[0] : "z") : "null!" }
export const NOT_NULL_ARM_STR = notNullArm(["a", "a"], true)
export const NOT_NULL_ARM_NUM = notNullArm([1, 1], true)
export const NOT_NULL_ARM_BOOL = notNullArm([true, true], true)
export const NOT_NULL_ARM_NUL = notNullArm([null, null], true)
export const NOT_NULL_ARM_UND = notNullArm([undefined, undefined], true)
export const NOT_NULL_ARM_LIST = notNullArm([["b"], ["b"]], true)
export const NOT_NULL_ARM_STR_ELSE = notNullArm(["a", "a"], false)
function notUndefinedBox(x: unknown): string { return x !== undefined ? box({ v: x }) : "undefined!" }
export const NOT_UNDEFINED_BOX_STR = notUndefinedBox("a")
export const NOT_UNDEFINED_BOX_NUM = notUndefinedBox(1)
export const NOT_UNDEFINED_BOX_BOOL = notUndefinedBox(true)
export const NOT_UNDEFINED_BOX_NUL = notUndefinedBox(null)
export const NOT_UNDEFINED_BOX_UND = notUndefinedBox(undefined)
export const NOT_UNDEFINED_BOX_LIST = notUndefinedBox(["b"])
function notUndefinedPair(x: unknown, y: unknown): string { return x !== undefined ? pair([x, y]) : "undefined!" }
export const NOT_UNDEFINED_PAIR_STR = notUndefinedPair("a", 1)
export const NOT_UNDEFINED_PAIR_NUM = notUndefinedPair(1, 1)
export const NOT_UNDEFINED_PAIR_BOOL = notUndefinedPair(true, 1)
export const NOT_UNDEFINED_PAIR_NUL = notUndefinedPair(null, 1)
export const NOT_UNDEFINED_PAIR_UND = notUndefinedPair(undefined, 1)
export const NOT_UNDEFINED_PAIR_LIST = notUndefinedPair(["b"], 1)
function notUndefinedArm(x: unknown, b: boolean): string { return x !== undefined ? show(b ? x : "z") : "undefined!" }
export const NOT_UNDEFINED_ARM_STR = notUndefinedArm("a", true)
export const NOT_UNDEFINED_ARM_NUM = notUndefinedArm(1, true)
export const NOT_UNDEFINED_ARM_BOOL = notUndefinedArm(true, true)
export const NOT_UNDEFINED_ARM_NUL = notUndefinedArm(null, true)
export const NOT_UNDEFINED_ARM_UND = notUndefinedArm(undefined, true)
export const NOT_UNDEFINED_ARM_LIST = notUndefinedArm(["b"], true)
export const NOT_UNDEFINED_ARM_STR_ELSE = notUndefinedArm("a", false)
function objectBox(x: unknown): string { return typeof x === "object" ? box({ v: x }) : "no" }
export const OBJECT_BOX_STR = objectBox("a")
export const OBJECT_BOX_NUL = objectBox(null)
export const OBJECT_BOX_LIST = objectBox(["b"])
function objectPair(x: unknown, y: unknown): string { return typeof x === "object" ? pair([x, y]) : "no" }
export const OBJECT_PAIR_STR = objectPair("a", 1)
export const OBJECT_PAIR_NUL = objectPair(null, 1)
export const OBJECT_PAIR_LIST = objectPair(["b"], 1)
function objectArm(x: unknown, b: boolean): string { return typeof x === "object" ? show(b ? x : "z") : "no" }
export const OBJECT_ARM_STR = objectArm("a", true)
export const OBJECT_ARM_NUL = objectArm(null, true)
export const OBJECT_ARM_LIST = objectArm(["b"], true)
export const OBJECT_ARM_STR_ELSE = objectArm("a", false)
export function untestedBox(xs: unknown[]): string { return box({ v: xs[0] }) }
export const UNTESTED_BOX_STR = untestedBox(["a", "a"])
export const UNTESTED_BOX_NUM = untestedBox([1, 1])
export const UNTESTED_BOX_BOOL = untestedBox([true, true])
export const UNTESTED_BOX_NUL = untestedBox([null, null])
export const UNTESTED_BOX_LIST = untestedBox([["b"], ["b"]])
function untestedPair(xs: unknown[], y: unknown): string { return pair([xs[0], y]) }
export const UNTESTED_PAIR_STR = untestedPair(["a", "a"], 1)
export const UNTESTED_PAIR_NUM = untestedPair([1, 1], 1)
export const UNTESTED_PAIR_BOOL = untestedPair([true, true], 1)
export const UNTESTED_PAIR_NUL = untestedPair([null, null], 1)
export const UNTESTED_PAIR_UND = untestedPair([undefined, undefined], 1)
export const UNTESTED_PAIR_LIST = untestedPair([["b"], ["b"]], 1)
function stringBox(xs: unknown[]): string { return typeof xs[0] === "string" ? box({ v: xs[0] }) : "no" }
export const STRING_BOX_STR = stringBox(["a", "a"])
export const STRING_BOX_NUM = stringBox([1, 1])
function stringPair(xs: unknown[], y: unknown): string { return typeof xs[0] === "string" ? pair([xs[0], y]) : "no" }
export const STRING_PAIR_STR = stringPair(["a", "a"], 1)
export const STRING_PAIR_NUM = stringPair([1, 1], 1)
function stringArm(xs: unknown[], b: boolean): string { return typeof xs[0] === "string" ? show(b ? xs[0] : "z") : "no" }
export const STRING_ARM_STR = stringArm(["a", "a"], true)
export const STRING_ARM_NUM = stringArm([1, 1], true)
export const STRING_ARM_STR_ELSE = stringArm(["a", "a"], false)

// A union of kinds and a list of typed elements, which a type predicate claims: no kind of the carrier.
function keyBox(x: unknown): string { return isKey(x) ? box({ v: x }) : "no" }
export const KEY_BOX_STR = keyBox("a")
export const KEY_BOX_NUM = keyBox(1)
export const KEY_BOX_BOOL = keyBox(true)
function keyPair(x: unknown, y: unknown): string { return isKey(x) ? pair([x, y]) : "no" }
export const KEY_PAIR_STR = keyPair("a", 1)
export const KEY_PAIR_NUM = keyPair(1, 1)
export const KEY_PAIR_BOOL = keyPair(true, 1)
function keyArm(x: unknown, b: boolean): string { return isKey(x) ? show(b ? x : "z") : "no" }
export const KEY_ARM_STR = keyArm("a", true)
export const KEY_ARM_NUM = keyArm(1, true)
export const KEY_ARM_BOOL = keyArm(true, true)
export const KEY_ARM_STR_ELSE = keyArm("a", false)
function keyElementBox(xs: unknown[]): string { return isKey(xs[0]) ? box({ v: xs[0] }) : "no" }
export const KEY_ELEMENT_BOX_STR = keyElementBox(["a", "a"])
export const KEY_ELEMENT_BOX_NUM = keyElementBox([1, 1])
export const KEY_ELEMENT_BOX_BOOL = keyElementBox([true, true])
function keyElementPair(xs: unknown[], y: unknown): string { return isKey(xs[0]) ? pair([xs[0], y]) : "no" }
export const KEY_ELEMENT_PAIR_STR = keyElementPair(["a", "a"], 1)
export const KEY_ELEMENT_PAIR_NUM = keyElementPair([1, 1], 1)
export const KEY_ELEMENT_PAIR_BOOL = keyElementPair([true, true], 1)
function keyElementArm(xs: unknown[], b: boolean): string { return isKey(xs[0]) ? show(b ? xs[0] : "z") : "no" }
export const KEY_ELEMENT_ARM_STR = keyElementArm(["a", "a"], true)
export const KEY_ELEMENT_ARM_NUM = keyElementArm([1, 1], true)
export const KEY_ELEMENT_ARM_BOOL = keyElementArm([true, true], true)
export const KEY_ELEMENT_ARM_STR_ELSE = keyElementArm(["a", "a"], false)
function numbersBox(x: unknown): string { return isNumbers(x) ? box({ v: x }) : "no" }
export const NUMBERS_BOX_NUMS = numbersBox([1, 2])
export const NUMBERS_BOX_STR = numbersBox("a")
function numbersPair(x: unknown, y: unknown): string { return isNumbers(x) ? pair([x, y]) : "no" }
export const NUMBERS_PAIR_NUMS = numbersPair([1, 2], 1)
export const NUMBERS_PAIR_STR = numbersPair("a", 1)
function numbersArm(x: unknown, b: boolean): string { return isNumbers(x) ? show(b ? x : "z") : "no" }
export const NUMBERS_ARM_NUMS = numbersArm([1, 2], true)
export const NUMBERS_ARM_STR = numbersArm("a", true)
export const NUMBERS_ARM_STR_ELSE = numbersArm("a", false)
function numbersElementBox(xs: unknown[]): string { return isNumbers(xs[0]) ? box({ v: xs[0] }) : "no" }
export const NUMBERS_ELEMENT_BOX_NUMS = numbersElementBox([[1, 2], [1, 2]])
export const NUMBERS_ELEMENT_BOX_STR = numbersElementBox(["a", "a"])
function numbersElementPair(xs: unknown[], y: unknown): string { return isNumbers(xs[0]) ? pair([xs[0], y]) : "no" }
export const NUMBERS_ELEMENT_PAIR_NUMS = numbersElementPair([[1, 2], [1, 2]], 1)
export const NUMBERS_ELEMENT_PAIR_STR = numbersElementPair(["a", "a"], 1)
function numbersElementArm(xs: unknown[], b: boolean): string { return isNumbers(xs[0]) ? show(b ? xs[0] : "z") : "no" }
export const NUMBERS_ELEMENT_ARM_NUMS = numbersElementArm([[1, 2], [1, 2]], true)
export const NUMBERS_ELEMENT_ARM_STR = numbersElementArm(["a", "a"], true)
export const NUMBERS_ELEMENT_ARM_STR_ELSE = numbersElementArm(["a", "a"], false)

// A name bound where the test already proved a kind holds the value of that kind.
function listName(xs: unknown[]): string { if (!isList(xs[0])) return "no"; const x = xs[0]; return box({ v: x }) }
export const LIST_NAME = listName([["a"], ["b"]])
export const LIST_NAME_STR = listName(["a", "b"])
export function recordName(xs: unknown[]): string { if (!isRecord(xs[0])) return "no"; const x = xs[0]; return box({ v: x }) }
function stringName(xs: unknown[]): string { if (typeof xs[0] !== "string") return "no"; const x = xs[0]; return pair([x, 1]) }
export const STRING_NAME = stringName(["a", "b"])
function literalName(xs: unknown[]): string { if (!isA(xs[0])) return "no"; const x = xs[0]; return box({ v: x }) }
export const LITERAL_NAME = literalName(["a", "b"])
export const LITERAL_NAME_OTHER = literalName([1, 2])
function nullName(xs: unknown[]): string { if (xs[0] !== null) return "no"; const x = xs[0]; return box({ v: x }) }
export const NULL_NAME = nullName([null, "a"])
function undefinedName(xs: unknown[]): string { if (xs[0] !== undefined) return "no"; const x = xs[0]; return pair([x, 1]) }
export const UNDEFINED_NAME = undefinedName([undefined, undefined])

// Other places.
function armResult(x: unknown): unknown { return isKey(x) ? x : null }
export const ARM_RESULT = show(armResult(2))
export const ARM_RESULT_ELSE = show(armResult(true))
export function shorthand(xs: unknown[]): string { if (xs[0] === null) return "null!"; const v = xs[0]; return box({ v }) }
export const SHORTHAND = shorthand(["a", "b"])
function shorthandParam(v: unknown): string { return v === null ? "null!" : box({ v }) }
export const SHORTHAND_PARAM = shorthandParam(true)
export function declared(x: unknown): string { if (x === null) return "null!"; const o: { readonly v: unknown } = { v: x }; return show(o.v) }
export const DECLARED = declared("a")
function result(x: unknown): { readonly v: unknown } { return x !== null && x !== undefined ? { v: x } : { v: "nil" } }
export const RESULT = show(result(1).v)
export const RESULT_NUL = show(result(null).v)
function tuple(x: unknown): readonly [string, unknown] | undefined { return x !== null ? ["a", x] : undefined }
function second(t: readonly [string, unknown] | undefined): string { return t === undefined ? "none" : t[0] + show(t[1]) }
export const TUPLE = second(tuple(true))
export const TUPLE_NUL = second(tuple(null))
function records(xs: readonly unknown[]): readonly { readonly v: unknown }[] { return xs[0] !== null ? [{ v: xs[0] }, { v: 1 }] : [] }
function head(rs: readonly { readonly v: unknown }[]): string { const r = rs[0]; return r === undefined ? "none" : show(r.v) }
export const RECORDS = head(records(["a", "b"]))
export const RECORDS_NUL = head(records([null, "b"]))
function each(xs: readonly unknown[]): string { let s = ""; for (const x of xs) { if (x !== null && x !== undefined) s += box({ v: x }) } return s }
export const EACH = each(["a", null, "b"])
// The checker narrowed nothing: a literal under `satisfies` keeps its own type, whose second member is a number.
function own(x: unknown): string { const t = [x, 1] satisfies readonly [unknown, unknown]; return `${show(t[0])},${t[1] + 1}` }
export const OWN = own("a")
// A member and an element of another type land as that type.
function nilableMember(t: readonly [string | null, number]): string { return box({ v: t[0] }) }
export const NILABLE_MEMBER = nilableMember(["a", 1])
export const NILABLE_MEMBER_NUL = nilableMember([null, 1])
function nilableElement(xs: readonly (string | undefined)[]): string { return box({ v: xs[0] }) }
export const NILABLE_ELEMENT = nilableElement(["a", undefined])
function kinds(x: unknown): string { switch (typeof x) { case "object": return "o" + box({ v: x }); case "string": return "s" + box({ v: x }); default: return "d" + box({ v: x }) } }
export const KINDS_NUL = kinds(null)
export const KINDS_STR = kinds("a")
export const KINDS_NUM = kinds(1)
function arms(x: unknown, b: boolean, c: boolean): string { return x !== null && x !== undefined ? show(b ? (c ? x : 1) : null) : "nil" }
export const ARMS = arms("a", true, true)
export const ARMS_ONE = arms("a", true, false)
export const ARMS_NUL = arms("a", false, true)

// A property of an object, in place and named: the test calls these with an object.
export function property(v: unknown, k: string): string { return isRecord(v) && v[k] !== null ? box({ v: v[k] }) : "no" }
export function propertyName(v: unknown, k: string): string { if (!isRecord(v) || v[k] === undefined) return "no"; const x = v[k]; return pair([x, k]) }

// A `Map` and an object of numbers, which a type predicate claims: no plain object of `unknown` values, so no kind of the carrier.
function mapElementBox(xs: unknown[]): string { return isMap(xs[0]) ? box({ v: xs[0] }) : "no" }
export const MAP_ELEMENT_BOX_LIST = mapElementBox([["b"], ["b"]])
export const MAP_ELEMENT_BOX_STR = mapElementBox(["a", "a"])
function mapName(xs: unknown[]): string { if (!isMap(xs[0])) return "no"; const x = xs[0]; return box({ v: x }) }
export const MAP_NAME_LIST = mapName([["b"], ["b"]])
export const MAP_NAME_STR = mapName(["a", "a"])
function countsElementBox(xs: unknown[]): string { return isCounts(xs[0]) ? box({ v: xs[0] }) : "no" }
export const COUNTS_ELEMENT_BOX_LIST = countsElementBox([["b"], ["b"]])
export const COUNTS_ELEMENT_BOX_STR = countsElementBox(["a", "a"])
function countsName(xs: unknown[]): string { if (!isCounts(xs[0])) return "no"; const x = xs[0]; return box({ v: x }) }
export const COUNTS_NAME_LIST = countsName([["b"], ["b"]])
export const COUNTS_NAME_STR = countsName(["a", "a"])

// A name bound to an element of another type holds that type, which converts to the carrier.
function numbersName(rs: readonly (readonly number[])[]): string { const r = rs[0]; return r === undefined ? "none" : box({ v: r }) }
export const NUMBERS_NAME_LIST = numbersName([[1, 2]])
export const NUMBERS_NAME_ABSENT = numbersName([])
function nilableName(rs: readonly string[]): string { const r = rs[0]; return box({ v: r }) }
export const NILABLE_NAME_STR = nilableName(["a"])
// A name of the name (T-P6-215).
function reboundBox(xs: unknown[]): string { if (xs[0] === null || xs[0] === undefined) return "nil"; const x = xs[0]; const y = x; return box({ v: y }) }
export const REBOUND_BOX_STR = reboundBox(["a"])
export const REBOUND_BOX_NUL = reboundBox([null])
export const REBOUND_BOX_LIST = reboundBox([["b"]])
