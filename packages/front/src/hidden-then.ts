/** A member `then` that can be called (T-P6-844; EL-COMP-007 §10).
 *
 * Node asks the object that an async function gives back for its `then`, own or inherited, and calls it: what that `then` hands on is the result, and a
 * `then` that hands on nothing makes the call never end. In the model the result is the object. TypeScript does not show such a member: an object
 * `{ id: 1, then: … }` has the type `{ id: number }` too. The result of an async function is the only place where the model and Node part: an `await` of
 * anything but a call, `Promise.resolve`, `p.then(…)` and `for await` are refused (EL-COMP-011 §11).
 *
 * What the PROGRAM makes is refused where the member is written: an object, a class or a dictionary. How it gets to an async function is not asked, so no
 * way is missed. Only where each async function of the source gives back nothing but what it makes itself, in sight and without a `then`, is there
 * nothing to refuse.
 *
 * What comes from OUTSIDE is assumed: one located `external` entry, `a:then.<declaration>.<n>`, for each `return` of an async function that can give back
 * an object which the function did not make itself, or which somebody else was given. A copy, `{ ...o }`, has the members of `o`. */
import { exprParts, pushAll, resolveDecl, unaliased, walkExpr, walkStmts, type Assumption, type DeclTable, type LocalId, type ObjectSource, type Place, type SourceSpan, type TsirExpr, type TsirFunction, type TsirProgram, type TsirStmt, type TsirType, type TsirTypeDecl } from "@ts-lean/tsir"
import { formOfValue } from "@ts-lean/tsir/builtins"
import type { LateRefusal } from "./diagnostics.ts"
import { entriesOf } from "./no-prototype.ts"
import { holdsType, localDefinitions, returnValues } from "./ownership/made-by-program.ts"
import { identitySources, isFreshStorage } from "./value-sources.ts"

/** The id prefix of the entry of a `return` that can give back an object from outside. */
export const THEN_PREFIX = "a:then."

const typesOf = (program: TsirProgram): readonly TsirTypeDecl[] => program.modules.flatMap((m) => m.types)
const declsOf = (program: TsirProgram): DeclTable => new Map<string, TsirTypeDecl>(typesOf(program).map((t) => [t.id as string, t] as const))

/** Whether each value of `type` is one of the kinds that `is` names, through an alias, an option and a union. A kind that is not named here is none. */
function isAlways(type: TsirType, decls: DeclTable, is: (own: TsirType) => boolean): boolean {
  const own = unaliased(type, decls)
  if (own.k === "option") return isAlways(own.some, decls, is)
  if (own.k !== "ref") return is(own)
  const decl = resolveDecl(own, decls)
  return decl?.k === "enum" || (decl?.k === "typeofUnion" && decl.members.every((member) => isAlways(member, decls, is)))
}

/** `void` is none: a caller's `() => void` can give back anything. */
const PRIMITIVES: ReadonlySet<TsirType["k"]> = new Set(["num", "bigint", "str", "bool", "undef", "null", "lit"])
const isPrimitive = (type: TsirType, decls: DeclTable): boolean => isAlways(type, decls, ({ k }) => PRIMITIVES.has(k))

/** Whether no value of `type` can be called, wherever it comes from. */
const isNeverCalled = (type: TsirType, decls: DeclTable): boolean => isAlways(type, decls, ({ k }) => PRIMITIVES.has(k) || k === "array" || k === "tuple")

/** Whether no value of `type` that the program makes can be called. A function of the program has no record type: TypeScript refuses it where the record
 * has a field that functions have not, and R-Exact (`TSL-E305`) does where it has only `length` or `name`. A caller's function with a field `id` has. */
