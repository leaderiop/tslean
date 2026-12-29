/** Values that code the program does not show may write before the program reads them (T-P6-302; EL-COMP-007 §9).
 *
 * The model holds an object as the value it had when the function got it. JavaScript reads it again each time, and between two
 * reads other code can run: a function the program is given (`f()`), any job while an `await` is pending, a caller after the
 * function has returned a closure or a computation. `twice = (o, f) => { const a = o.v; f(); return o.v - a }` is 0 in Lean for
 * every `f`, and 4 in Node for one that writes `o.v`. The program itself is refused such a write; code outside it is not seen.
 *
 * So each value a declaration READS AFTER such a point, and that a name outside the declaration can reach, is one located
 * `external` assumption, `a:unwritten.<declaration>.<n>`: nothing wrote it meanwhile. No assumption is made of a value the
 * declaration owns (what it built and gave to no one: a call that hands it over has its own entry), of one read before or got at
 * that very point, or of a value that cannot be written (a primitive).
 *
 * A module constant that holds an object is state for every module that can reach it, from the end of the module's load. It has one
 * entry, at the constant, when its module exports it or the program gives it away; every reader's claim lists that entry, as it
 * reaches the constant. */
import { deeper, exprParts, idName, placeExprs, pushAll, settleFacts, typeTable, walked, walkExpr, walkStmts, type Assumption, type Place, type SourceSpan, type TsirConst, type TsirExpr, type TsirFunction, type TsirParam, type TsirProgram, type TsirStmt, type TsirType, type TsirTypeDecl, type TsirVisitor, type Walk } from "@ts-lean/tsir"
import { builtinCallOf } from "@ts-lean/tsir/builtins"
import { answersOf, calledOperands, functionSources, type Body, type FunctionSources, type LibraryApplications, type Scope, type Source } from "./function-sources.ts"
import { baseOfPlace, Reach, type Given } from "./foreign-reach.ts"
import type { ClassesOf } from "./ownership/callers.ts"
import { valueShape, writeCallOf } from "./value-sources.ts"

/** The id prefix of the entry of a value that other code must not write. */
export const UNWRITTEN_PREFIX = "a:unwritten."

type Call = Extract<TsirExpr, { readonly k: "call" }>
type LibraryCall = Extract<TsirExpr, { readonly k: "libCall" | "extCall" }>
type Decl = TsirFunction | TsirConst

const bodyOf = (decl: Decl): Body => ("body" in decl ? decl.body : decl.value)
const isExpr = (body: Body): body is TsirExpr => !Array.isArray(body)
const walkBody = (body: Body, visitor: TsirVisitor): void => (isExpr(body) ? walkExpr(body, visitor) : walkStmts(body, visitor))

/** A place code the program does not show ran at: what ran it, for the note. One object for each place. */
interface Point {
  readonly what: string
  readonly line: number
}
/** The last such places on the ways that lead here; `null` stands for a way with none. Empty: no way leads here. */
type State = ReadonlySet<Point | null>
const START: State = new Set([null])
const NOWHERE: ReadonlySet<Point | null> = new Set()
const join = (states: readonly State[]): State => new Set(states.flatMap((state) => [...state]))

/** A value some name outside the declaration may reach. */
interface Root {
  /** The place the value comes from: a local, a call, or a module constant. */
  readonly id: string
  readonly label: string
  /** The parameter of the function it is, if it is one. */
  readonly param?: number
  /** It is a module constant, which has an entry of its own. */
  readonly constant?: true
  /** The declaration built it itself, in this body: it matters only when that body, or one in it, gives it away. */
  readonly home?: Body
  /** It went through a name that is assigned, or into an object that is written: it may be the value of an earlier turn of a loop,
   * so the place it was got at says nothing. */
  readonly kept?: true
}
type Roots = ReadonlyMap<string, Root>
const NONE: ReadonlyMap<string, Root> = new Map()
const rootsOf = (roots: readonly Root[]): Map<string, Root> => new Map(roots.map((root) => [root.kept === true ? `${root.id} kept` : root.id, root]))
const union = (all: readonly Roots[]): Roots => {
  const some = all.filter((roots) => roots.size > 0)
  return some.length < 2 ? (some[0] ?? NONE) : new Map(some.flatMap((roots) => [...roots]))
}
const kept = (roots: Roots): Roots => rootsOf([...roots.values()].map((root): Root => ({ ...root, kept: true })))

interface Found {
  readonly root: Root
  readonly span: SourceSpan
  readonly after: Point
}
/** What is known of a declaration: the values it reads too late, and those it answers that a name outside it can reach. */
interface Summary {
  readonly found: readonly Found[]
  readonly answers: Roots
}

type Known = Exclude<Source, "unknown">
/** A call of a function of the program. */
interface ProgramCall {
  readonly of: Known
  readonly args: readonly TsirExpr[]
  readonly scope: Scope
  readonly at: SourceSpan
}
/** What a body runs itself: code the program does not show, parameters of its declaration, and functions of the program. */
interface Runs {
  readonly foreign: boolean
  readonly params: ReadonlySet<number>
  readonly calls: readonly ProgramCall[]
}
/** What a body runs with all it calls: code the program does not show, whatever it is given, and the parameters of its declaration. */
interface Foreign {
  foreign: boolean
  readonly params: Set<number>
}
/** A function of the program, at the parameter it is handed something at. */
interface Handed {
  readonly to: TsirFunction
  readonly at: number
}
/** What a function does with a parameter that is a function, besides calling it. */
interface ParamUse {
  /** It has another use of it: it stores, answers or captures it, or gives it to code outside. */
  kept: boolean
  readonly handed: Handed[]
}
const keep = (use: ParamUse | undefined): void => {
  if (use !== undefined) use.kept = true
}
/** The id of a value that is got where `e` is. */
const placeOf = (e: TsirExpr): string => `${e.span.start}:${e.span.end}`

/** How code that is no part of the program reaches a declaration by its name, or `undefined`. `kept`: the declarations of its module that
 * are in the program. The TSIR does not say: `exported` is only the keyword on the declaration, and a refused one has left. */
export type ReachedByName = (decl: Decl, kept: readonly Decl[]) => string | undefined

