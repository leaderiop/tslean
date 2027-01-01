/**
 * The programs with which `scripts/effect-releases.mjs` compares two releases of `effect`, and what the model says of those that compute (T-P6-806).
 *
 * A release is an object with its modules. Each program is built and run with one release, and gives a text that says what happened.
 */

/** A value as a text: with its `-0`, its holes, its symbols and the order of its keys. */
export function shown(value, depth = 0) {
  if (typeof value === "string") return JSON.stringify(value)
  if (typeof value === "bigint") return `${value}n`
  if (Object.is(value, -0)) return "-0"
  if (typeof value === "function") return "a function"
  if (value === null || typeof value !== "object") return String(value)
  if (depth > 5) return "…"
  if (value["~effect/Schema/Schema"] !== undefined || value.ast !== undefined) return "a schema"
  if (Array.isArray(value)) return `[${Array.from({ length: value.length }, (_, i) => (i in value ? shown(value[i], depth + 1) : "hole")).join(", ")}]`
  return `{${Reflect.ownKeys(value).map((key) => `${String(key)}: ${shown(value[key], depth + 1)}`).join(", ")}}`
}

const said = (error) => `throws ${error?.name}: ${String(error?.message).split("\n")[0]}`
const tried = (run) => {
  try {
    return run()
  } catch (error) {
    return said(error)
  }
}

// --- each function that the rule for schemas lists, with hard arguments -----

const NUMBERS = [0, -0, 1, -1, 1.5, NaN, Infinity, -Infinity, 1e21]
const TEXTS = ["", "a", "ab", "a\u{1f600}", "A\ud801", "_", "__", "a_", "_a", "a__b", "A", "AB", "\u{10428}x", "\u{10400}X", "\ud801", "\udc28a", "\u00df", "\u0130B", "\u01c6", "\u0264b", "\u00a0a\ufeff", "\u180ea", " a\n", "\u2028a", "__proto__"]
const LITERALS = ["a", "", 0, -0, 1.5, NaN, Infinity, 1n, true]
/** Schemas as a part of another, each made anew with the release. */
const PARTS = [
  ({ Schema: S }) => S.String,
  ({ Schema: S }) => S.NumberFromString,
  ({ Schema: S }) => S.optional(S.String),
  ({ Schema: S }) => S.optionalKey(S.String),
  ({ Schema: S }) => S.mutableKey(S.optional(S.String)),
  ({ Schema: S }) => S.UndefinedOr(S.String),
  ({ Schema: S }) => S.OptionFromOptional(S.String),
  ({ Schema: S, Effect }) => S.String.pipe(S.withDecodingDefault(Effect.succeed("a"))),
  ({ Schema: S, Effect }) => S.String.pipe(S.withDecodingDefaultKey(Effect.succeed("a"))),
  ({ Schema: S, Effect }) => S.String.pipe(S.withConstructorDefault(Effect.succeed("a"))),
  ({ Schema: S }) => S.suspend(() => S.String),
  ({ Schema: S }) => S.Struct({}),
  ({ Schema: S }) => S.Tuple([]),
  ({ Schema: S }) => S.Union([]),
  ({ Schema: S }) => S.Date,
]
const PART_NAMES = ["String", "NumberFromString", "optional", "optionalKey", "mutableKey(optional)", "UndefinedOr", "OptionFromOptional", "withDecodingDefault", "withDecodingDefaultKey", "withConstructorDefault", "suspend", "Struct({})", "Tuple([])", "Union([])", "Date"]
const KEYS = {
  String: ({ Schema: S }) => S.String,
  Number: ({ Schema: S }) => S.Number,
  Symbol: ({ Schema: S }) => S.Symbol,
  "Literal(a)": ({ Schema: S }) => S.Literal("a"),
  "Literals(a, b)": ({ Schema: S }) => S.Literals(["a", "b"]),
  "Literals(a, a)": ({ Schema: S }) => S.Literals(["a", "a"]),
  "Literals(1, '1')": ({ Schema: S }) => S.Literals([1, "1"]),
  "Union(a, String)": ({ Schema: S }) => S.Union([S.Literal("a"), S.String]),
  "Union([])": ({ Schema: S }) => S.Union([]),
  Enum: ({ Schema: S }) => S.Enum({ A: "a", B: "b" }),
  TemplateLiteral: ({ Schema: S }) => S.TemplateLiteral(["a", S.Number]),
  "String.check": ({ Schema: S }) => S.String.check(S.isPattern(/^a/)),
  suspend: ({ Schema: S }) => S.suspend(() => S.String),
  NumberFromString: ({ Schema: S }) => S.NumberFromString,
}

const each = (names, argumentLists) => names.flatMap((name) => argumentLists.map((given) => ({ name, text: given.map((each) => shown(each)).join(", "), make: (module) => module[name](...given) })))
const pairs = (values) => values.flatMap((a) => values.map((b) => [a, b]))
/** A call whose arguments are made with the release. `text` names them. */
const built = (name, text, make) => ({ name, text, make: (_, release) => make(release.Schema, release) })
const perPart = (names, make) => names.flatMap((name) => PARTS.map((part, i) => built(name, PART_NAMES[i], (S, release) => make(S, name, part(release), release))))