function isNeverCalledHere(type: TsirType, decls: DeclTable): boolean {
  const own = unaliased(type, decls)
  if (own.k === "option") return isNeverCalledHere(own.some, decls)
  const decl = resolveDecl(own, decls)
  if (decl?.k === "typeofUnion") return decl.members.every((member) => isNeverCalledHere(member, decls))
  return decl?.k === "record" || decl?.k === "union" || own.k === "map" || own.k === "set" || isNeverCalled(own, decls)
}

type IsNeverCalled = typeof isNeverCalled

/** The functions and constants of `program`, each with its id, its place and its statements or its value. */
function bodiesOf(program: TsirProgram): readonly { readonly id: string; readonly span: SourceSpan; readonly visit: (each: (expr: TsirExpr) => void) => void }[] {
  return program.modules.flatMap((module) => [
    ...module.functions.map((fn) => ({ id: fn.id as string, span: fn.span, visit: (expr: (at: TsirExpr) => void) => walkStmts(fn.body, { expr }) })),
    ...module.constants.map((constant) => ({ id: constant.id as string, span: constant.span, visit: (expr: (at: TsirExpr) => void) => walkExpr(constant.value, { expr }) })),
  ])
}

const asyncFunctions = (program: TsirProgram): readonly TsirFunction[] => program.modules.flatMap((module) => module.functions.filter((fn) => fn.effects.async))

/** Words for an async function that can give back an object which is not all in sight, and for its `return`; `undefined`: there is none. */
function giverOf(program: TsirProgram, decls: DeclTable, owners: ReadonlySet<string>, others: (accepted: readonly SourceSpan[]) => readonly { readonly name: string; readonly span: SourceSpan }[]): string | undefined {
  const fns = asyncFunctions(program)
  const [open] = openReturns(program, decls, owners)
  if (open !== undefined) return `\`${nameOf(open.fn.id)}\` (${open.fn.span.file}, line ${open.fn.span.line}) by its \`return\` in line ${open.value.span.line}`
  const [other] = others(fns.map((fn) => fn.span))
  return other === undefined ? undefined : `${other.name} (${other.span.file}, line ${other.span.line}), of which nobody knows what it gives back since it is not in the accepted program`
}

/** Each value that an async function of `program` gives back and that can be an object which is not all in sight. */
function openReturns(program: TsirProgram, decls: DeclTable, owners: ReadonlySet<string>): readonly { readonly fn: TsirFunction; readonly value: TsirExpr }[] {
  const own = ownObjects(program, decls, owners)
  return asyncFunctions(program).flatMap((fn) => returned(fn).flatMap((value) => (own(fn, value) ? [] : [{ fn, value }])))
}

/** The declarations of `program` that make an object with a member `then` that can be called, and those that have a value whose type shows one: a
 * place where the type loses the member is an entry against the words of that type.
 * `methods`: the methods and accessors of the classes of the program, the refused ones too, by id.
 * `others`: the async functions of the source that stand at none of the places it is given. */