/** The assumptions of `program`, by module path. */
export function foreignWriteAssumptions(program: TsirProgram, library: LibraryApplications, reachedByName: ReachedByName, notVerified: () => UnverifiedWriters, classesOf: ClassesOf = () => undefined, receivers: ReadonlySet<string> = new Set(), believed: ReadonlyMap<string, BelievedPlaces> = new Map(), givenExports: ReadonlyMap<string, GivenExports> = new Map()): ReadonlyMap<string, readonly Assumption[]> {
  const analysis = new Analysis(program, library, reachedByName, classesOf, receivers)
  const shared = analysis.sharedConstants()
  const classes = analysis.sharedClasses()
  const assigned = new Map(classes.flatMap((c) => (c.assigned && c.built !== undefined ? [[c.built.id, c]] : [])))
  const unverified = shared.size === 0 && !classes.some((c) => c.called) ? { writers: [], whole: true } : notVerified()
  // The first entry of a constant or a class names every writer, so that no other has to.
  let namesAll: string | undefined
  const out = new Map<string, readonly Assumption[]>()
  for (const module of program.modules) {
    const found: Assumption[] = []
    for (const { path, name, span, how, called } of classes) {
      if (path !== module.path || !called) continue
      found.push({ id: `${UNWRITTEN_PREFIX}${name}.1`, k: "external", span, note: `no write from outside (EL-COMP-007 §9, ASSUMED): the class \`${name}\` is an object that can be written, and ${how}: no code outside the program is assumed to write it, its prototype or a class that extends it, at any time. In the program, ${writersNote(unverified, module.path, namesAll)}.${handedNote(unverified, module.path, name)} One write (\`${name}.m = f\`, \`${name}.prototype.m = f\`) breaks every claim about a declaration that calls a member of it` })
      namesAll ??= `the class \`${name}\` in ${module.path}`
    }
    for (const decl of [...module.functions, ...module.constants]) {
      const notes = analysis.summary(decl).found.map(({ root, span, after }) => ({
        span,
        note: `no write from outside (EL-COMP-007 §9, ASSUMED): ${root.label} is read here after ${after.what} (line ${after.line}); it is assumed to be as it was: no code outside this declaration writes it, or an object it holds, before the declaration has read it for the last time; one write (\`o.v = 5\`, \`xs.push(x)\`) breaks every claim about this declaration`,
      }))
      const built = assigned.get(decl.id as TsirFunction["id"])
      if (built !== undefined) notes.push({ span: decl.span, note: `no write from outside (EL-COMP-007 §9, ASSUMED): the build does not define class fields, so \`this.v = v\` here is a write that a setter of the prototype gets, and ${built.how}: no code is assumed to define a member of \`${built.name}.prototype\` that has the name of a field` })
      const how = shared.get(decl.id)
      if (how !== undefined) notes.push({ span: decl.span, note: `no write from outside (EL-COMP-007 §9, ASSUMED): the module constant \`${decl.name}\` is an object that can be written, and ${how}: no code outside the program is assumed to write it, or an object it holds, at any time. In the program, ${writersNote(unverified, module.path, namesAll)}.${handedNote(unverified, module.path, decl.name)} One write (\`o.v = 5\`, \`xs.push(x)\`) breaks every claim about a declaration that reads it` })
      if (how !== undefined) namesAll ??= `the module constant \`${decl.name}\` in ${module.path}`
      const places = believed.get(decl.id)
      if (places !== undefined) notes.push({ span: decl.span, note: believedNote(decl.name, places) })
      const gifts = givenExports.get(decl.id)
      if (gifts !== undefined) notes.push({ span: decl.span, note: givenNote(decl.name, gifts) })
      notes.forEach(({ span, note }, i) => found.push({ id: `${UNWRITTEN_PREFIX}${decl.name}.${i + 1}`, k: "external", span, note }))
    }
    if (found.length > 0) out.set(module.path, found)
  }
  return out
}

/** What nothing writes as long as no function stands where its type does not show one (T-P6-560). */
function believedNote(name: string, places: BelievedPlaces): string {
  const at = places.length === 0 ? "" : `. Only a type says what the value is at ${listOfPlaces(places.map(placeInFile))}`
  return `no write from outside (EL-COMP-007 §9, ASSUMED): code of the program could write \`${name}\`, or what it holds, if a value were a function, or an object in the place of a text, although its type does not show it, by a cast for example${at}. No value is assumed to be a function, or an object, where its type does not show one`
}
/** The exports of CommonJS files that nothing is seen to write, though code that the source does not show could (T-P6-609). */
function givenNote(name: string, { members, places, builds }: GivenExports): string {
  const ways = [
    ...(places.length === 0 ? [] : [`the object goes to code that is not followed at ${listOfPlaces(places.map(placeInFile))}`]),
    ...(builds.length === 0 ? [] : [`the program may build code out of a text at ${listOfPlaces(builds.map(placeInFile))}, and such code can find the object`]),
  ]
  return `no write from outside (EL-COMP-007 §9, ASSUMED): under CommonJS an export is a member of an object that can be written, \`${name}\` is or reads ${listOfPlaces(members)}, and ${ways.join("; ")}. No code is assumed to write a member of it, at any time. One write (\`exports.x = 5\`) breaks every claim about a declaration that reads the member`
}
const MOST_PLACES = 5

export const placeInFile = ({ file, line, column }: SourceSpan): string => `${file}:${line}:${column}`

/** The first places of a list for an entry, none of them twice, and how many more there are. */
export function listOfPlaces(places: readonly string[]): string {
  const all = [...new Set(places)]
  return `${all.slice(0, MOST_PLACES).join(", ")}${all.length > MOST_PLACES ? `, and ${all.length - MOST_PLACES} more` : ""}`
}

/** So many writers are named in an entry at most, but in the first. */
const MOST_NAMED = 10

/** What the code of the program that is not verified must not do with a module constant or a class of `module` (T-P6-441): one sentence on every
 * such code, about the write and not about a call, since a client can hand it the value inside another one, or through a function; and
 * each writer by name and place. The functions that are verified write nothing they are given (TSL-E313, TSL-E314). Those of the
 * constant's own module come first. `namesAll`: what the entry that names every one is of, or `undefined` in that entry itself. */