const single = ["Array", "NonEmptyArray", "UniqueArray", "NullOr", "UndefinedOr", "NullishOr", "optional", "optionalKey", "mutableKey", "toType", "toEncoded", "flip", "fromJsonString", "Option", "Redacted", "Chunk", "HashSet", "ReadonlySet", "OptionFromNullOr", "OptionFromUndefinedOr", "OptionFromNullishOr", "OptionFromOptionalKey", "OptionFromOptional"]
const schemaCalls = () => [
  ...each(["isMinLength", "isMaxLength", "isMinSize", "isMaxSize", "isMinProperties", "isMaxProperties", "isGreaterThan", "isGreaterThanOrEqualTo", "isLessThan", "isLessThanOrEqualTo", "isMultipleOf"], NUMBERS.map((value) => [value])),
  ...each(["isLengthBetween", "isSizeBetween", "isPropertiesLengthBetween", "isBetweenLength", "isBetweenSize", "isBetweenProperties"], pairs(NUMBERS)),
  ...each(["isBetween"], pairs(NUMBERS).map(([minimum, maximum]) => [{ minimum, maximum }])),
  ...each(["isBetweenBigInt"], [[{ minimum: 0n, maximum: 1n }], [{ minimum: 1n, maximum: 0n }]]),
  ...each(["isGreaterThanBigInt", "isGreaterThanOrEqualToBigInt", "isLessThanBigInt", "isLessThanOrEqualToBigInt"], [[0n], [-1n]]),
  ...each(["isStartsWith", "isEndsWith", "isIncludes", "isStartingWith", "isEndingWith", "isIncluding"], TEXTS.map((value) => [value])),
  ...each(["isPattern"], [[/a/], [/a/g], [/a/y], [/(?:)/u]]),
  ...each(["isTrimmed", "isStringFinite", "isStringBigInt", "isStringSymbol", "isUUID", "isGUID", "isULID", "isBase64", "isBase64Url", "isUppercased", "isLowercased", "isCapitalized", "isUncapitalized", "isFinite", "isInt", "isInt32", "isUint32", "isNonEmpty", "isUnique", "isUniqueKey", "Defect", "ErrorInstance"], [[]]),
  ...each(["makeFilter", "declare"], [[() => true]]),
  ...each(["instanceOf"], [[Date]]),
  ...each(["Literal", "tag", "tagDefaultOmit"], LITERALS.map((value) => [value])),
  ...each(["Literals"], [[[]], ...pairs(LITERALS).map((values) => [values])]),
  ...each(["Enum"], [[{}], [{ A: 0, 0: "A" }], [{ A: "a", B: "a" }], [{ A: NaN }], [{ A: Infinity }]]),
  ...each(["TaggedStruct"], LITERALS.map((value) => [value, {}])),
  ...each(["brand"], TEXTS.map((value) => [value])),
  ...perPart(single, (S, name, part) => S[name](part)),
  ...perPart(["Struct"], (S, _, part) => S.Struct({ a: part, ["__proto__"]: part })),
  ...perPart(["Union"], (S, _, part) => S.Union([part, S.String])),
  ...perPart(["TaggedUnion"], (S, _, part) => S.TaggedUnion({ A: { a: part }, B: {} })),
  ...perPart(["suspend"], (S, _, part) => S.suspend(() => part)),
  ...perPart(["TemplateLiteral"], (S, _, part) => S.TemplateLiteral(["a", part])),
  ...perPart(["Result", "HashMap", "ReadonlyMap"], (S, name, part) => S[name](part, S.String)),
  ...perPart(["mutable"], (S, _, part) => S.mutable(S.Array(part))),
  ...perPart(["requiredKey", "required", "readonlyKey"], (S, name, part) => S.Struct({ a: S[name]((name === "readonlyKey" ? S.mutableKey : name === "required" ? S.optional : S.optionalKey)(part)) })),
  ...perPart(["declareConstructor"], (S, _, part) => S.declareConstructor()([part], () => () => undefined)),
  ...perPart(["annotate", "check", "pipe"], (S, name, part) => (name === "annotate" ? part.annotate({ title: "a" }) : name === "check" ? part.check(S.makeFilter(() => true)) : part.pipe(S.brand("a")))),
  ...perPart(["annotateKey"], (S, _, part) => part.pipe(S.annotateKey({ title: "a" }))),
  ...perPart(["refine"], (S, _, part) => part.pipe(S.refine(() => true))),
  ...perPart(["fromBrand"], (S, _, part, { Brand }) => part.pipe(S.fromBrand("a", Brand.nominal()))),
  ...perPart(["makeFilterGroup"], (S, _, part) => part.check(S.makeFilterGroup([S.isMinLength(1), S.isMinLength(2)]))),
  ...perPart(["withConstructorDefault", "withDecodingDefault", "withDecodingDefaultKey", "withDecodingDefaultType", "withDecodingDefaultTypeKey"], (S, name, part, { Effect }) => part.pipe(S[name](Effect.succeed("a")))),
  ...perPart(["decodeTo", "encodeTo"], (S, name, part) => S.String.pipe(S[name](part))),
  ...perPart(["decode", "encode"], (S, name, part, { SchemaGetter: G }) => part.pipe(S[name]({ decode: G.passthrough(), encode: G.passthrough() }))),
  ...perPart(["Tuple"], (S, _, part) => S.Tuple([part, S.String])),
  ...perPart(["TupleWithRest"], (S, _, part) => S.TupleWithRest(S.Tuple([part]), [S.String, S.String])),
  ...perPart(["StructWithRest"], (S, _, part) => S.StructWithRest(S.Struct({ a: part }), [S.Record(S.String, S.Unknown)])),
  ...perPart(["fieldsAssign"], (S, _, part) => S.Struct({ a: S.String }).pipe(S.fieldsAssign({ a: part }))),
  ...perPart(["Class", "Error"], (S, name, part) => S[name]("A")({ a: part })),
  ...perPart(["TaggedClass", "TaggedError"], (S, name, part) => S[name]()("A", { a: part })),
  ...perPart(["Opaque"], (S, _, part) => S.Opaque()(S.Struct({ a: part }))),
  ...perPart(["mapFields"], (S, _, part) => S.Struct({ a: S.String }).mapFields((fields) => ({ ...fields, b: part }))),
  ...perPart(["mapElements"], (S, _, part) => S.Tuple([S.String]).mapElements((elements) => [...elements, part])),
  ...perPart(["mapMembers"], (S, _, part) => S.Union([S.String]).mapMembers((members) => [...members, part])),
  ...Object.entries({ abort: [], and: ["another"], annotate: [{ title: "a" }] }).map(([name, given]) => built(name, "of a check", (S) => S.String.check(S.isMinLength(1)[name](...given.map((each) => (each === "another" ? S.isMinLength(2) : each)))))),
  ...Object.entries({ "to a new name": { a: "c" }, "to a name that is there": { a: "b" }, swapped: { a: "b", b: "a" }, "to nothing": {} }).map(([text, names]) => built("encodeKeys", text, (S) => S.Struct({ a: S.String, b: S.String }).pipe(S.encodeKeys(names)))),
  ...["A", "B"].map((tag) => built("toTaggedUnion", `A and ${tag}`, (S) => S.Union([S.TaggedStruct("A", {}), S.TaggedStruct(tag, {})]).pipe(S.toTaggedUnion("_tag")))),
  ...[["a"], [], ["a", "a"]].map((values) => built("pick", shown(values), (S) => S.Literals(["a", "b"]).pick(values))),
  ...[["c", "d"], ["c", "c"], ["c", NaN]].map((values) => built("transform", shown(values), (S) => S.Literals(["a", "b"]).transform(values))),
  ...Object.entries(KEYS).flatMap(([key, makeKey]) => PARTS.map((part, i) => built("Record", `${key}, ${PART_NAMES[i]}`, (S, release) => S.Record(makeKey(release), part(release))))),
]