export function thenRefusals(
  program: TsirProgram,
  methods: readonly Member[],
  others: (accepted: readonly SourceSpan[]) => readonly { readonly name: string; readonly span: SourceSpan }[],
): readonly LateRefusal[] {
  const decls = declsOf(program)
  const owners = ownersOf(methods)
  const giver = giverOf(program, decls, owners, others)
  if (giver === undefined) return []
  const why = `Node calls it when an async function gives the object back, such as ${giver}, and takes what it hands on for the result: give the member another name`
  const found: LateRefusal[] = []
  const refuse = (decl: string, span: SourceSpan | undefined, what: string): void => void found.push({ decl, code: "TSL-E407", message: `${span === undefined ? "" : `line ${span.line}: `}${what}. ${why}`, ...(span === undefined ? {} : { span }) })
  for (const { id, visit } of bodiesOf(program)) {
    visit((expr) => {
      for (const { name, value } of fieldsOf(expr)) if (name === "then" && !isNeverCalledHere(value.type, decls)) refuse(id, value.span, "the object has a member `then` whose value can be a function")
      const key = expr.k === "libCall" && makesDictionary(expr) ? thenKey(expr, decls, isNeverCalledHere) : undefined
      if (key !== undefined) refuse(id, expr.span, `the dictionary can have the key \`then\`${key === "unknown" ? ", since its keys are not known here," : ""} with a value that can be a function`)
    })
  }
  for (const { decl, span } of methods) refuse(decl, span, `the class \`${nameOf(ownerOf(decl))}\` has a method or an accessor \`then\`, and an accessor is refused whatever it gives`)
  const classes = new Set([...owners].map((owner) => owner.replace(/^v:/, "t:")))
  const shows = (type: TsirType): boolean => showsThen(type, decls, classes)
  if (!typesOf(program).some(({ id }) => shows({ k: "ref", decl: id }))) return found
  const holds = new Map<TsirType, boolean>()
  for (const { id, visit } of bodiesOf(program)) {
    let first: TsirExpr | undefined
    visit((expr) => {
      if (first !== undefined) return
      const held = holds.get(expr.type) ?? holdsType(expr.type, decls, shows)
      holds.set(expr.type, held)
      if (held) first = expr
    })
    if (first !== undefined) refuse(id, first.span, "the type of this value shows an object with a member `then` that can be called")
  }
  return found
}

/** A method or an accessor of a class, by its id. */
interface Member { readonly decl: string; readonly span?: SourceSpan }

/** The class of a method or an accessor `then`. */
const ownerOf = (method: string): string => method.slice(0, -".then".length)
const ownersOf = (methods: readonly Member[]): ReadonlySet<string> => new Set(methods.map(({ decl }) => ownerOf(decl)))

const makesDictionary = (call: Extract<TsirExpr, { readonly k: "libCall" }>): boolean => formOfValue(call.form)?.makesPlainObject === true

const nameOf = (id: string): string => id.slice(id.indexOf("#") + 1)

/** The fields that `expr` gives to an object by their names. */
function fieldsOf(expr: TsirExpr): readonly { readonly name: string; readonly value: TsirExpr }[] {
  const ofSource = (source: ObjectSource): readonly { readonly name: string; readonly value: TsirExpr }[] => (source.k === "props" ? source.fields : source.k === "when" ? [...source.then, ...source.else].flatMap(ofSource) : [])
  return expr.k === "object" || expr.k === "spreadUpdate" ? expr.fields : expr.k === "spreadMerge" ? expr.sources.flatMap(ofSource) : []
}

/** Whether the dictionary that `call` makes has the key `then`, or may have it because a key is not known, with a value that can be called. */
function thenKey(call: Extract<TsirExpr, { readonly k: "libCall" }>, decls: DeclTable, isNever: IsNeverCalled): "known" | "unknown" | undefined {
  const own = unaliased(call.type, decls)
  const [entries] = call.args
  if (entries?.k !== "array" || entries.items.some((item) => item.k === "spread" || item.value.k !== "array")) return own.k === "map" && isNever(own.value, decls) ? undefined : "unknown"
  let found: "unknown" | undefined
  for (const { value: entry } of entries.items) {
    const [key, value] = (entry as Extract<TsirExpr, { readonly k: "array" }>).items
    if (value !== undefined && isNever(value.value.type, decls)) continue
    if (key?.value.k !== "lit") found = "unknown"
    else if (key.value.value === "then") return "known"
  }
  return found
}

/** Whether `type` is a record or a class that names a member `then` which can be called. */
function showsThen(type: TsirType, decls: DeclTable, classes: ReadonlySet<string>): boolean {
  if (type.k !== "ref") return false
  const decl = resolveDecl(type, decls)
  return decl?.k === "record" && (classes.has(decl.id) || decl.fields.some((field) => field.name === "then" && !isNeverCalledHere(field.type, decls)))
}

function returned(fn: TsirFunction): readonly TsirExpr[] {
  const out: TsirExpr[] = []
  returnValues(fn.body, out)
  return out
}