function writersNote({ writers, whole }: UnverifiedWriters, module: string, namesAll: string | undefined): string {
  const others = whole ? "" : "; the modules that were not extracted are assumed not to write it either"
  if (writers.length === 0) return `no code that is not verified writes what it is given${others}`
  const sorted = [...writers.filter((w) => w.file === module), ...writers.filter((w) => w.file !== module)]
  const named = (namesAll === undefined ? sorted : sorted.slice(0, MOST_NAMED)).map(({ names, file, line }) => `${names.length === 0 ? "code without a name" : names.map((name) => `\`${name}\``).join(" and ")} (${file}:${line})`)
  const more = writers.length - named.length
  const rest = more === 0 ? "" : `, and ${more} more, which the entry of ${namesAll} names`
  return `the code that is not verified is assumed not to write it either, or an object it holds, and a function that this code gives back does not: ${named.join(", ")}${rest}${others}`
}

/** The functions of packages that a constant or a class is handed to by its name, each with what is known or assumed of it (T-P6-467). */
function handedNote({ handedTo }: UnverifiedWriters, module: string, name: string): string {
  const to = handedTo?.get(`${module}:${name}`)
  return to === undefined ? "" : ` It is handed to ${to.join("; and to ")}.`
}

/** So many declarations wait for the summary of another one on the stack at most. */
const MOST_OPENED = 100
/** The summary of `decl` is to be found out before those that wait for it. */
class TooDeep extends Error {
  readonly decl: Decl
  constructor(decl: Decl) {
    super(`the summary of ${decl.id} is needed`)
    this.decl = decl
  }
}

/** A class of which the program has members. `how`: how code outside has it, once that is known. */
interface ProgramClass {
  readonly path: string
  readonly name: string
  readonly span: SourceSpan
  readonly members: readonly TsirFunction[]
  /** The function that builds an instance. */
  readonly built: TsirFunction | undefined
  readonly assigned: boolean
  how: string | undefined
}

/** The front end names a member `C.make`, and nothing else of a program has a name with a dot. */
function classesOfModule(module: TsirProgram["modules"][number], classesOf: ClassesOf): readonly ProgramClass[] {
  const kept = [...module.functions, ...module.constants]
  const byClass = new Map<string, TsirFunction[]>()
  for (const fn of module.functions) {
    const dot = fn.name.indexOf(".")
    if (dot < 0) continue
    const name = fn.name.slice(0, dot)
    const members = byClass.get(name)
    if (members === undefined) byClass.set(name, [fn])
    else members.push(fn)
  }
  return [...byClass].flatMap(([name, members]) => {
    const reach = classesOf(module.path, name, kept)
    if (reach === undefined) return []
    const span = module.types.find((type) => type.name === name)?.span ?? members[0]!.span
    return [{ path: module.path, name, span, members, built: members.find((member) => member.name === `${name}.constructor`), ...reach }]
  })
}

/** What the declarations of a program share. */
class Analysis {
  readonly library: LibraryApplications
  readonly origins: FunctionSources
  readonly #types: ReturnType<typeof typeTable>
  readonly #decls = new Map<string, Decl>()
  readonly #summaries = new Map<string, Summary | "open">()
  /** The declarations whose summary is being found out on this stack; `undefined`: none. */
  #opened: Set<string> | undefined
  readonly #runs = new Map<Body, Runs>()
  readonly #foreign = new Map<Body, Foreign>()
  readonly #uses = new Map<TsirFunction, readonly ParamUse[]>()
  readonly #keeps = new Map<TsirFunction, boolean[]>()
  /** The declarations code outside the program reaches by their name, with how. */
  readonly #byName = new Map<string, string>()
  readonly #reach: Reach
  readonly #classes: readonly ProgramClass[]

  /** The functions whose first parameter is the object `this`. */
  readonly receivers: ReadonlySet<string>

  constructor(program: TsirProgram, library: LibraryApplications, reachedByName: ReachedByName, classesOf: ClassesOf, receivers: ReadonlySet<string>) {
    this.receivers = receivers
    this.library = library
    this.origins = functionSources(program, library)
    const types: TsirTypeDecl[] = []
    const modules: (readonly Decl[])[] = []
    for (const module of program.modules) {
      pushAll(types, module.types)
      const kept = [...module.functions, ...module.constants]
      modules.push(kept)
      for (const decl of kept) this.#decls.set(decl.id, decl)
    }
    this.#types = typeTable(types)
    this.#classes = program.modules.flatMap((module) => classesOfModule(module, classesOf))
    const members = new Set(this.#classes.flatMap((c) => c.members.map((member) => member.id as string)))
    for (const kept of modules) for (const decl of kept) {
      // A member is called by whoever has the class.
      if (members.has(decl.id)) continue
      const how = reachedByName(decl, kept)
      if (how !== undefined) this.#byName.set(decl.id, how)
    }
    this.#reach = new Reach(this.#decls, this.#byName.keys(), this.origins, library, { carries: (type) => this.#carries(type), holds: (type) => this.holds(type, (t) => this.#carries(t)) })
    // What the members of one class give away can be an instance of the next.
    for (let waiting = this.#classes; ; ) {
      const next = waiting.filter((c) => (c.how ??= c.built === undefined ? undefined : this.#reach.answer(c.built.body)) !== undefined)
      if (next.length === 0) break
      waiting = waiting.filter((c) => c.how === undefined)
      this.#reach.open(next.flatMap((c) => c.members.map((member) => member.id)))
    }
  }

  decl(id: string): Decl | undefined {
    return this.#decls.get(id)
  }

  /** What is known of a declaration; `undefined` while it is being found out, for one that calls itself. */
  known(decl: Decl): Summary | undefined {
    return this.#summaries.get(decl.id) === "open" ? undefined : this.summary(decl)
  }

  summary(decl: Decl): Summary {
    const known = this.#summaries.get(decl.id)
    if (known !== undefined && known !== "open") return known
    if (this.#opened !== undefined) return this.#summarize(decl, this.#opened)
    // A chain of calls can be longer than the stack is deep: the one that is too deep is followed first, with the others still open, and
    // then what waits for it again.
    const waiting = [{ decl, opened: new Set<string>() }]
    try {
      for (let next = waiting.at(-1); next !== undefined; next = waiting.at(-1)) {
        for (const id of next.opened) if (this.#summaries.get(id) === "open") this.#summaries.delete(id)
        next.opened.clear()
        this.#opened = next.opened
        try {
          this.#summarize(next.decl, next.opened)
          waiting.pop()
        } catch (failure) {
          if (!(failure instanceof TooDeep)) throw failure
          waiting.push({ decl: failure.decl, opened: new Set() })
        }
      }
    } finally {
      this.#opened = undefined
    }
    return this.#summaries.get(decl.id) as Summary
  }
  #summarize(decl: Decl, opened: Set<string>): Summary {
    if (opened.size >= MOST_OPENED) throw new TooDeep(decl)
    opened.add(decl.id)
    this.#summaries.set(decl.id, "open")
    const summary = new Reader(this, decl).run()
    this.#summaries.set(decl.id, summary)
    opened.delete(decl.id)
    return summary
  }

  /** Whether a value of this type is, or holds, an object some code can write. `readonly` is no such promise: another name of the
   * object may have the mutable type (EL-COMP-007 §2). `only`: every name of the object comes from a name of this type, so a
   * `readonly` list, which no mutable type takes without a cast, is written by nobody. A `readonly` property is: TypeScript
   * lets a mutable type take it. */
  writable(type: TsirType, only = false, open: ReadonlySet<string> = new Set()): boolean {
    const inside = (t: TsirType, next = open): boolean => this.writable(t, only, next)
    switch (type.k) {
      case "option":
        return inside(type.some)
      case "array":
        return !(only && type.readonly) || inside(type.elem)
      // The TSIR does not say which tuples are `readonly`.
      case "tuple":
      case "map":
      case "set":
      case "opaque":
        return true
      case "lib":
        return type.args.some((arg) => inside(arg))
      case "ref": {
        const resolved = this.#types.resolve(type)
        if (resolved.k === "type") return inside(resolved.ty)
        if (resolved.k !== "decl") return true
        const { decl } = resolved
        if (decl.k === "enum" || open.has(decl.id)) return false
        if (decl.k !== "typeofUnion") return true
        return decl.members.some((member) => inside(member, new Set([...open, decl.id])))
      }
      default:
        return false
    }
  }

  /** Whether a value of this type is, or holds, an object some code can write, or a function, which can answer one. A function whose
   * result is claimed `void` can answer anything. */
  #carries(type: TsirType): boolean {
    return type.k === "void" || this.origins.appliedAs(type) !== null || this.writable(type)
  }

  /** Whether an object of this type can hold a value that `of` accepts: another one that some code can write. */
  holds(type: TsirType, of: (type: TsirType) => boolean = (t) => this.writable(t)): boolean {
    switch (type.k) {
      case "array":
      case "set":
        return of(type.elem)
      case "tuple":
        return type.elems.some((elem) => of(elem))
      case "map":
        return of(type.value)
      case "ref": {
        const resolved = this.#types.resolve(type)
        if (resolved.k === "type") return this.holds(resolved.ty, of)
        return resolved.k !== "decl" || resolved.decl.k !== "record" || resolved.decl.fields.some((field) => of(field.type))
      }
      default:
        return true
    }
  }

  /** The port operation a library call runs the handler of, which is bound outside the program, or `undefined`. */
  handler(e: LibraryCall): string | undefined {
    const adapted = e.k === "libCall" ? this.library.applied(e) : undefined
    return adapted !== undefined && "handler" in adapted ? adapted.handler : undefined
  }
  /** The function operands a library call calls before it answers. What an adapter's call builds runs later, and what is in it too. */
  applied(e: LibraryCall): { readonly by: string; readonly operands: readonly TsirExpr[] } {
    return e.k === "libCall" && this.library.applied(e) !== undefined ? { by: "", operands: [] } : calledOperands(e, this.origins)
  }

  /** Whether running a body can run code the program does not show, in it or in a function of the program it calls. `given`: which of
   * the operands of a call of it hold such code; any other function is judged where the caller has it. A function literal calls the
   * parameters of its declaration, which no operand of its own call is: they are taken to hold such code. */
  runsForeign(source: Known, given: (param: number) => boolean = () => true): boolean {
    const { foreign, params } = this.#foreignOf(source)
    return foreign || (source.literal === undefined ? [...params].some(given) : params.size > 0)
  }
  /** Whether a function value can be, or run, code the program does not show. */
  canRunForeign(value: TsirExpr, scope: Scope): boolean {
    return this.origins.of(value, scope).some((source) => source === "unknown" || this.runsForeign(source))
  }
  /** What a body runs with all it calls: the least answer that agrees with every call. A body is solved once, together with all that it
   * can reach and that has no answer yet, so functions that call each other need no order, and a chain of calls no stack. */
  #foreignOf(source: Known): Foreign {
    const known = this.#foreign.get(source.body)
    if (known !== undefined) return known
    interface Step {
      readonly by: Body
      readonly call: ProgramCall
      /** What the call hands over: a parameter of the caller's declaration, or what the function value can be. */
      readonly args: readonly (number | readonly Source[])[]
    }
    const steps: Step[] = []
    /** The calls that the answer of a body counts for. */
    const uses = new Map<Body, Step[]>()
    const reached = [source]
    for (const one of reached) {
      if (this.#foreign.has(one.body)) continue
      const { foreign, params, calls } = this.#runsOf(one)
      this.#foreign.set(one.body, { foreign, params: new Set(params) })
      for (const call of calls) {
        const args = call.args.map((arg) => this.#paramOf(arg, call.scope) ?? this.origins.of(arg, call.scope))
        const step = { by: one.body, call, args }
        steps.push(step)
        for (const next of [call.of, ...args.flatMap((arg) => (typeof arg === "number" ? [] : arg))]) {
          if (next === "unknown") continue
          reached.push(next)
          const known = uses.get(next.body)
          if (known === undefined) uses.set(next.body, [step])
          else known.push(step)
        }
      }
    }
    const canRun = (value: Source): boolean => value === "unknown" || this.runsForeign(value)
    for (let step = steps.pop(); step !== undefined; step = steps.pop()) {
      const caller = this.#foreign.get(step.by)!
      const callee = this.#foreign.get(step.call.of.body)!
      const before = caller.params.size + Number(caller.foreign)
      if (callee.foreign) caller.foreign = true
      const { literal } = step.call.of
      // A literal made in this call of the caller's declaration has the parameters the caller has.
      if (literal === "here") for (const i of [...callee.params]) caller.params.add(i)
      else if (literal === "elsewhere") caller.foreign ||= callee.params.size > 0
      else for (const i of [...callee.params]) {
        const arg = step.args[i]
        if (typeof arg === "number") caller.params.add(arg)
        else if (arg === undefined || arg.some(canRun)) caller.foreign = true
      }
      if (caller.params.size + Number(caller.foreign) > before) pushAll(steps, uses.get(step.by) ?? [])
    }
    return this.#foreign.get(source.body)!
  }
  /** The parameter of its declaration a function value is, whatever the body does. */
  #paramOf(value: TsirExpr, scope: Scope): number | undefined {
    return value.k === "var" ? this.#paramNamed(value.ref, scope) : undefined
  }
  #paramNamed(ref: string, scope: Scope): number | undefined {
    const decl = this.#decls.get(scope.owner)
    const i = decl === undefined || !("params" in decl) || scope.bindings.has(ref) ? -1 : decl.params.findIndex((p) => p.id === ref)
    return i < 0 ? undefined : i
  }

  /** What a body runs itself. */
  #runsOf({ body, scope }: Known): Runs {
    const known = this.#runs.get(body)
    if (known !== undefined) return known
    const params = new Set<number>()
    const calls: ProgramCall[] = []
    let foreign = false
    const from = (sources: readonly Source[], param: number | undefined, args: readonly TsirExpr[], at: SourceSpan): void => {
      if (param !== undefined) return void params.add(param)
      for (const source of sources) {
        if (source === "unknown") foreign = true
        else calls.push({ of: source, args, scope, at })
      }
    }
    // A function literal only makes a function or, of a generator, a computation: it is judged where it is called or handed over.
    const later = new Set<TsirExpr>()
    walkBody(body, {
      expr: (e) => {
        if (later.has(e)) return
        if (e.k === "lambda") walkBody(e.body, { expr: (inside) => void later.add(inside) })
        else if (e.k === "call") from(this.origins.ofName(e.callee, scope), this.#paramNamed(e.callee, scope), e.args, e.span)
        else if (e.k === "libCall" || e.k === "extCall") {
          if (this.handler(e) !== undefined) foreign = true
          for (const operand of this.applied(e).operands) from(this.origins.of(operand, scope), this.#paramOf(operand, scope), [], e.span)
        }
      },
    })
    const runs = { foreign, params, calls }
    this.#runs.set(body, runs)
    return runs
  }

  /** Whether a function of the program can still have, once it has answered, the function it is given at `i`: all it does with one it
   * does not keep is call it, or give it to code that does no more. Solved as {@link #foreignOf}. */
  keeps(decl: TsirFunction, i: number): boolean {
    const known = this.#keeps.get(decl)?.[i]
    if (known !== undefined) return known
    const reached: Handed[] = [{ to: decl, at: i }]
    const givers = new Map<TsirFunction, Handed[][]>()
    const keeping: Handed[] = []
    for (const one of reached) {
      const { to, at } = one
      const answers = this.#keeps.get(to) ?? []
      this.#keeps.set(to, answers)
      if (answers[at] !== undefined) continue
      const { kept, handed } = this.#usesOf(to)[at] ?? { kept: true, handed: [] }
      answers[at] = false
      if (kept) keeping.push(one)
      for (const next of handed) {
        // One that was solved before keeps its answer.
        if (this.#keeps.get(next.to)?.[next.at] === true) keeping.push(one)
        reached.push(next)
        const by = givers.get(next.to) ?? []
        givers.set(next.to, by)
        ;(by[next.at] ??= []).push(one)
      }
    }
    for (let one = keeping.pop(); one !== undefined; one = keeping.pop()) {
      const answers = this.#keeps.get(one.to)!
      if (answers[one.at] === true) continue
      answers[one.at] = true
      pushAll(keeping, givers.get(one.to)?.[one.at] ?? [])
    }
    return this.#keeps.get(decl)![i]!
  }

  /** What a function does itself with each of its parameters. */
  #usesOf(decl: TsirFunction): readonly ParamUse[] {
    const known = this.#uses.get(decl)
    if (known !== undefined) return known
    const uses = new Map(decl.params.map((param): [string, ParamUse] => [param.id, { kept: false, handed: [] }]))
    const judged = new Set<TsirExpr>()
    walkBody(decl.body, {
      expr: (e) => {
        if (e.k === "call") {
          const callee = this.#decls.get(e.callee)
          if (callee !== undefined && "params" in callee) e.args.forEach((arg, at) => {
            if (arg.k === "var" && uses.get(arg.ref)?.handed.push({ to: callee, at }) !== undefined) judged.add(arg)
          })
        } else if (e.k === "libCall" || e.k === "extCall") for (const operand of this.applied(e).operands) judged.add(operand)
        else if (e.k === "lambda") for (const id of e.captures) keep(uses.get(id))
      },
    })
    walkBody(decl.body, { expr: (e) => void (e.k === "var" && !judged.has(e) && keep(uses.get(e.ref))) })
    const all = decl.params.map((param) => uses.get(param.id)!)
    this.#uses.set(decl, all)
    return all
  }

  /** Every call of an async function of the program is the operand of an `await` (EL-COMP-011 §11). */
  awaited(e: Call): boolean {
    const callee = this.#decls.get(e.callee)
    return callee !== undefined && "body" in callee && callee.effects.async
  }

  /** How an object that `body` of a declaration built and bound to `local` gets out ({@link Reach.local}). */
  given(decl: Decl, local: string, body: Body): Given | undefined {
    return this.#reach.local(decl.id, local, body)
  }

  /** The constants whose object code outside the program can write, by id, with how it reaches it: by its name, if it can. */
  sharedConstants(): ReadonlyMap<string, string> {
    const shared = new Map<string, string>()
    for (const decl of this.#decls.values()) {
      if ("body" in decl || !this.writable(decl.type, true) || this.#frozen(decl.value)) continue
      const how = this.#byName.get(decl.id) ?? this.#reach.constant(decl.id)
      if (how !== undefined) shared.set(decl.id, how)
    }
    return shared
  }

  /** The classes that code outside the program can write. `called`: the program has a member of it to call. The construction runs what the
   * source shows, whatever is written, but where the build does not define class fields (`assigned`; EL-COMP-007 §9). */
  sharedClasses(): readonly (Omit<ProgramClass, "how" | "members"> & { readonly how: string; readonly called: boolean })[] {
    return this.#classes.flatMap(({ path, name, span, how, members, built, assigned }) => (how === undefined ? [] : [{ path, name, span, how, built, assigned, called: members.some((member) => member !== built) }]))
  }

  /** A literal under `Object.freeze`, and every object in it too. */
  #frozen(value: TsirExpr): boolean {
    if (!this.writable(value.type)) return true
    const write = writeCallOf(value)
    if (write === undefined || write.ref.owner !== "Object" || write.ref.member !== "freeze") return false
    const literal = write.operand
    if (literal?.k === "object") return literal.fields.every((field) => this.#frozen(field.value))
    return literal?.k === "array" && literal.items.every((item) => item.k === "item" && this.#frozen(item.value))
  }
}

/** Follows one declaration in the order JavaScript runs it. A function literal is followed where it is called, so the ways through a
 * declaration nest as deep as its literals are many: they are {@link Walk}s. */
class Reader {
  readonly #all: Analysis
  readonly #decl: Decl
  readonly #scope: Scope
  /** What each local can be, whatever the order. */
  readonly #env = new Map<string, Map<string, Root>>()
  /** The values of a name that the flow being followed has not met, while they are found out ({@link #bindAll}). */
  #newOf: ((id: string) => Roots) | undefined
  /** Where each value was got: read there, it is as it was. */
  readonly #births = new Map<string, State>()
  readonly #points = new Map<string, Point>()
  /** The points passed, in order. */
  readonly #passed: Point[] = []
  /** The function literals of the declaration, by body, with their parameters. */
  readonly #literals = new Map<Body, readonly TsirParam[]>()
  /** The states each body was followed from, and the points it passes. */
  readonly #followed = new Map<Body, { readonly from: Set<Point | null>; readonly passes: Set<Point>; open: boolean; again: boolean }>()
  readonly #reads: (Found & { readonly by: Body })[] = []
  #body: Body
  /** {@link #gotIn}, by literal. */
  readonly #gotInside = new Map<Body, ReadonlySet<string>>()
  /** The function literals whose answers are being looked for. */
  readonly #answering = new Set<Body>()
  /** The computation the `yield*` being followed runs at once. */
  #ranHere: TsirExpr | undefined

  constructor(all: Analysis, decl: Decl) {
    this.#all = all
    this.#decl = decl
    this.#body = bodyOf(decl)
    this.#scope = all.origins.scopeOf(decl)
  }

  run(): Summary {
    return walked(this.#summary())
  }
  *#summary(): Walk<Summary> {
    const body = bodyOf(this.#decl)
    this.#bindAll(body)
    if ("params" in this.#decl) for (const p of this.#decl.params) this.#births.set(p.id, START)
    if (isExpr(body)) {
      yield* this.#expr(body, START)
      yield* this.#answerLater(body)
    } else {
      yield* this.#stmts(body, START)
    }
    const found = new Map<string, Found>()
    for (const read of this.#reads.sort((a, b) => a.span.start - b.span.start || a.span.end - b.span.end)) {
      const { root, by } = read
      // What the body that built it hands over, the entry of that call says; what it answers, nobody has before it ends.
      if (root.home !== undefined && this.#given(root) !== "late" && (by === root.home || this.#given(root) === undefined)) continue
      if (!found.has(root.id)) found.set(root.id, read)
    }
    const answers = union(yield* this.#each(answersOf(body), (value) => this.#roots(value)))
    return { found: [...found.values()], answers: rootsOf([...answers.values()].filter((root) => root.home === undefined || this.#given(root) === "late")) }
  }

  /** What `walk` answers for each of `all`, one after the other. */
  *#each<T, U>(all: readonly T[], walk: (one: T) => Walk<U>): Walk<readonly U[]> {
    const answers: U[] = []
    for (const one of all) answers.push(yield* walk(one))
    return answers
  }

  #given(root: Root): Given | undefined {
    return this.#all.given(this.#decl, root.id, root.home!)
  }

  /* ---------------- what each name can be ---------------- */

  #bindAll(body: Body): void {
    const flows: { readonly id: string; readonly from: TsirExpr; readonly kept: boolean }[] = []
    const flow = (id: string | undefined, from: TsirExpr, kept: boolean): void => void (id !== undefined && flows.push({ id, from, kept }))
    const literals: Body[] = []
    walkBody(body, {
      expr: (e) => {
        if (e.k === "lambda") {
          literals.push(e.body)
          this.#literals.set(e.body, e.params)
          for (const p of e.params) if (this.#outsideWrites(p.type)) this.#env.set(p.id, rootsOf([{ id: p.id, label: `${parameter(p)} of the function literal` }]))
        } else if (e.k === "libCall" || e.k === "extCall") {
          const operand = writeCallOf(e)?.operand
          if (operand !== undefined && operand !== null) walkExpr(operand, { expr: (into) => void (into.k === "var" && e.args.forEach((arg) => arg !== operand && flow(into.ref, arg, true))) })
        }
      },
      stmt: (s) => {
        if (s.k === "let" && s.init !== null) flow(s.id, s.init, false)
        else if (s.k === "assign") flow(baseOfPlace(s.target), s.value, true)
        else if (s.k === "forOf") flow(s.binding, s.iterable, false)
        else if (s.k === "try" && s.catchBinding !== null) this.#env.set(s.catchBinding, rootsOf([{ id: s.catchBinding, label: `the caught value \`${idName(s.catchBinding)}\`` }]))
      },
    })
    if ("params" in this.#decl) this.#decl.params.forEach((p, i) => {
      if (this.#outsideWrites(p.type)) this.#env.set(p.id, rootsOf([{ id: p.id, label: i === 0 && this.#all.receivers.has(this.#decl.id) ? "the object `this`" : parameter(p), param: i }]))
    })
    // What the declaration builds and binds to a name is its own until it gives it away. A literal comes after the one it is in.
    for (const home of [body, ...literals]) {
      const own = (id: string, values: readonly TsirExpr[]): void => {
        if (!values.every((value) => this.#isNamed(value))) this.#env.set(id, rootsOf([{ id, label: `the local \`${idName(id)}\``, home }]))
      }
      walkBody(home, {
        stmt: (s) => {
          if (s.k === "let") own(s.id, this.#scope.bindings.get(s.id) ?? [])
          else if (s.k === "forOf") own(s.binding, [s.iterable])
        },
      })
    }
    // A name can take its values against the order of the statements (T-P6-536). Each flow is followed again when a name it reads has
    // more of them, and only with those: what an expression can be of several values is what it can be of each.
    const values = new Map([...this.#env].map(([id, roots]): [string, [string, Root][]] => [id, [...roots]]))
    const met = new Map(flows.map((one) => [one, new Map<string, number>()] as const))
    settleFacts<(typeof flows)[number], string>(flows, (one, reads) => {
      const before = met.get(one)!
      const read = new Map<string, number>()
      this.#newOf = (id) => {
        reads(id)
        const all = values.get(id) ?? []
        read.set(id, all.length)
        return new Map(all.slice(before.get(id)))
      }
      const roots = walked(this.#roots(one.from))
      for (const [id, count] of read) before.set(id, count)
      const known = this.#env.get(one.id) ?? new Map<string, Root>()
      const more = [...(one.kept ? kept(roots) : roots).entries()].filter(([key]) => !known.has(key))
      if (more.length === 0) return []
      // The values of a name are its own map: `#roots` can answer the one of another name.
      this.#env.set(one.id, known)
      const all = values.get(one.id)
      if (all === undefined) values.set(one.id, more)
      else pushAll(all, more)
      for (const [key, root] of more) known.set(key, root)
      return [one.id]
    })
    this.#newOf = undefined
  }

  /** Whether a parameter of this type is a value other code can write. What a given computation answers is assumed not to change
   * already (EL-COMP-013 §3). */
  #outsideWrites(type: TsirType): boolean {
    return this.#all.writable(type) && this.#all.origins.appliedAs(type) !== "computation"
  }

  /** Whether every object the value of `expr` is or is a part of has a root already: another name holds it, or code outside made it
   * ({@link #got}). Of any other value the name it is bound to is the root, so a form nobody thought of gets one too. */
  #isNamed(expr: TsirExpr): boolean {
    if (expr.k === "var" || expr.k === "yieldStar") return true
    if (expr.k === "call" && this.#all.origins.ofName(expr.callee, this.#scope).includes("unknown")) return true
    const shape = valueShape(expr)
    return !shape.allocates && shape.sources.every((source) => "of" in source && this.#isNamed(source.of))
  }

  /* ---------------- where a value comes from ---------------- */

  /** What the value of `expr` can be, be a part of, or hold, that a name outside can reach. */
  #roots(expr: TsirExpr): Walk<Roots> {
    return deeper(this.#rootsOf(expr))
  }
  *#rootsOf(expr: TsirExpr): Walk<Roots> {
    if (!this.#all.writable(expr.type)) return NONE
    if (expr.k === "var" && !expr.ref.startsWith("l:")) {
      const decl = this.#all.decl(expr.ref)
      return decl === undefined || "body" in decl ? NONE : rootsOf([{ id: decl.id, label: `the module constant \`${decl.name}\``, constant: true }])
    }
    if (expr.k === "call") return yield* this.#answeredBy(expr)
    const shape = valueShape(expr)
    // A copy of a list or a record of primitives (`{ ...o }`, `xs.slice()`) shares nothing with it.
    if (shape.allocates && !this.#all.holds(expr.type)) return NONE
    const parts: Roots[] = []
    for (const source of shape.sources) {
      if (source.k === "local" || source.k === "captured") parts.push(this.#newOf?.(source.local) ?? this.#env.get(source.local) ?? NONE)
      else if (source.k !== "opaque") parts.push(yield* this.#roots(source.of))
    }
    if (expr.k === "yieldStar") parts.push(this.#got(expr))
    if (expr.k === "libCall" || expr.k === "extCall") {
      if (builtinCallOf(expr) === undefined && this.#all.origins.appliedAs(expr.type) !== "computation") parts.push(this.#got(expr))
      // What a callback answers is in the result (`xs.map(f)`).
      for (const arg of expr.args) if (arg.type.k === "fn" && this.#all.writable(arg.type.result)) pushAll(parts, yield* this.#each(this.#all.origins.of(arg, this.#scope), (source) => this.#answersFrom(source, expr, [])))
    }
    return union(parts)
  }

  /** The value code outside answers at `expr`. */
  #got(expr: TsirExpr): Roots {
    const what = expr.k === "call" ? `the result of \`${idName(expr.callee)}\`` : expr.k === "yieldStar" ? "the value this `yield*` answers" : "the result of the library call"
    return rootsOf([{ id: placeOf(expr), label: `${what} (line ${expr.span.line})` }])
  }

  *#answeredBy(expr: Call): Walk<Roots> {
    const decl = this.#all.decl(expr.callee)
    if (decl !== undefined && "body" in decl) return yield* this.#answersOfDecl(decl, expr, expr.args)
    return union(yield* this.#each(this.#all.origins.ofName(expr.callee, this.#scope), (source) => this.#answersFrom(source, expr, expr.args)))
  }
  *#answersOfDecl(decl: Decl, at: TsirExpr, args: readonly TsirExpr[]): Walk<Roots> {
    const summary = this.#all.known(decl)
    // One that calls itself answers what it is handed, or what no one has looked at yet.
    if (summary === undefined) return union([this.#got(at), ...(yield* this.#each(args, (arg) => this.#roots(arg)))])
    const answers: Roots[] = []
    for (const root of summary.answers.values()) {
      const arg = root.param === undefined ? undefined : args[root.param]
      answers.push(root.constant === true ? rootsOf([root]) : arg === undefined ? this.#got(at) : yield* this.#roots(arg))
    }
    return union(answers)
  }
  /** The ids of the values that calls in the literal `body` answer ({@link #got}). */
  #gotIn(body: Body): ReadonlySet<string> {
    const known = this.#gotInside.get(body)
    if (known !== undefined) return known
    const inside = new Set<string>()
    walkBody(body, { expr: (e) => void inside.add(placeOf(e)) })
    this.#gotInside.set(body, inside)
    return inside
  }
  *#answersFrom(source: Source, at: TsirExpr, args: readonly TsirExpr[]): Walk<Roots> {
    if (source === "unknown") return this.#got(at)
    const given = yield* this.#each(args, (arg) => this.#roots(arg))
    if (source.scope.owner !== this.#scope.owner) return union([this.#got(at), ...given])
    if (this.#answering.has(source.body)) return NONE
    this.#answering.add(source.body)
    try {
      // What code outside answers in the literal is got anew at each call of it.
      const answers = union(yield* this.#each(answersOf(source.body), (value) => this.#roots(value)))
      const inside = this.#gotIn(source.body)
      // What the literal built, the caller has as what the call answers.
      const others = [...answers.values()].filter((root) => root.home !== source.body || this.#given(root) === "late")
      return union([...given, ...others.map((root) => (inside.has(root.id) ? this.#got(at) : rootsOf([root])))])
    } finally {
      this.#answering.delete(source.body)
    }
  }

  /* ---------------- what is read, and when ---------------- */

  *#read(expr: TsirExpr, state: State): Walk<void> {
    for (const root of (yield* this.#roots(expr)).values()) {
      if (root.constant === true) continue
      const births = root.kept === true ? undefined : this.#births.get(root.id)
      for (const point of state) if (point !== null && births?.has(point) !== true) this.#reads.push({ root, span: expr.span, after: point, by: this.#body })
    }
  }
  /** `expr` answers a value here. */
  #birth(expr: TsirExpr, state: State): State {
    this.#births.set(placeOf(expr), state)
    return state
  }

  #reach(at: SourceSpan, what: string): State {
    const key = `${at.start}:${at.end} ${what}`
    const point = this.#points.get(key) ?? { what, line: at.line }
    this.#points.set(key, point)
    this.#passed.push(point)
    return new Set([point])
  }
  /** Where a way that left the statements since `start` can be: any of them may have ended it. */
  #since(start: number, before: State): State {
    return join([before, new Set(this.#passed.slice(start))])
  }

  *#stmts(statements: readonly TsirStmt[], from: State): Walk<State> {
    let state = from
    for (const s of statements) if (state.size > 0) state = yield* this.#stmt(s, state)
    return state
  }

  /** A loop: what one turn passes is passed before the next one reads. */
  *#loop(from: State, turn: (from: State) => Walk<unknown>): Walk<State> {
    const start = this.#passed.length
    yield* turn(from)
    const again = this.#since(start, from)
    if (again.size > from.size) yield* turn(again)
    return again
  }

  /** One turn of a loop. */
  *#turn(s: Extract<TsirStmt, { readonly k: "forOf" | "loop" }>, from: State): Walk<void> {
    if (s.k === "forOf") {
      // Each turn asks the iterable for its next element.
      yield* this.#read(s.iterable, from)
      yield* this.#stmts(s.body, from)
      return
    }
    const testedFirst = s.kind !== "doWhile"
    const tested = s.cond === null || !testedFirst ? from : yield* this.#expr(s.cond, from)
    yield* this.#stmts(s.body, tested)
    // What the turn passed before a `continue` is passed when the loop is followed again.
    const next = yield* this.#stmts(s.update, tested)
    if (!testedFirst && s.cond !== null) yield* this.#expr(s.cond, next)
  }

  *#stmt(s: TsirStmt, state: State): Walk<State> {
    switch (s.k) {
      case "let": {
        const after = s.init === null ? state : yield* this.#expr(s.init, state, true)
        this.#births.set(s.id, after)
        return after
      }
      case "assign": {
        let after = state
        for (const index of placeExprs(s.target)) after = yield* this.#expr(index, after)
        return yield* this.#expr(s.value, after, true)
      }
      case "expr":
        return yield* this.#expr(s.expr, state)
      case "if": {
        const after = yield* this.#expr(s.cond, state)
        return join([yield* this.#stmts(s.then, after), yield* this.#stmts(s.else, after)])
      }
      case "switch": {
        const after = yield* this.#expr(s.scrutinee, state)
        const start = this.#passed.length
        for (const one of s.cases) yield* this.#stmts(one.body, after)
        yield* this.#stmts(s.default ?? [], after)
        // A `break` leaves from inside.
        return this.#since(start, after)
      }
      case "forOf": {
        const after = yield* this.#expr(s.iterable, state)
        this.#births.set(s.binding, after)
        return yield* this.#loop(after, (from) => this.#turn(s, from))
      }
      case "loop":
        return yield* this.#loop(yield* this.#stmts(s.init, state), (from) => this.#turn(s, from))
      case "return":
        if (s.value !== null) {
          yield* this.#expr(s.value, state)
          yield* this.#answerLater(s.value)
        }
        return NOWHERE
      case "throw":
        yield* this.#expr(s.value, state)
        yield* this.#answerLater(s.value)
        return NOWHERE
      case "break":
      case "continue":
        return NOWHERE
      case "try": {
        const start = this.#passed.length
        const done = yield* this.#stmts(s.body, state)
        const caught = this.#since(start, state)
        if (s.catchBinding !== null) this.#births.set(s.catchBinding, caught)
        const handled = s.handler === null ? NOWHERE : yield* this.#stmts(s.handler, caught)
        if (s.finalizer === null) return join([done, handled])
        const ended = yield* this.#stmts(s.finalizer, this.#since(start, state))
        return done.size + handled.size === 0 ? NOWHERE : ended
      }
      case "genBlock":
        // The body is run by whoever runs the computation, once the declaration has answered it.
        yield* this.#stmts(s.body, this.#reach(this.#decl.span, "the computation was made, which code outside runs when it wants"))
        return NOWHERE
    }
  }

  /** What an async function answers is read when its promise is awaited, in a later job. */
  *#answerLater(value: TsirExpr): Walk<void> {
    if (this.#body === bodyOf(this.#decl) && "effects" in this.#decl && this.#decl.effects.async) yield* this.#later(value, "its promise was settled, whose value is read in a later job")
  }
  /** `value` is read at any later time, by code that then finds it as it is. */
  *#later(value: TsirExpr, what: string): Walk<void> {
    const start = this.#passed.length
    yield* this.#read(value, this.#reach(value.span, what))
    this.#passed.splice(start)
  }

  /** Evaluates `expr` from `state`. `named`: a function value it answers is only bound to a name, and judged where the name is used. */
  #expr(expr: TsirExpr, state: State, named = false): Walk<State> {
    return deeper(this.#pass(expr, state, named))
  }
  *#pass(expr: TsirExpr, state: State, named: boolean): Walk<State> {
    switch (expr.k) {
      case "lambda":
        if (!named) yield* this.#hold(expr)
        return state
      case "var":
        if (this.#all.origins.appliedAs(expr.type) !== "function") yield* this.#read(expr, state)
        else if (!named) yield* this.#hold(expr)
        return state
      case "logic":
      case "cond": {
        const [first, ...rest] = exprParts(expr) as readonly TsirExpr[]
        const after = yield* this.#expr(first!, state, named)
        return join([...(expr.k === "logic" ? [after] : []), ...(yield* this.#each(rest, (part) => this.#expr(part, after, named)))])
      }
      case "assumeCast":
        return yield* this.#expr(expr.arg, state, named)
      case "eq":
        return yield* this.#operands([expr.l, expr.r].filter((side) => side.k !== "var"), state)
      case "typeTest":
        // Which object a name holds is nothing another name can change; its tag is.
        return expr.arg.k === "var" && expr.op !== "tagEq" ? state : yield* this.#expr(expr.arg, state)
      case "call":
        return yield* this.#call(expr, state)
      case "libCall":
      case "extCall":
        return yield* this.#libraryCall(expr, state)
      case "yieldStar":
        this.#ranHere = expr.arg
        yield* this.#operands([expr.arg], state)
        return this.#birth(expr, this.#reach(expr.span, "a `yield*`, which runs code the program does not show"))
      default:
        return yield* this.#operands(exprParts(expr) as readonly TsirExpr[], state)
    }
  }

  /** Evaluates operands one after the other. What was evaluated before code outside ran is read after it, by what takes them. */
  *#operands(operands: readonly TsirExpr[], state: State): Walk<State> {
    let after = state
    for (const [i, operand] of operands.entries()) {
      const start = this.#passed.length
      after = yield* this.#expr(operand, after)
      if (this.#passed.length > start) for (const earlier of operands.slice(0, i)) yield* this.#read(earlier, after)
    }
    return after
  }

  *#call(expr: Call, state: State): Walk<State> {
    const name = idName(expr.callee)
    const callee = this.#all.decl(expr.callee)
    // A function literal that a function of the program only calls runs during this call.
    const during = callee !== undefined && "params" in callee ? expr.args.filter((arg, i) => arg.k === "lambda" && !this.#all.keeps(callee, i)) : []
    let after = yield* this.#operands(expr.args.filter((arg) => !during.includes(arg)), state)
    const sources = this.#all.origins.ofName(expr.callee, this.#scope)
    if (this.#all.awaited(expr)) after = this.#reach(expr.span, "an `await`, during which any other code can run")
    else if (sources.includes("unknown")) {
      after = this.#reach(expr.span, `\`${name}\`, whose body the program does not show, has run`)
    } else after = yield* this.#runAll(sources, after, expr, `\`${name}\` has run code the program does not show`)
    const literals = during.flatMap((arg) => this.#all.origins.of(arg, this.#scope))
    return this.#birth(expr, yield* this.#loop(after, (from) => this.#runAll(literals, from, expr, `\`${name}\` has run code the program does not show`)))
  }

  *#libraryCall(expr: LibraryCall, state: State): Walk<State> {
    const { by, operands: called } = this.#all.applied(expr)
    const operands = [...(expr.receiver === undefined || expr.receiver === null ? [] : [expr.receiver]), ...expr.args].filter((operand) => !called.includes(operand))
    const ranHere = this.#ranHere === expr
    let after = yield* this.#operands(operands, state)
    // A computation holds its operands until it is run.
    if (!ranHere && this.#all.origins.appliedAs(expr.type) === "computation") for (const operand of operands) yield* this.#later(operand, "the computation that holds it was made, which can be run at any later time")
    const handler = this.#all.handler(expr)
    const unshown = called.some((operand) => this.#all.origins.of(operand, this.#scope).includes("unknown"))
    const foreign = handler !== undefined ? `the handler of the port operation \`${handler}\` has run` : unshown ? `${by} has called a function whose body the program does not show` : undefined
    const start = this.#passed.length
    if (foreign !== undefined) {
      after = join([after, this.#reach(expr.span, foreign)])
    }
    const sources = called.flatMap((operand) => this.#all.origins.of(operand, this.#scope))
    after = yield* this.#loop(after, (from) => this.#runAll(sources, from, expr, `${by} has called a function that runs code the program does not show`))
    // The member reads its operands again for each call it makes.
    if (this.#passed.length > start) for (const operand of operands) yield* this.#read(operand, after)
    return this.#birth(expr, after)
  }

  /** Runs function values of the program: a literal of this declaration where it is called, any other as one step. */
  *#runAll(sources: readonly Source[], state: State, at: Call | LibraryCall, foreign: string): Walk<State> {
    return sources.length === 0 ? state : join(yield* this.#each(sources, (source) => this.#runOne(source, state, at, foreign)))
  }
  *#runOne(source: Source, state: State, at: Call | LibraryCall, foreign: string): Walk<State> {
    if (source === "unknown") return state
    if (source.scope.owner === this.#scope.owner && source.body !== bodyOf(this.#decl)) {
      // A place in the literal is passed at each call of it: the next call is another one.
      const start = this.#passed.length
      yield* this.#follow(source.body, state)
      return this.#passed.length > start ? this.#reach(at.span, foreign) : state
    }
    const hands = (i: number): boolean => at.k !== "call" || at.args[i] === undefined || this.#all.origins.appliedAs(at.args[i].type) !== "function" || this.#all.canRunForeign(at.args[i], this.#scope)
    return this.#all.runsForeign(source, hands) ? this.#reach(at.span, foreign) : state
  }

  /** Runs a function literal of this declaration from `state`. */
  *#follow(body: Body, state: State): Walk<State> {
    const known = this.#followed.get(body) ?? { from: new Set<Point | null>(), passes: new Set<Point>(), open: false, again: false }
    this.#followed.set(body, known)
    // One that calls itself runs again what it passes later.
    if (known.open) known.again = true
    const fresh = [...state].some((point) => !known.from.has(point))
    for (const point of state) known.from.add(point)
    // A literal is handed its parameters when it is called.
    for (const p of this.#literals.get(body) ?? []) this.#births.set(p.id, known.from)
    if (fresh && !known.open) {
      const [outer, start] = [this.#body, this.#passed.length]
      this.#body = body
      known.open = true
      for (let before = -1; before < known.from.size + known.passes.size; ) {
        before = known.from.size + known.passes.size
        known.again = false
        if (isExpr(body)) yield* this.#expr(body, new Set(known.from))
        else yield* this.#stmts(body, new Set(known.from))
        for (const point of this.#passed.splice(start)) known.passes.add(point)
        if (!known.again) break
      }
      known.open = false
      this.#body = outer
    }
    pushAll(this.#passed, [...known.passes])
    return join([state, known.passes])
  }

  /** A function value is stored, answered or handed over: it is called later, or by code outside. */
  *#hold(value: TsirExpr): Walk<void> {
    for (const source of this.#all.origins.of(value, this.#scope)) {
      if (source === "unknown" || source.scope.owner !== this.#scope.owner) continue
      const start = this.#passed.length
      yield* this.#follow(source.body, this.#reach(value.span, "the function was made, which other code can call at any later time"))
      this.#passed.splice(start)
    }
  }
}

/** A pattern has a name that no program can write. */
const parameter = (p: TsirParam): string => (p.name.endsWith("'") ? "the parameter that a pattern takes apart" : `the parameter \`${p.name}\``)

/** Where a function, or an object, can stand although the type does not show it. */
export type BelievedPlaces = readonly SourceSpan[]

/** What such a declaration rests on: the exports that it reads, itself or through others, where their objects go to code that is not followed, and
 * where the program may build code out of a text. */
export interface GivenExports {
  readonly members: readonly string[]
  readonly places: BelievedPlaces
  readonly builds: BelievedPlaces
}

/** Code of the program that the model does not carry and that can write an object it gets (T-P6-441). */
export interface UnverifiedWriter {
  /** The names the report refuses it by; none for a statement of the module. */
  readonly names: readonly string[]
  readonly file: string
  readonly line: number
}

export interface UnverifiedWriters {
  readonly writers: readonly UnverifiedWriter[]
  readonly whole: boolean
  /** The functions of packages each constant or class is handed to where such code names it, by `file:name`, in words. */
  readonly handedTo?: ReadonlyMap<string, readonly string[]>
}