const double = (value) => `${value}${value}`
/** What the functions that arrange are given. A number by which a list is long would fill the memory, so `range` gets only what ends. */
const ARRANGING = {
  Array: [
    ...each(["append", "prepend"], [[[], 1], [[1], [2]], [["a"], undefined]]),
    ...each(["appendAll", "prependAll"], [[[], []], [[1], [2, 3]], [["a"], ["a"]]]),
    ...each(["make"], [[1], [undefined, NaN], ["a", "a"]]),
    ...each(["of"], [[1], [undefined]]),
    ...each(["map"], [[[], double], [["a", "b"], double], [["a"], (...given) => given.length]]),
    ...each(["range"], [...pairs([0, -0, 1, -1, 1.5, 5, NaN]), [1, Infinity], [-Infinity, 1], [Infinity, 1], [1, 2 ** 33]]),
    ...each(["reverse"], [[[]], [[1, 2]]]),
  ],
  Function: [
    ...each(["identity"], [[1], [undefined]]),
    { name: "constant", text: "a", make: (module) => module.constant("a")() },
    { name: "flow", text: "double, double", make: (module) => module.flow(double, double)("a") },
    { name: "pipe", text: "a, double, double", make: (module) => module.pipe("a", double, double) },
  ],
  Option: [
    { name: "some", text: "undefined", make: (module) => module.isSome(module.some(undefined)) },
    { name: "none", text: "", make: (module) => module.isNone(module.none()) },
    { name: "isSome", text: "none", make: (module) => module.isSome(module.none()) },
    { name: "isNone", text: "some", make: (module) => module.isNone(module.some(1)) },
    { name: "map", text: "some, double", make: (module) => module.getOrElse(module.map(module.some("a"), double), () => "none") },
  ],
  Record: [...each(["keys", "values"], [[{}], [{ b: 1, a: 2, 1: 3, 0: 4 }], [JSON.parse('{"__proto__": 1}')]]), ...each(["map"], [[{ b: 1, a: 2 }, double], [{}, double], [{ a: 1 }, (_, key) => key]])],
  String: [...each(["camelToSnake", "capitalize", "snakeToCamel", "toLowerCase", "toUpperCase", "trim", "uncapitalize"], TEXTS.map((value) => [value])), ...each(["concat"], pairs(["", "a", "\ud801", "\udc28"]))],
  Struct: [
    ...each(["assign"], [[{ a: 1 }, { a: 2, b: 3 }], [{}, {}], [{ b: 1, a: 1 }, { a: undefined }]]),
    ...each(["keys"], [[{}], [{ b: 1, a: 2, 1: 3 }]]),
    ...each(["pick", "omit"], [[{ a: 1, b: 2 }, ["a"]], [{ a: 1, b: 2 }, []], [{ a: 1, b: 2 }, ["b", "a", "a"]]]),
    ...each(["evolve"], [[{ a: "x", b: 2 }, { a: double }], [{ a: "x" }, {}]]),
    ...each(["evolveKeys"], [[{ a: "x", b: 2 }, { a: double }], [{ a: 1, aa: 2 }, { a: double }]]),
    ...each(["evolveEntries"], [[{ a: "x", b: 2 }, { a: (key, value) => [`${key}1`, value] }]]),
    ...each(["renameKeys"], [[{ a: 1, b: 2 }, { a: "c" }], [{ a: 1, b: 2 }, { a: "b" }]]),
    ...["map", "mapPick", "mapOmit"].map((name) => ({ name, text: "a, double", make: (module) => module[name]({ a: "x", b: "y" }, ...(name === "map" ? [] : [["a"]]), module.lambda(double)) })),
  ],
  Tuple: [
    ...each(["make"], [[], [1, undefined]]),
    ...each(["appendElement"], [[[], 1], [[1], [2]]]),
    ...each(["appendElements"], [[[], []], [[1], [2, 3]]]),
    ...each(["pick", "omit"], [[["a", "b"], [0]], [["a", "b"], []], [["a", "b"], [1, 0]]]),
    ...each(["evolve"], [[["a", "b"], [double]], [["a"], []]]),
    ...each(["renameIndices"], [[["a", "b"], ["1", "0"]]]),
    ...["map", "mapPick", "mapOmit"].map((name) => ({ name, text: "0, double", make: (module, { Struct }) => module[name](["a", "b"], ...(name === "map" ? [] : [[0]]), Struct.lambda(double)) })),
  ],
}