/** The assumptions of `program` about a hidden `then`, by module path. `methods` as for `thenRefusals`. */
export function thenAssumptions(program: TsirProgram, methods: readonly Member[]): ReadonlyMap<string, readonly Assumption[]> {
  return entriesOf(program, THEN_PREFIX, openReturns(program, declsOf(program), ownersOf(methods)).map(({ fn, value }) => ({ decl: fn.id as string, span: value.span, note: NOTE })))
}

const NOTE =
  "a member `then` that no type shows (EL-COMP-007 §10, ASSUMED): what the async function gives back here can be an object that it did not make itself, or that other code was given. It is assumed to have no member `then` that can be called, of its own or inherited: Node would call it, and the result would be what it hands on, or the call would never end"

const OBJECTS: ReadonlySet<TsirExpr["k"]> = new Set(["object", "spreadUpdate", "spreadMerge", "array"])

/** Whether `value` is no function, by its type or because the program makes another object here. */
const isNoFunction = (value: TsirExpr, decls: DeclTable): boolean => identitySources(value, { acrossRetyping: true }).every((leaf) => OBJECTS.has(leaf.k) || isNeverCalled(leaf.type, decls))

/** Whether `value`, in the function, can be no object but one that the function itself makes, writes nothing to and gives to nobody, with members that are
 * all written there. The list is closed: a primitive, a list, a function, an object with its fields, `new` of a class of the program that is not
 * among `owners` (those with a method or an accessor `then`, which no field of the object shows), a container that a
 * built-in makes, and a local that holds one of them. What no case names is from outside: a spread, what another function or an `await` gave, what is read
 * out of something else. */
function ownObjects(program: TsirProgram, decls: DeclTable, owners: ReadonlySet<string>): (fn: TsirFunction, value: TsirExpr) => boolean {
  const functions = new Map(program.modules.flatMap((module) => module.functions.map((fn) => [fn.id as string, fn] as const)))
  const given = givenLocals(functions)
  const definitions = new Map<string, ReturnType<typeof localDefinitions>["defs"]>()
  const definitionsOf = (fn: TsirFunction) => {
    const known = definitions.get(fn.id) ?? localDefinitions(fn).defs
    definitions.set(fn.id, known)
    return known
  }
  return (at, root) => {
    const met = new Set<string>()
    const open: [TsirFunction, TsirExpr][] = [[at, root]]
    for (let next = open.pop(); next !== undefined; next = open.pop()) {
      const [fn, value] = next
      for (const leaf of identitySources(value, { acrossRetyping: true })) {
        if (isPrimitive(leaf.type, decls)) continue
        if (leaf.k === "array" || leaf.k === "lambda") continue
        if (leaf.k === "object") {
          if (leaf.fields.some((field) => field.name === "then" && !isNoFunction(field.value, decls))) return false
        } else if (leaf.k === "var") {
          const defs = definitionsOf(fn).get(leaf.ref as LocalId)
          if (defs === undefined || given(fn).has(String(leaf.ref))) return false
          const key = `${fn.id}\n${String(leaf.ref)}`
          if (!met.has(key)) pushAll(open, defs.map((def): [TsirFunction, TsirExpr] => [fn, def]))
          met.add(key)
        } else if (leaf.k === "call") {
          const callee = functions.get(String(leaf.callee))
          if (callee === undefined || !callee.id.endsWith(".constructor") || owners.has(callee.id.slice(0, -".constructor".length))) return false
          if (!met.has(callee.id)) pushAll(open, returned(callee).map((of): [TsirFunction, TsirExpr] => [callee, of]))
          met.add(callee.id)
        } else if (leaf.k !== "libCall" || leaf.type.k === "lib" || !isFreshStorage(leaf) || (makesDictionary(leaf) && thenKey(leaf, decls, isNeverCalled) !== undefined)) return false
      }
    }
    return true
  }
}