/** What a transformation is made of keeps its arguments, so each is only made. */
const KEEPING = {
  HttpApiSchema: [
    ...[403, 0, -1, NaN, "Forbidden", "none", "__proto__"].map((code) => ({ name: "status", text: shown(code), make: (module, { Schema: S }) => S.String.pipe(module.status(code)) })),
    ...PARTS.map((part, i) => ({ name: "status", text: `403, ${PART_NAMES[i]}`, make: (module, release) => part(release).pipe(module.status(403), module.status(404)) })),
  ],
  SchemaGetter: [
    ...each(["Boolean", "BigInt", "Date", "Number", "String", "capitalize", "camelToSnake", "omit", "passthrough", "passthroughSubtype", "passthroughSupertype", "snakeToCamel", "toLowerCase", "toUpperCase", "trim", "uncapitalize"], [[]]),
    ...each(["checkEffect", "transform", "transformEffect", "transformOptional", "transformOptionalEffect", "forbidden", "fail", "succeed", "withDefault", "required"], [[() => "a"]]),
  ],
  SchemaTransformation: [
    ...each(["capitalize", "passthrough", "passthroughSubtype", "passthroughSupertype", "snakeToCamel", "toLowerCase", "toUpperCase", "trim", "uncapitalize"], [[]]),
    ...each(["transform", "transformEffect", "transformOptional"], [[{ decode: () => "a", encode: () => "a" }]]),
  ],
}

/** Every call with hard arguments: `Schema.isMaxLength(Infinity)`. */
export function hardCalls() {
  const calls = [...schemaCalls().map((call) => ["Schema", call]), ...[ARRANGING, KEEPING].flatMap((modules) => Object.entries(modules).flatMap(([module, list]) => list.map((call) => [module, call])))]
  return calls.map(([module, { name, text, make }]) => ({
    name: `${module}.${name}`,
    text: `${module}.${name}(${text})`,
    /** A function of one release only is no difference of what it does. A method stands on the schema and not in the module. */
    isIn: (release) => METHODS.has(name) || typeof release[module][name] === "function",
    run: (release) => tried(() => {
      const value = make(release[module], release)
      return module in ARRANGING ? shown(value) : "made"
    }),
  }))
}
const METHODS = new Set(["abort", "and", "annotate", "check", "pipe", "mapFields", "mapElements", "mapMembers", "pick", "transform"])

// --- effects ----------------------------------------------------------------

const TAGS = ["A", "B", "C"]

/** A random program out of the rows of EL-COMP-011 §4. `id` names a function of the program, so that the order of the calls can be seen. */
export function effectProgram(below, depth, ids = { next: 0 }) {
  const leaves = [
    () => ({ k: "succeed", value: below(9) }),
    () => ({ k: "fail", tag: TAGS[below(3)], value: below(9) }),
    () => ({ k: "sync", value: below(9), id: ids.next++ }),
    () => ({ k: "port", answer: ["succeed", "fail", "die"][below(3)], value: below(9) }),
    () => ({ k: "throw", value: below(9), id: ids.next++ }),
  ]
  if (depth <= 0) return leaves[below(leaves.length)]()
  const inner = () => effectProgram(below, depth - 1 - below(2), ids)
  const nodes = [
    ...leaves.slice(0, 1),
    () => ({ k: "map", of: inner(), id: ids.next++, throws: below(12) === 0 }),
    () => ({ k: "flatMap", of: inner(), id: ids.next++, then: inner() }),
    () => ({ k: "catchTag", of: inner(), id: ids.next++, tag: TAGS[below(3)], then: inner() }),
    () => ({ k: "catch", of: inner(), id: ids.next++, then: inner() }),
    () => ({ k: "result", of: inner() }),
    () => ({ k: "option", of: inner() }),
    () => ({ k: "all", each: Array.from({ length: below(4) }, inner) }),
    () => ({ k: "gen", each: Array.from({ length: below(4) }, inner), id: ids.next++ }),
  ]
  return nodes[below(nodes.length)]()
}

/** What the rows say of a program: how it ends, and in `log` what runs, in order. */
export function effectModel(program, log) {
  const run = (inner) => effectModel(inner, log)
  const ok = (value) => ({ end: "ok", value })
  const call = (...given) => log.push(shown(given))
  const all = (programs, onValue) => {
    const values = []
    for (const inner of programs) {
      const ended = run(inner)
      if (ended.end !== "ok") return ended
      onValue?.(ended.value)
      values.push(ended.value)
    }
    return ok(values)
  }
  switch (program.k) {
    case "succeed":
      return ok(program.value)
    case "fail":
      return { end: "fail", value: { _tag: program.tag, value: program.value } }
    case "sync":
      call(program.id)
      return ok(program.value)
    case "throw":
      call(program.id)
      return { end: "die", value: program.value }
    case "port":
      call("port", program.answer, program.value)
      return program.answer === "succeed" ? ok(program.value) : program.answer === "fail" ? { end: "fail", value: { _tag: "A", value: program.value } } : { end: "die", value: program.value }
    case "map":
    case "flatMap": {
      const ended = run(program.of)
      if (ended.end !== "ok") return ended
      call(program.id, ended.value)
      return program.k === "flatMap" ? run(program.then) : program.throws ? { end: "die", value: program.id } : ok([ended.value])
    }
    case "catchTag":
    case "catch": {
      const ended = run(program.of)
      if (ended.end !== "fail" || (program.k === "catchTag" && ended.value._tag !== program.tag)) return ended
      call(program.id, ended.value)
      return run(program.then)
    }
    case "result":
    case "option": {
      const ended = run(program.of)
      if (ended.end === "die") return ended
      const isOk = ended.end === "ok"
      return ok(program.k === "result" ? [isOk ? "Success" : "Failure", ended.value] : isOk ? ["Some", ended.value] : ["None"])
    }
    case "all":
      return all(program.each)
    case "gen":
      call(program.id)
      return all(program.each, (value) => call(program.id, value))
  }
  throw new Error(`no row for ${program.k}`)
}

/** The same program with a release. */
function effectOf(release, program, log, Port) {
  const { Effect, Option, Result } = release
  const build = (inner) => effectOf(release, inner, log, Port)
  const call = (...given) => log.push(shown(given))
  switch (program.k) {
    case "succeed":
      return Effect.succeed(program.value)
    case "fail":
      return Effect.fail({ _tag: program.tag, value: program.value })
    case "sync":
      return Effect.sync((...given) => (call(program.id, ...given), program.value))
    case "throw":
      return Effect.sync(() => {
        call(program.id)
        throw program.value
      })
    case "port":
      return Effect.gen(function* () {
        const port = yield* Port
        return yield* port.answer(program.answer, program.value)
      })
    case "map":
      return Effect.map(build(program.of), (...given) => {
        call(program.id, ...given)
        if (program.throws) throw program.id
        return given
      })
    case "flatMap":
    case "catch": {
      const then = build(program.then)
      return Effect[program.k](build(program.of), (...given) => (call(program.id, ...given), then))
    }
    case "catchTag": {
      const then = build(program.then)
      return Effect.catchTag(build(program.of), program.tag, (...given) => (call(program.id, given[0]), then))
    }
    case "result":
      return Effect.map(Effect.result(build(program.of)), (result) => (Result.isSuccess(result) ? ["Success", result.success] : ["Failure", result.failure]))
    case "option":
      return Effect.map(Effect.option(build(program.of)), (option) => (Option.isSome(option) ? ["Some", option.value] : ["None"]))
    case "all":
      return Effect.all(program.each.map(build))
    case "gen": {
      const each = program.each.map(build)
      return Effect.gen(function* () {
        call(program.id)
        const values = []
        for (const inner of each) {
          const value = yield* inner
          call(program.id, value)
          values.push(value)
        }
        return values
      })
    }
  }
  throw new Error(`no row for ${program.k}`)
}

/** How an effect ends, as `effectModel` says it. A cause with several reasons names each. */
export function endOf(exit) {
  if (exit._tag === "Success") return { end: "ok", value: exit.value }
  const ends = exit.cause.reasons.map((reason) => (reason._tag === "Fail" ? { end: "fail", value: reason.error } : reason._tag === "Die" ? { end: "die", value: reason.defect } : { end: reason._tag }))
  return ends.length === 1 ? ends[0] : { end: "several", value: ends }
}

/** What a release makes of the program: the same text as `shown([effectModel(program, log), log])`. */
export function effectRun(release, program) {
  const { Context, Effect } = release
  const log = []
  const Port = Context.Service("effect-releases/Port")
  const answer = (kind, value) => (log.push(shown(["port", kind, value])), kind === "fail" ? Effect.fail({ _tag: "A", value }) : Effect[kind](value))
  const effect = Effect.provideService(effectOf(release, program, log, Port), Port, { answer })
  if (log.length > 0) return `runs while it is made: ${log.join(" ")}`
  return shown([endOf(Effect.runSyncExit(effect)), log])
}

/** An effect from outside may end with a failure and a defect at once. No effect of the rows does. */
export function causePrograms() {
  const both = ({ Cause, Effect }) => Effect.failCause(Cause.combine(Cause.fail({ _tag: "A" }), Cause.die("closing")))
  const ends = {
    both,
    "a failure, and its finalizer throws": ({ Effect }) => Effect.ensuring(Effect.fail({ _tag: "A" }), Effect.sync(() => {
      throw "closing"
    })),
    "an interrupt": ({ Effect }) => Effect.interrupt,
    "no reason": ({ Cause, Effect }) => Effect.failCause(Cause.empty),
    "two failures": ({ Cause, Effect }) => Effect.failCause(Cause.combine(Cause.fail({ _tag: "A" }), Cause.fail({ _tag: "B" }))),
  }
  const rows = {
    catch: (Effect, effect) => Effect.catch(effect, () => Effect.succeed("handled")),
    catchTag: (Effect, effect) => Effect.catchTag(effect, "A", () => Effect.succeed("handled")),
    result: (Effect, effect) => Effect.map(Effect.result(effect), (result) => result._tag),
    option: (Effect, effect) => Effect.map(Effect.option(effect), (option) => option._tag),
    map: (Effect, effect) => Effect.map(effect, () => "mapped"),
    flatMap: (Effect, effect) => Effect.flatMap(effect, () => Effect.succeed("mapped")),
  }
  return Object.entries(rows).flatMap(([row, apply]) =>
    Object.entries(ends).map(([end, make]) => ({
      name: `Effect.${row} of a cause`,
      text: `Effect.${row} of an effect from outside that ends with ${end}`,
      isIn: () => true,
      run: (release) => tried(() => shown(endOf(release.Effect.runSyncExit(apply(release.Effect, make(release)))))),
    })),
  )
}

/** What a row hands to a function, or keeps as its result, is the object that it was given: a key that no type names is still there, which is
 * what the front end judges at the flow sites of the rows (T-P6-342). `expected` is what each release has to say. */