const spreadsOf = (source: ObjectSource): readonly TsirExpr[] => (source.k === "spread" ? [source.value] : source.k === "when" ? [...source.then, ...source.else].flatMap(spreadsOf) : [])

/** The local whose object, or a part of it, `place` is. */
const rootOf = (place: Place): LocalId => (place.k === "local" ? place.local : rootOf(place.base))

/** Per function, the locals whose object some other code can get or that is written to: whatever is done with one but to read it. `const b = a` gives `a` to all that gets `b`. */
function givenLocals(functions: ReadonlyMap<string, TsirFunction>): (fn: TsirFunction) => ReadonlySet<string> {
  const known = new Map<string, ReadonlySet<string>>()
  return (fn) => {
    const found = known.get(fn.id) ?? givenIn(fn)
    known.set(fn.id, found)
    return found
  }
}

function givenIn(fn: TsirFunction): ReadonlySet<string> {
  const given = new Set<string>()
  const namesOf = new Map<string, string[]>()
  const localsOf = (expr: TsirExpr): readonly string[] => identitySources(expr, { acrossRetyping: true }).flatMap((leaf) => (leaf.k === "var" ? [String(leaf.ref)] : []))
  const give = (expr: TsirExpr): void => { for (const local of localsOf(expr)) given.add(local) }
  const name = (to: string, expr: TsirExpr): void => { for (const local of localsOf(expr)) namesOf.set(to, [...(namesOf.get(to) ?? []), local]) }
  walkStmts(fn.body, {
    stmt: (statement) => {
      if (statement.k === "let") { if (statement.init !== null) name(String(statement.id), statement.init) }
      else if (statement.k === "assign" && statement.target.k === "local") name(String(statement.target.local), statement.value)
      else if (statement.k === "assign") {
        give(statement.value)
        given.add(String(rootOf(statement.target)))
      } else if (statement.k === "throw") give(statement.value)
      // What a lambda gives back is among what it captures, which is an operand of it.
    },
    expr: (expr) => {
      const reads = readBy(expr)
      const same = new Set(identitySources(expr, { acrossRetyping: true }).filter((leaf) => leaf !== expr))
      for (const part of exprParts(expr)) if (!isBlock(part) && !reads.has(part) && !passesOn(part, same)) give(part)
    },
  })
  const open = [...given]
  for (let at = open.pop(); at !== undefined; at = open.pop()) for (const of of namesOf.get(at) ?? []) if (!given.has(of)) { given.add(of); open.push(of) }
  return given
}

const isBlock = (part: TsirExpr | readonly TsirStmt[]): part is readonly TsirStmt[] => Array.isArray(part)

/** Whether the value of `part` is that of the node which it stands in: who uses that node is asked about it. */
const passesOn = (part: TsirExpr, same: ReadonlySet<TsirExpr>): boolean => identitySources(part, { acrossRetyping: true }).every((leaf) => same.has(leaf))

/** The operands of `expr` that it reads, and hands to no other code. */
function readBy(expr: TsirExpr): ReadonlySet<TsirExpr> {
  switch (expr.k) {
    case "field": return new Set([expr.obj])
    case "index": return new Set([expr.arr, expr.index])
    case "eq": case "rel": return new Set([expr.l, expr.r])
    case "not": return new Set([expr.arg])
    case "cond": return new Set([expr.test])
    case "spreadUpdate": return new Set([expr.base])
    case "spreadMerge": return new Set(expr.sources.flatMap(spreadsOf))
    case "array": return new Set(expr.items.flatMap((item) => (item.k === "spread" ? [item.value] : [])))
    // A function that is given to a method of a list gets the list as its last argument.
    case "libCall": return new Set(expr.receiver !== null && expr.args.every((arg) => arg.type.k !== "fn" || (arg.k === "lambda" && arg.params.length < 3)) ? [expr.receiver] : [])
    default: return new Set()
  }
}