export function handedPrograms() {
  const expected = "the same object, with what it had"
  const values = {
    "an object with a further key": () => ({ _tag: "A", n: 1, z: 60 }),
    "a frozen object": () => Object.freeze({ _tag: "A", n: 1, z: 60 }),
    "an instance": () => new (class {
      _tag = "A"
      n = 1
      get z() {
        return 60
      }
    })(),
    "an object whose key is hidden": () => Object.defineProperty({ _tag: "A", n: 1 }, "z", { value: 60 }),
    "a list with a further key": () => Object.assign([{ n: 1, z: 60 }], { _tag: "A", z: 60 }),
  }
  const rows = {
    "succeed gives": (Effect, value) => Effect.succeed(value),
    "fail gives": (Effect, value) => Effect.flip(Effect.fail(value)),
    "sync gives": (Effect, value) => Effect.sync(() => value),
    "gen gives": (Effect, value) => Effect.gen(function* () {
      return yield* Effect.succeed(value)
    }),
    "map hands on": (Effect, value, see) => Effect.map(Effect.succeed(value), see),
    "map gives": (Effect, value) => Effect.map(Effect.succeed(1), () => value),
    "map fails with": (Effect, value) => Effect.flip(Effect.map(Effect.fail(value), () => 1)),
    "flatMap hands on": (Effect, value, see) => Effect.flatMap(Effect.succeed(value), (given) => Effect.succeed(see(given))),
    "flatMap gives": (Effect, value) => Effect.flatMap(Effect.succeed(1), () => Effect.succeed(value)),
    "flatMap fails with": (Effect, value) => Effect.flip(Effect.flatMap(Effect.succeed(1), () => Effect.fail(value))),
    "catch hands on": (Effect, value, see) => Effect.catch(Effect.fail(value), (given) => Effect.succeed(see(given))),
    "catch lets through": (Effect, value) => Effect.catch(Effect.succeed(value), () => Effect.succeed(1)),
    "catchTag hands on": (Effect, value, see) => Effect.catchTag(Effect.fail(value), "A", (given) => Effect.succeed(see(given))),
    "catchTag lets through": (Effect, value) => Effect.flip(Effect.catchTag(Effect.fail(value), "B", () => Effect.succeed(1))),
  }
  const kept = (value) => shown([Reflect.ownKeys(value).map((key) => [String(key), value[key]]), value.z])
  return Object.entries(rows).flatMap(([row, apply]) =>
    Object.entries(values).map(([what, make]) => ({
      name: `Effect.${row} what it was given`,
      text: `Effect.${row} ${what}`,
      expected,
      isIn: () => true,
      run: ({ Effect }) =>
        tried(() => {
          const [value, seen] = [make(), []]
          const before = kept(value)
          const end = Effect.runSync(apply(Effect, value, (given) => {
            seen.push(given)
            return given
          }))
          return [end, ...seen].every((each) => each === value) && kept(value) === before ? expected : `another value: ${shown(end)}`
        }),
    })),
  )
}

// --- Match --------------------------------------------------------------------

/** What the arms of `Match` do (EL-COMP-011 §4.1): a program, and what each release has to say; `undefined` where the releases differ. */
const MATCHES = [
  ["two arms fit, the first wins", '"first"', (M) => M.value("a").pipe(M.when(M.string, () => "first"), M.when("a", () => "second"), M.exhaustive)],
  ["type: two arms fit", '"first"', (M) => M.type().pipe(M.when(M.string, () => "first"), M.when("a", () => "second"), M.exhaustive)("a")],
  ["tag with three names", '["A", "B", "C", "else"]', (M) => ["A", "B", "C", "D"].map((_tag) => M.type().pipe(M.tag("A", "B", "C", (x) => x._tag), M.orElse(() => "else"))({ _tag }))],
  ["a tag twice in one tag / in two arms", "[1, 1]", (M) => [M.value({ _tag: "A" }).pipe(M.tag("A", "A", () => 1), M.exhaustive), M.value({ _tag: "A" }).pipe(M.tag("A", () => 1), M.tag("A", () => 2), M.exhaustive)]],
  ["tag and then tags with the same name", "1", (M) => M.value({ _tag: "A" }).pipe(M.tag("A", () => 1), M.tags({ A: () => 2 }), M.orElse(() => 3))],
  ["tag of a value without _tag, null, a text", '["else", "else", "else", "else"]', (M) => [{}, null, "A", undefined].map((v) => M.value(v).pipe(M.tag("A", () => 1), M.orElse(() => "else")))],
  ["tag read through the prototype", "1", (M) => M.value(Object.create({ _tag: "A" })).pipe(M.tag("A", () => 1), M.orElse(() => "else"))],
  ["how often a getter _tag is read: by three arms of tag, and by tagsExhaustive of three", undefined, (M) => { let n = 0; const v = { get _tag() { n++; return "C" } }; M.value(v).pipe(M.tag("A", () => 1), M.tag("B", () => 1), M.tag("C", () => 1), M.exhaustive); const a = n; n = 0; M.value(v).pipe(M.tagsExhaustive({ A: () => 1, B: () => 1, C: () => 1 })); return [a, n] }],
  ["when literal: NaN, 0 and -0, '1' and 1", '["no", "yes", "no", "yes", "yes", "yes"]', (M) => [[NaN, NaN], [0, -0], [1, "1"], [null, null], [undefined, undefined], [1n, 1n]].map(([p, v]) => M.value(v).pipe(M.when(p, () => "yes"), M.orElse(() => "no")))],
  ["when: a predicate that gives 1", '"no"', (M) => M.value(3).pipe(M.when(() => 1, () => "yes"), M.orElse(() => "no"))],
  ["when object: predicate returns 0 / undefined", '["yes", "yes"]', (M) => [M.value({ a: 1 }).pipe(M.when({ a: () => 0 }, () => "yes"), M.orElse(() => "no")), M.value({ a: 1 }).pipe(M.when({ a: () => undefined }, () => "yes"), M.orElse(() => "no"))]],
  ["when object: an absent key against undefined", '"no"', (M) => M.value({}).pipe(M.when({ a: undefined }, () => "yes"), M.orElse(() => "no"))],
  ["when object: nested, two keys", '"yes"', (M) => M.value({ a: { b: 1 }, c: 2 }).pipe(M.when({ a: { b: 1 }, c: M.number }, () => "yes"), M.orElse(() => "no"))],
  ["when {}", '["yes", "yes", "no", "no"]', (M) => [{}, [], "a", null].map((v) => M.value(v).pipe(M.when({}, () => "yes"), M.orElse(() => "no")))],
  ["when array longer than the value, with any", undefined, (M) => M.value([1]).pipe(M.when([1, M.any], () => "yes"), M.orElse(() => "no"))],
  ["when array shorter than the value", '"yes"', (M) => M.value([1, 2]).pipe(M.when([1], () => "yes"), M.orElse(() => "no"))],
  ["when object: a key that is not enumerable", undefined, (M) => M.value({ a: 1 }).pipe(M.when(Object.defineProperty({}, "a", { value: 2 }), () => "yes"), M.orElse(() => "no"))],
  ["orElse gets the value; orElse of a type", "[7, 7]", (M) => [M.value(7).pipe(M.when(1, () => "x"), M.orElse((v) => v)), M.type().pipe(M.when(1, () => "x"), M.orElse((v) => v))(7)]],
  ["orElse is not called when an arm fits", "0", (M) => { let n = 0; M.value(1).pipe(M.when(1, () => "x"), M.orElse(() => n++)); return n }],
  ["exhaustive, value outside", "throws Error: effect/match/Match/exhaustive: absurd", (M) => M.value("z").pipe(M.when("a", () => 1), M.exhaustive)],
  ["exhaustive of a type, value outside", "throws Error: effect/match/Match/exhaustive: absurd", (M) => M.type().pipe(M.when("a", () => 1), M.exhaustive)("z")],
  ["tagsExhaustive, value outside", "throws Error: effect/match/Match/exhaustive: absurd", (M) => M.value({ _tag: "Z" }).pipe(M.tagsExhaustive({ A: () => 1 }))],
  ["valueTags, value outside", "throws Error: effect/match/Match/exhaustive: absurd", (M) => M.valueTags({ _tag: "Z" }, { A: () => 1 })],
  ["orElseAbsurd, value outside", "throws Error: effect/Match/orElseAbsurd: absurd", (M) => M.value("z").pipe(M.when("a", () => 1), M.orElseAbsurd)],
  ["tagsExhaustive: tag toString / __proto__ / constructor outside", '["effect/match/Match/exhaustive: absurd", "effect/match/Match/exhaustive: absurd", "effect/match/Match/exhaustive: absurd"]', (M) => ["toString", "__proto__", "constructor"].map((_tag) => { try { return M.valueTags({ _tag }, { A: () => 1 }) } catch (e) { return e.message } })],
  ["tags written { __proto__: f }", '"else"', (M) => { try { return M.value({ _tag: "__proto__" }).pipe(M.tags({ __proto__: () => 1 }), M.orElse(() => "else")) } catch (e) { return e.message } }],
  ["tags written { ['__proto__']: f }", "1", (M) => M.value({ _tag: "__proto__" }).pipe(M.tags({ ["__proto__"]: () => 1 }), M.orElse(() => "else"))],
  ["tags: an arm that is undefined", undefined, (M) => M.value({ _tag: "A" }).pipe(M.tags({ A: undefined }), M.orElse(() => "else"))],
  ["tags: the number 1 and the tag '1'", '["yes", "yes"]', (M) => [1, "1"].map((_tag) => M.value({ _tag }).pipe(M.tags({ 1: () => "yes" }), M.orElse(() => "no")))],
  ["tag '1' and the number 1", '"no"', (M) => M.value({ _tag: 1 }).pipe(M.tag("1", () => "yes"), M.orElse(() => "no"))],
  ["value: the arm runs where it is reached", '["arm", "built", "end"]', (M) => { const l = []; const m = M.value("a").pipe(M.when("a", () => { l.push("arm"); return 1 })); l.push("built"); m.pipe(M.exhaustive); l.push("end"); return l }],
  ["value: guards after the hit", "[]", (M) => { const l = []; M.value("a").pipe(M.when("a", () => 1), M.when(() => { l.push("guard"); return false }, () => 2), M.exhaustive); return l }],
  ["value: the patterns and handlers are made first, all", '["subject", "make a", "make b", "run b"]', (M) => { const l = []; const h = (n) => (l.push("make " + n), () => { l.push("run " + n); return n }); M.value((l.push("subject"), "b")).pipe(M.when("a", h("a")), M.when("b", h("b")), M.exhaustive); return l }],
  ["an arm that throws", "throws Error: mine", (M) => M.value("a").pipe(M.when("a", () => { throw new Error("mine") }), M.exhaustive)],
  ["an arm throws and exhaustive is never called", "throws Error: mine", (M) => { M.value("a").pipe(M.when("a", () => { throw new Error("mine") })); return "no throw" }],
  ["extra arguments of a type matcher reach when", undefined, (M) => M.type().pipe(M.when("a", (...x) => x.length), M.exhaustive)("a", 1, 2)],
  ["extra arguments reach tags", "1", (M) => M.type().pipe(M.tags({ A: (...x) => x.length }), M.orElse(() => 0))({ _tag: "A" }, 1, 2)],
  ["extra arguments reach orElse", undefined, (M) => M.type().pipe(M.orElse((...x) => x.length))("a", 1, 2)],
  ["what an arm gets in tags: this", '"object A"', (M) => M.value({ _tag: "A" }).pipe(M.tagsExhaustive({ A() { return typeof this + " " + Object.keys(this ?? {}) } }))],
  ["exhaustive with no arm", "throws Error: effect/match/Match/exhaustive: absurd", (M) => M.value("a").pipe(M.exhaustive)],
  ["withReturnType, discriminator('kind')", "1", (M) => M.value({ kind: "k" }).pipe(M.withReturnType(), M.discriminator("kind")("k", () => 1), M.exhaustive)],
  ["whenOr", '["ab", "ab", "else"]', (M) => ["a", "b", "c"].map((v) => M.value(v).pipe(M.whenOr("a", "b", () => "ab"), M.orElse(() => "else")))],
  ["not", '["a", "not a"]', (M) => ["a", "b"].map((v) => M.value(v).pipe(M.not("a", () => "not a"), M.orElse(() => "a")))],
]

export function matchPrograms() {
  return MATCHES.map(([what, expected, program]) => ({ name: "Match", text: `Match: ${what}`, ...(expected === undefined ? {} : { expected }), isIn: () => true, run: ({ Match }) => tried(() => shown(program(Match))) }))
}

// --- Brand --------------------------------------------------------------------

/** What `Brand.nominal` gives (EL-COMP-011 §4.2): a program of its function, and what each release has to say. */
const BRANDS = [
  ["each value comes back as it is", "[]", (B) => VALUES.filter((value) => !Object.is(B.nominal()(value), value))],
  ["a getter and a proxy behind it do not run", "0", (B) => { let n = 0; const count = () => void n++; const traps = new Proxy({}, { get: () => count }); B.nominal()({ get a() { return n++ } }); B.nominal()(new Proxy({}, traps)); return n }],
  ["further arguments", '["a", "b"]', (B) => ["a", "b"].map(B.nominal())],
  ["each call gives a function of its own, with these members", '[false, ["option", "result", "is"]]', (B) => [B.nominal() === B.nominal(), Object.keys(B.nominal())]],
]

export function brandPrograms() {
  return BRANDS.map(([what, expected, program]) => ({ name: "Brand", text: `Brand.nominal: ${what}`, expected, isIn: () => true, run: ({ Brand }) => tried(() => shown(program(Brand))) }))
}

// --- schemas ----------------------------------------------------------------

const FIELD_NAMES = ["a", "b", "_tag", "0", "__proto__", "constructor"]
const own = (target, key, value) => Object.defineProperty(target, key, { value, enumerable: true, configurable: true, writable: true })
const VALUES = [undefined, null, 0, -0, 1, 1.5, NaN, Infinity, "", "a", "b", "ab", "1", true, false, [], {}, ["a"], { a: "a" }, { _tag: "A" }, 10n]

/** A random schema out of the constructors of EL-COMP-011 §6, and values near its shape. */
export function schemaProgram(below, depth) {
  const pick = (list) => list[below(list.length)]
  const leaf = () => pick([...["String", "Number", "Boolean", "Unknown", "Null", "Undefined", "Int", "Finite", "Never", "NumberFromString"].map((name) => ({ k: "named", name })), { k: "literals", values: pick([["a"], ["a", "b"], [1, true]]) }, { k: "pattern", source: pick(["^a", "b$"]) }, { k: "length", least: below(3) }])
  const schema = (left) => {
    if (left <= 0) return leaf()
    const inner = () => schema(left - 1)
    const fields = (names) => names.filter(() => below(3) === 0).map((name) => ({ name, way: pick(["required", "required", "optional", "optionalKey"]), of: inner() }))
    const nodes = [
      leaf,
      () => ({ k: "struct", fields: fields(FIELD_NAMES) }),
      () => ({ k: "union", members: TAGS.slice(0, 1 + below(3)).map((tag) => ({ k: "tagged", tag, fields: fields(["a", "b"]) })) }),
      () => ({ k: "union", members: Array.from({ length: 1 + below(3) }, inner) }),
      () => ({ k: "tuple", members: Array.from({ length: below(3) }, inner) }),
      () => ({ k: pick(["Array", "NonEmptyArray", "NullOr", "record", "suspend", "brand"]), of: inner() }),
    ]
    return pick(nodes)()
  }
  const near = (node) => {
    if (below(8) === 0) return pick(VALUES)
    const object = (fields, target = {}) => {
      for (const { name, way, of } of fields) if (way === "required" || below(2) === 0) own(target, name, near(of))
      if (below(6) === 0) own(target, "more", pick(VALUES))
      return target
    }
    switch (node.k) {
      case "literals":
        return pick(node.values)
      case "pattern":
      case "length":
        return pick(["a", "b", "ab", ""])
      case "struct":
        return object(node.fields)
      case "tagged":
        return object(node.fields, { _tag: node.tag })
      case "union":
        return near(pick(node.members))
      case "tuple":
        return node.members.map(near)
      case "Array":
      case "NonEmptyArray":
        return Array.from({ length: below(3) }, () => near(node.of))
      case "record":
        return object(["a", "k", "__proto__"].map((name) => ({ name, way: "optional", of: node.of })))
      case "NullOr":
        return below(3) === 0 ? null : near(node.of)
      case "suspend":
      case "brand":
        return near(node.of)
      default:
        return pick({ String: ["a", ""], Number: [0, 1.5, -0], Finite: [0, 1.5], Int: [0, 3], Boolean: [true, false], Null: [null], NumberFromString: ["1", "x"] }[node.name] ?? VALUES)
    }
  }
  const node = schema(depth)
  return { node, values: Array.from({ length: 6 }, () => near(node)) }
}

function schemaOf(S, node) {
  const build = (inner) => schemaOf(S, inner)
  const fieldsOf = (fields) => fields.reduce((target, { name, way, of }) => own(target, name, way === "required" ? build(of) : S[way](build(of))), {})
  switch (node.k) {
    case "named":
      return S[node.name]
    case "literals":
      return S.Literals(node.values)
    case "pattern":
      return S.String.check(S.isPattern(new RegExp(node.source)))
    case "length":
      return S.String.check(S.isMinLength(node.least))
    case "struct":
      return S.Struct(fieldsOf(node.fields))
    case "tagged":
      return S.TaggedStruct(node.tag, fieldsOf(node.fields))
    case "union":
      return S.Union(node.members.map(build))
    case "tuple":
      return S.Tuple(node.members.map(build))
    case "record":
      return S.Record(S.String, build(node.of))
    case "suspend": {
      const of = build(node.of)
      return S.suspend(() => of)
    }
    case "brand":
      return build(node.of).pipe(S.brand("B"))
    default:
      return S[node.k](build(node.of))
  }
}

/** What a release says of each value: whether it is one, what it decodes and encodes to, and the text of the failure. */
export function schemaRun({ Result, Schema: S }, { node, values }) {
  const made = tried(() => ({ schema: schemaOf(S, node) }))
  if (typeof made === "string") return made
  const answer = (run) => tried(() => {
    const result = run()
    return Result.isSuccess(result) ? shown(result.success) : `refuses: ${String(result.failure)}`
  })
  return values.map((value) => [
    shown(value),
    tried(() => String(S.is(made.schema)(value))),
    answer(() => S.decodeUnknownResult(made.schema)(value)),
    answer(() => S.decodeUnknownResult(made.schema)(value, { errors: "all", onExcessProperty: "error" })),
    answer(() => S.encodeUnknownResult(made.schema)(value)),
  ].join(" | ")).join("\n")
}
