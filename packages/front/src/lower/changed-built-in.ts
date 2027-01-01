import { idName } from "@ts-lean/tsir"
import type { Assumption, DeclId, SourceSpan, TsirConst, TsirFunction, TsirProgram } from "@ts-lean/tsir"
import { GLOBAL_OWNER } from "@ts-lean/tsir/builtins"
import { resolveOrigin } from "../origin.ts"
import { spanOf } from "../span.ts"
import { SyntaxKind, certain } from "../tsapi.ts"
import type { Node, SourceFile } from "../tsapi.ts"
import { ANY_PROTOTYPE, GLOBAL, GLOBAL_OBJECTS, MEMBERS, NAMESPACES, SOME, Source, answered, fileOf, isAccess, isClass, mayBeLibrary, once, prototypeRef, variablesOf, view } from "./built-in-source.ts"
import type { BuiltInChange, ChangeInputs, Named } from "./built-in-source.ts"
import { listOfPlaces, placeInFile } from "../foreign-writes.ts"
import { canNameLacked, insteadOf, lackedAt, lackedWithName } from "./node-lacks.ts"
import { ANY_INDEX, unshownWrites } from "./built-in-unshown.ts"
import type { UnshownWrite } from "./built-in-unshown.ts"
import { Changes } from "./built-in-writes.ts"
import type { HandedOut, Writes } from "./built-in-writes.ts"
import { children, isAssignmentTarget, isCalled, isDeclaredName, isFunctionLike, outermost, same, spanWithin, strip, textOf } from "./syntax-shape.ts"

export type { BuiltInChange, ChangeInputs } from "./built-in-source.ts"

/** Built-ins that the project itself changes (T-P6-490, EL-COMP-007 §10).
 *
 * `Math.abs = f` in any file of the project, in code that runs or in code that nobody seems to call, and every declaration that uses
 * `Math.abs` is refused: a theorem about it would be about the original. The first realm assumption, "builtins unmodified", is left for
 * what the source does not show.
 *
 * `built-in-writes.ts` gives the one fact of the whole project, which members can be changed. {@link usersOf} finds who uses one: by
 * its name, by a key nobody knows, or by syntax and other built-ins, which read some members without naming them ({@link READ_UNNAMED}). */

/** The members that the language, or a built-in that is called, reads without a name in the source: `for (const x of xs)` reads
 * `Array.prototype[Symbol.iterator]`, `String(xs)` the `join` of a list, `s.replace(r, t)` the `exec` of an expression. Every symbol and
 * every index is one too. `changed-built-in.test.ts` watches Node read them. */
export const READ_UNNAMED: ReadonlySet<string> = new Set([
  ...["next", "return", "throw", "done", "value"], // iteration
  ...["toString", "valueOf", "toLocaleString", "toJSON", "toISOString", "join"], // conversion
  ...["constructor", "prototype", "name", "message", "cause", "length", "then", "resolve", "get", "set", "has", "add", "keys", "size"],
  ...["exec", "flags", "global", "ignoreCase", "multiline", "dotAll", "unicode", "unicodeSets", "sticky", "hasIndices", "lastIndex", "index", "input", "groups", "indices", "source", "raw"], // expressions
  ...["enumerable", "configurable", "writable"], // descriptors
])
const isIndex = (member: string): boolean => member === ANY_INDEX || /^\d+$/.test(member)
const isReadUnnamed = ({ owner, member }: Pick<BuiltInChange, "owner" | "member">): boolean => owner !== GLOBAL_OWNER && !NAMESPACES.has(owner) && (member === undefined || member.startsWith("@@") || READ_UNNAMED.has(member) || isIndex(member))

/** What a function of a package that was read can run: the unnamed reads and the members of the library, and none of the project's own. A function on
 * the list of `adapters/effect.ts` that reads another member by its name would make this wrong; `Record.keys` and `Record.size` of effect do not. */
const NAMES_OF_LIBRARY: ReadonlySet<string> = new Set([...MEMBERS].map((member) => member.split(" ")[2]!))
const isOfLibrary = (change: BuiltInChange): boolean => change.member === undefined || isReadUnnamed(change) || NAMES_OF_LIBRARY.has(change.member)

/** What every object has, or every function: a member put there is found on the others. */
const isShared = (owner: string): boolean => owner === "Object" || owner === "Function" || owner === SOME

function spelled({ owner, side, member }: BuiltInChange): string {
  const object = owner === SOME ? "some built-in object" : side === "instance" ? `${owner}.prototype` : owner
  if (member === undefined) return `any member of \`${object}\``
  if (owner === GLOBAL_OWNER) return `\`${member}\``
  if (member.startsWith("@@")) return `\`${object}[Symbol.${member.slice(2)}]\``
  return owner === SOME ? `\`${member}\` of some built-in object` : `\`${object}.${member}\``
}

/** A place that uses a built-in, and how the message says it. */
interface Use {
  readonly at: number
  readonly what: string
}
export interface ChangedUse {
  readonly decl: string
  readonly message: string
  /** Where it stands, of a declaration that the program no longer holds. */
  readonly span?: SourceSpan
}
interface RefusedPlace {
  readonly decl: string
  readonly span: SourceSpan
}

type Declaration = TsirFunction | TsirConst
/** Of a name that the checker failed on: it can stand for anything. */
const ANY = "any"
interface Found {
  readonly decl: Declaration
  readonly what: string
}
const assumptionOf = ({ decl, what }: Found, name: string): Assumption => ({ id: `a:realm.1.${idName(decl.id as DeclId)}.${name}`, k: "realm", span: decl.span, note: `${decl.id} ${what} (spec 007 §10)` })
/** The one entry of a program for its writes whose target the source does not show (T-P6-574). The places are in its text and not in the id, so
 * that a line which moves changes no id. A declaration that rests on it has a short entry of its own, `a:realm.1.<name>.unshown`: what it uses. */
const UNSHOWN = "a:realm.1.unshown"
/** What a node uses, said for the message, if it does. */
type Judge = (node: Node, line: number) => string | undefined

interface Range {
  readonly start: number
  readonly end: number
}
/** A node, and where it stands in its file. */
interface Placed {
  readonly node: Node
  readonly order: number
}
/** A constant or an enum. `order`: its place among all of the project. `name`: that it is known by, if it is a value that others can hold. */
interface Unit extends Placed {
  readonly name: Node | undefined
}
interface Places {
  readonly declarations: readonly { readonly decl: Declaration; readonly file: SourceFile; readonly ranges: readonly Range[] }[]
  readonly statements: ReadonlyMap<SourceFile, readonly Node[]>
  readonly units: ReadonlyMap<SourceFile, readonly Unit[]>
  readonly all: readonly Unit[]
}
/** The nodes of a file by what decides whether they use a member: its name; the member of a key or of a package's code, which nobody knows; the
 * syntax that reads some members unnamed. */
interface Reads {
  readonly named: ReadonlyMap<string, readonly Placed[]>
  readonly keyed: readonly Placed[]
  readonly unnamed: readonly Placed[]
}

/** Of a list that is sorted by `of`, the index of the first one from `value` on. */
function firstFrom<T>(list: readonly T[], value: number, of: (each: T) => number): number {
  let [low, high] = [0, list.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (of(list[middle]!) < value) low = middle + 1
    else high = middle
  }
  return low
}
/** Lists of places of one source as one, each place once. */
function inOrder<T extends Placed>(...lists: readonly (readonly T[])[]): readonly T[] {
  const [one = [], ...others] = lists.filter((list) => list.length > 0)
  return others.length === 0 ? one : [...new Map([one, ...others].flat().map((each) => [each.order, each])).values()].sort((a, b) => a.order - b.order)
}

class Users {
  readonly #source: Source
  readonly #changes: readonly BuiltInChange[]
  readonly #unnamed = new Map<Node, boolean>()
  readonly #ofPackage = new Map<Node, boolean>()
  readonly #namesRead = new Map<Node, string | undefined>()
  readonly #places = new Map<TsirProgram, Places>()
  readonly #classes = new Map<SourceFile, readonly Node[]>()
  readonly #reads = new Map<SourceFile, Reads>()
  readonly #owners = new Map<SourceFile, { readonly of: ReadonlyMap<string, readonly Placed[]>; readonly unanswered: readonly Placed[] }>()
  #filesByPath: ReadonlyMap<string, SourceFile> | undefined

  constructor(source: Source, changes: readonly BuiltInChange[]) {
    this.#source = source
    // The first write of a member stands for all.
    this.#changes = [...new Map(changes.toReversed().map((c) => [`${c.owner} ${c.side} ${c.member}`, c])).values()].reverse()
  }

  /** The declarations of the program that use a changed member. */
  of(program: TsirProgram): readonly ChangedUse[] {
    return this.#where(program, (node, line) => {
      const change = this.#changeAt(node, this.#changes)
      return change === undefined ? undefined : `uses ${spelled(change)} in line ${line}, and ${change.from === undefined ? "" : `${change.from.file}:${change.from.line} hands it on, so `}${change.at.file}:${change.at.line} changes it`
    }).map(({ decl, what }) => ({ decl: decl.id, message: `${decl.name} ${what}` }))
  }
  /** The declarations that use a built-in which Node 22 does not have (`node-lacks.ts`), also one that is only read. One that is `refused` already is told this too:
   * what its first reason asks for (`(x) => Math.f16round(x)` for a built-in that is a value) would be refused again. */
  ofLacking(program: TsirProgram, refused: readonly RefusedPlace[]): readonly ChangedUse[] {
    if (!this.#source.inputs.sourceFiles.some(canNameLacked)) return []
    const nodesOf = (file: SourceFile): readonly Node[] => (canNameLacked(file) ? this.#source.nodesOf(file) : [])
    const judge: Judge = (node, line) => {
      const path = this.#lackedBy(node)
      return path === undefined ? undefined : `uses \`${path.replace(/\.@@(\w+)$/, "[Symbol.$1]")}\` in line ${line}. Instead, ${insteadOf(path)}`
    }
    const inRefused = refused.flatMap(({ decl, span }) => {
      const file = this.#files().get(span.file)
      if (file === undefined) return []
      for (const node of nodesOf(file)) {
        const at = node.getStart(file)
        if (!spanWithin({ file: span.file, start: at, end: node.end }, span)) continue
        const what = judge(node, file.getLineAndCharacterOfPosition(at).line + 1)
        if (what !== undefined) return [{ decl, span, message: `${idName(decl as DeclId)} ${what}` }]
      }
      return []
    })
    return [...this.#where(program, judge, nodesOf).map(({ decl, what }) => ({ decl: decl.id, message: `${decl.name} ${what}` })), ...inRefused]
  }
  #lackedBy(node: Node): string | undefined {
    const name = answered(() => this.#nameRead(node), undefined) ?? (node.kind === SyntaxKind.Identifier ? textOf(node) : undefined)
    const [first] = name === undefined ? [] : lackedWithName(name)
    if (first === undefined) return undefined
    return answered(() => this.#declarationsOfRead(node, name!).map((declaration) => lackedAt(declaration, name!)).find((path) => path !== undefined), first)
  }
  /** What declares the member that `node` reads, or the global that it names. */
  #declarationsOfRead(node: Node, name: string): readonly Node[] {
    const { adapter } = this.#source
    if (node.kind === SyntaxKind.Identifier) return this.#isLibraryName(node) ? this.#source.declarationsOf(node) : []
    const named = node.kind === SyntaxKind.PropertyAccessExpression ? this.#source.declarationsOf(view(node).name!) : []
    if (named.length > 0) return named
    const type = this.#source.typeAt(isIn(node) ? view(node).right! : isAccess(node) ? view(node).expression! : (node.parent as Node))
    return (type === undefined ? [] : this.#source.partsOf(type)).flatMap((part) => {
      const member = certain(() => adapter.propertyNamed(certain(() => adapter.baseConstraint(part)) ?? part, name))
      return member === undefined ? [] : certain(() => adapter.declarationsOf(member))
    })
  }
  #changeAt(node: Node, changes: readonly BuiltInChange[]): BuiltInChange | undefined {
    return answered(() => (this.#isOfPackage(node) ? changes[0] : changes.find((c) => this.#uses(node, c))), changes[0])
  }
  /** Does `node` run what stands on a built-in in place of a changed member? A constant is handed to a function of a package only where its code was
   * read (`readFunctionAt`), and such code reads members of the library. */
  runsChanged(node: Node): boolean {
    return answered(() => this.#changes.some((c) => (this.#isOfPackage(node) ? isOfLibrary(c) : this.#uses(node, c))), true)
  }
  /** One entry for the program, in each module that has a declaration which rests on it, and one for each of those: they use what a write changes if
   * it reaches a built-in, or are `stateful`. The places that reach most come first. */
  ofUnshown(program: TsirProgram, { changes, inherited, runs, keys }: Unshown, stateful: readonly Declaration[]): readonly Assumption[] {
    const { repoRoot } = this.#source.inputs
    const found = new Map<Declaration, string>()
    const reach = new Map<string, { readonly at: SourceSpan; readonly by: Set<Declaration> }>()
    // (Every use is one of a member that nobody knows: those of the others say more.)
    for (const [member, of] of [...Map.groupBy(changes, (change) => change.member)].toSorted(([a], [b]) => Number(a === undefined) - Number(b === undefined))) {
      const uses = this.#where(program, (node, line) => {
        const change = this.#changeAt(node, [ANY_PROTOTYPE, GLOBAL].flatMap((part) => of.find(({ owner }) => owner === part.owner) ?? []))
        return change === undefined ? undefined : `uses ${member === undefined ? "a built-in" : spelled(change)} in line ${line}`
      }, this.#thatCanUse(member))
      for (const { decl, what } of uses) if (!found.has(decl)) found.set(decl, what)
      for (const { at } of of) {
        const { by } = once(reach, placeInFile(at), () => ({ at, by: new Set(runs.has(placeInFile(at)) ? stateful : []) }))
        for (const { decl } of uses) by.add(decl)
      }
    }
    for (const decl of stateful) if (!found.has(decl)) found.set(decl, "holds or reads module state")
    const bases = new Map<string, Set<Declaration>>()
    for (const of of Map.groupBy(inherited, (change) => change.member).values()) {
      const uses = this.#where(program, (node, line) => (answered(() => this.#isInherited(node, of[0]!), true) ? `can read a member of \`${of[0]!.owner}\` in line ${line}` : undefined), this.#thatCanUse(of[0]!.member))
      for (const { decl, what } of uses) {
        if (!found.has(decl)) found.set(decl, what)
        for (const { at } of of) once(bases, placeInFile(at), () => new Set()).add(decl)
      }
    }
    // (A declaration that rests on a place of its own is named with it.)
    const files = this.#files()
    const holds = ({ id, span }: Declaration, at: SourceSpan): boolean => span.file === at.file && this.#rangesOf(id, files.get(at.file)!, span).some(({ start, end }) => start <= at.start && at.start < end)
    const own = (at: SourceSpan, by: ReadonlySet<Declaration>): string => [...by].filter((decl) => holds(decl, at)).map(({ id }) => `in \`${idName(id)}\`, `)[0] ?? ""
    const places = [...reach].filter(([, { by }]) => by.size > 0).toSorted(([, a], [, b]) => b.by.size - a.by.size).map(([place, { at, by }]) => `${place} (${own(at, by)}reaches ${by.size})`)
    const at = inFileOrder(keys.map((node) => ({ name: textOf(node) ?? "", at: spanOf(node, fileOf(node), repoRoot) })))
    const numbers = at.length === 0 ? "" : `Only the type says that these keys are numbers, and \`Number(…)\` around one would show it: ${listOfPlaces(at.map(({ name, at }) => `\`${name}\` (${placeInFile(at)})`))}. `
    const targets = `the source does not show which object, or which member of it, some places write to, and it is assumed to be none of the library (a key can also be \`constructor\` or \`__proto__\`) (spec 007 §10). ${numbers}The places, with the number of declarations that use what each could change: ${places.join("; ")}`
    const inheriting = `some places write to a built-in object that goes where the source does not show it, and it is assumed that no object which the program reads inherits from it (spec 007 §10). The places, with the number of declarations that could read what each writes: ${[...bases].map(([place, by]) => `${place} (reaches ${by.size})`).join("; ")}`
    const note = [...(places.length > 0 || bases.size === 0 ? [targets] : []), ...(bases.size > 0 ? [inheriting] : [])].join(". And ")
    const modules = [...new Set([...found.keys()].map(({ span }) => span.file))]
    return [
      ...modules.map((file): Assumption => ({ id: UNSHOWN, k: "realm", span: { file, start: 0, end: 0, line: 1, column: 1 }, note })),
      ...[...found].map(([decl, what]) => assumptionOf({ decl, what: `${what}, which a place in ${UNSHOWN} could change` }, "unshown")),
    ]
  }
  /** Those that name a constructor which a package was given, or a member of it. */
  ofHandedOut(program: TsirProgram, { owner, to, at }: HandedOut): readonly Assumption[] {
    const names = (node: Node): boolean => (isAccess(node) && this.#source.builtinOf(node)?.owner === owner) || (node.kind === SyntaxKind.Identifier && textOf(node) === owner && this.#isLibraryName(node))
    return this.#where(program, (node, line) => (answered(() => names(node), true) ? `uses \`${owner}\` in line ${line}, and ${at.file}:${at.line} hands it to the package \`${to}\`` : undefined), this.#thatName(owner)).map(({ decl, what }) => assumptionOf({ decl, what: `${what}, which is assumed not to change it` }, `${owner}.${to}`))
  }

  #files(): ReadonlyMap<string, SourceFile> {
    return (this.#filesByPath ??= new Map(this.#source.inputs.sourceFiles.map((file) => [spanOf(file, file, this.#source.inputs.repoRoot).file, file])))
  }
  /** What every question about `program` needs, read once. */
  #placesOf(program: TsirProgram): Places {
    return once(this.#places, program, () => {
      const files = this.#files()
      const declarations = program.modules.flatMap((module) => [...module.functions, ...module.constants]).flatMap((decl) => {
        const file = files.get(decl.span.file)
        return file === undefined ? [] : [{ decl, file, ranges: this.#rangesOf(decl.id, file, decl.span) }]
      })
      const starts = Map.groupBy(declarations, ({ file }) => file)
      const statements = new Map([...files.values()].map((file) => {
        const sorted = (starts.get(file) ?? []).map(({ decl }) => decl.span.start).sort((a, b) => a - b)
        const begins = (s: Node): boolean => (sorted[firstFrom(sorted, s.pos, (start) => start)] ?? s.end) < s.end
        return [file, children(file).filter((s) => isClass(s) || s.kind === SyntaxKind.VariableStatement || s.kind === SyntaxKind.EnumDeclaration || begins(s))] as const
      }))
      const units = new Map<SourceFile, Unit[]>()
      const all: Unit[] = []
      for (const file of files.values()) for (const node of children(file).flatMap((s) => (s.kind === SyntaxKind.EnumDeclaration ? [s] : variablesOf(s)))) {
        const { name, initializer } = view(node)
        const unit = { node, order: all.length, name: name?.kind !== SyntaxKind.Identifier || (initializer !== undefined && isFunctionLike(strip(initializer))) ? undefined : name }
        all.push(unit)
        once(units, file, () => []).push(unit)
      }
      return { declarations, statements, units, all }
    })
  }

  /** The first use in each declaration that has one, by what `judge` says of a node. `among`: the nodes of a file that it can say something of, in the
   * order of the source; the others are not asked. */
  #where(program: TsirProgram, judge: Judge, among = (file: SourceFile): readonly Node[] => this.#source.nodesOf(file)): readonly Found[] {
    const places = this.#placesOf(program)
    const uses = new Map([...places.statements].map(([file, statements]) => [file, this.#usesIn(file, statements, among(file), judge)]))
    this.#throughConstants(uses, places)
    // The first of the list, and not of the source, says what a declaration uses.
    const sorted = new Map([...uses].map(([file, list]) => [file, list.map((use, order) => ({ ...use, order })).sort((a, b) => a.at - b.at)]))
    const firstIn = (file: SourceFile, { start, end }: Range): Use | undefined => {
      const list = sorted.get(file)!
      let first: (typeof list)[number] | undefined
      for (let i = firstFrom(list, start, ({ at }) => at); i < list.length && list[i]!.at < end; i++) if (first === undefined || list[i]!.order < first.order) first = list[i]
      return first
    }
    return places.declarations.flatMap(({ decl, file, ranges }) => {
      for (const range of ranges) {
        const use = firstIn(file, range)
        if (use !== undefined) return [{ decl, what: use.what }]
      }
      return []
    })
  }

  /** The uses in `statements`: those that a declaration of the program begins in, or whose value or class another one can hold. */
  #usesIn(file: SourceFile, statements: readonly Node[], nodes: readonly Node[], judge: Judge): Use[] {
    let next = 0
    return nodes.flatMap((node) => {
      // Both are in the order of the source.
      while (next < statements.length && statements[next]!.end <= node.pos) next++
      if (next === statements.length || node.pos < statements[next]!.pos || node.end > statements[next]!.end) return []
      const at = node.getStart(file)
      const what = judge(node, file.getLineAndCharacterOfPosition(at).line + 1)
      return what === undefined ? [] : [{ at, what }]
    })
  }

  /** A constant or an enum that uses one is that value wherever it is named, also where the model holds the value itself.
   *
   * The constants are taken in the order of the source, again from the start until none is left, since the first use of one decides what is said of it.
   * Each is taken once and adds its own names only. */
  #throughConstants(uses: ReadonlyMap<SourceFile, Use[]>, { units, all }: Places): void {
    const first = new Map<Unit, Use>()
    // The constants to take, the next one last. Its number: the round, and its place in the source.
    const waiting: number[] = []
    let taken = -1
    const note = (file: SourceFile, use: Use): void => {
      const own = units.get(file) ?? []
      const unit = own[firstFrom(own, use.at + 1, ({ node }) => node.pos) - 1]
      if (unit === undefined || use.at >= unit.node.end || first.has(unit)) return
      first.set(unit, use)
      if (unit.name === undefined) return
      const round = Math.max(0, Math.floor(taken / all.length))
      const number = round * all.length + unit.order
      const turn = number > taken ? number : number + all.length
      waiting.splice(firstFrom(waiting, -turn, (each) => -each), 0, turn)
    }
    for (const [file, found] of uses) for (const use of found) note(file, use)

    const { names } = this.#source
    // What is still to be added: every name, for a constant that the checker lost, and the names that it lost, which can stand for every constant.
    let { all: everyName, unanswered } = names
    for (let turn = waiting.pop(); turn !== undefined; turn = waiting.pop()) {
      taken = turn
      const unit = all[turn % all.length]!
      const name = unit.name!
      const symbol = answered<number | typeof ANY | undefined>(() => this.#source.symbolOf(name), ANY)
      if (symbol === undefined) continue
      const named = symbol === ANY ? everyName : inOrder(names.of.get(symbol) ?? [], unanswered)
      if (symbol === ANY) everyName = []
      unanswered = []
      const what = `uses \`${textOf(name)}\`, which ${first.get(unit)!.what}`
      for (const { file, node } of named) {
        // (The name in the declaration itself is one of them. It says nothing new, like every use but the first of a declaration.)
        const use = { at: node.getStart(file), what }
        uses.get(file)!.push(use)
        note(file, use)
      }
    }
  }

  /** The code of a declaration. A constructor runs the initializers of the fields, and one that nobody wrote stands for the whole class.
   * (That of a class which extends one of the program is not extracted, TSL-E121.) */
  #rangesOf(id: string, file: SourceFile, span: SourceSpan): readonly Range[] {
    if (!id.endsWith(".constructor")) return [span]
    const of = once(this.#classes, file, () => this.#source.nodesOf(file).filter(isClass)).findLast((node) => node.getStart(file) <= span.start && span.end <= node.end)
    if (of === undefined) return [span]
    const members = children(of)
    const fields = members.filter((member) => member.kind === SyntaxKind.PropertyDeclaration).map((field) => ({ start: field.getStart(file), end: field.end }))
    return members.some((member) => member.kind === SyntaxKind.Constructor) ? [span, ...fields] : fields
  }

  /** The nodes of a file that can use `member` of an object that nobody knows: those that have the name, and those that read a member without naming it. */
  #thatCanUse(member: string | undefined): (file: SourceFile) => readonly Node[] {
    return (file) => {
      if (member === undefined || member === ANY_INDEX) return this.#source.nodesOf(file)
      const { named, keyed, unnamed } = this.#readsOf(file)
      return inOrder(named.get(member) ?? [], keyed, isReadUnnamed({ ...ANY_PROTOTYPE, member }) ? unnamed : []).map(({ node }) => node)
    }
  }
  #readsOf(file: SourceFile): Reads {
    return once(this.#reads, file, () => {
      const [named, keyed, unnamed] = [new Map<string, Placed[]>(), [] as Placed[], [] as Placed[]]
      for (const [order, node] of this.#source.nodesOf(file).entries()) {
        const names = answered(() => (this.#isOfPackage(node) || isKeyedRead(node) ? undefined : [this.#nameRead(node), node.kind === SyntaxKind.Identifier ? textOf(node) : undefined]), undefined)
        // (Of these the member decides nothing, or the checker gave no answer.)
        if (names === undefined) keyed.push({ node, order })
        else for (const name of new Set(names)) if (name !== undefined) once(named, name, () => []).push({ node, order })
        if (answered(() => this.#isUnnamedRead(node), true)) unnamed.push({ node, order })
      }
      return { named, keyed, unnamed }
    })
  }
  /** The nodes of a file that can name a constructor of the library, or a member of it. */
  #thatName(owner: string): (file: SourceFile) => readonly Node[] {
    return (file) => {
      const { of, unanswered } = once(this.#owners, file, () => {
        const [of, unanswered] = [new Map<string, Placed[]>(), [] as Placed[]]
        for (const [order, node] of this.#source.nodesOf(file).entries()) {
          const name = node.kind === SyntaxKind.Identifier ? textOf(node) : isAccess(node) ? answered<string | null | undefined>(() => this.#source.builtinOf(node)?.owner, null) : undefined
          if (name === null) unanswered.push({ node, order })
          else if (name !== undefined) once(of, name, () => []).push({ node, order })
        }
        return { of, unanswered }
      })
      return inOrder(of.get(owner) ?? [], unanswered).map(({ node }) => node)
    }
  }

  #uses(node: Node, change: BuiltInChange): boolean {
    const name = this.#nameRead(node)
    return (name !== undefined && this.#isMember(node, name, change)) || this.#isGlobal(node, change) || this.#isKeyed(node, change) || (change.base === "shown" && this.#isInherited(node, change)) || (isReadUnnamed(change) && this.#isUnnamedRead(node))
  }

  #isUnnamedRead(node: Node): boolean {
    return once(this.#unnamed, node, () => this.#readsUnnamed(node))
  }

  /** The member that `node` reads or stores by a written name: an access, an element of a pattern, `"m" in o`. */
  #nameRead(node: Node): string | undefined {
    return once(this.#namesRead, node, () => this.#readName(node))
  }
  #readName(node: Node): string | undefined {
    if (isAccess(node)) return this.#source.memberOf(node)
    if (node.kind === SyntaxKind.BindingElement && node.parent?.kind === SyntaxKind.ObjectBindingPattern) return this.#source.nameOf(view(node).propertyName ?? view(node).name)
    if ((node.kind === SyntaxKind.PropertyAssignment || node.kind === SyntaxKind.ShorthandPropertyAssignment) && isAssignmentTarget(node.parent as Node)) return this.#source.nameOf(view(node).name)
    return isIn(node) ? this.#source.valueOf(view(node).left) : undefined
  }

  #isMember(node: Node, name: string, change: BuiltInChange): boolean {
    if (change.owner === GLOBAL_OWNER) return (change.member === undefined || change.member === name) && isAccess(node) && GLOBAL_OBJECTS.has(textOf(strip(view(node).expression!)) ?? "")
    if (change.member !== undefined && change.member !== name && !(change.member === ANY_INDEX && isIndex(name))) return false
    if (this.#isOwnLength(node)) return false
    const ref = isAccess(node) ? this.#source.builtinOf(node) : undefined
    // Of a member that is no built-in for all anybody knows, the name decides: one of a type parameter, or of an interface that a text has too.
    if (ref === undefined) return change.member !== undefined || isShared(change.owner) || MEMBERS.has(`${change.owner} ${change.side} ${name}`) || (change.side === "instance" && isIndex(name)) || (!(change.side === "static" && NAMESPACES.has(change.owner) && change.base === undefined) && this.#mayBeMissing(node))
    if (change.side === "static") return ref.owner === change.owner && ref.placement !== "instance"
    return ref.owner === change.owner || isShared(change.owner) || isShared(ref.owner) || (ref.family !== undefined && ref.family === prototypeRef(change.owner)?.family)
  }

  /** A list and a text have a length of their own. */
  #isOwnLength(node: Node): boolean {
    if (!isAccess(node) || this.#source.memberOf(node) !== "length") return false
    const parts = this.#source.prototypesOf(view(node).expression!)
    return parts.length > 0 && parts.every(({ owner }) => owner === "Array" || owner === "String")
  }
  /** The object need not have the member itself, and then its prototype is asked. */
  #mayBeMissing(node: Node): boolean {
    if (!isAccess(node)) return true
    const type = this.#source.typeAt(node)
    return type === undefined || this.#source.partsOf(type).some((part) => this.#source.adapter.typeFacts(part).has("undefined"))
  }

  /** A name of the library whose value is changed, or a constructor any member of which is. */
  #isGlobal(node: Node, change: BuiltInChange): boolean {
    if (node.kind !== SyntaxKind.Identifier || change.side !== "static") return false
    const text = textOf(node) ?? ""
    return (change.owner === GLOBAL_OWNER ? change.member === undefined || change.member === text : change.member === undefined && change.owner === text) && this.#isLibraryName(node)
  }
  #isLibraryName(node: Node): boolean {
    return mayBeLibrary(textOf(node) ?? "") && (!isDeclaredName(node) || node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment) && this.#source.isDeclaredByLibrary(node)
  }

  /** Whatever the type says, the object can be one that inherits from a changed built-in object: `Object.create(Math)` has the type `any`. */
  #isInherited(node: Node, change: BuiltInChange): boolean {
    const name = this.#nameRead(node)
    if (name !== undefined) return change.member === undefined && !(isAccess(node) && this.#source.builtinOf(node) !== undefined)
    return this.#keyOf(node, change) !== undefined
  }
  /** The key of a read, where nobody knows it and it can be the changed member. */
  #keyOf(node: Node, { member }: BuiltInChange): Node | undefined {
    if (!isKeyedRead(node) || node.kind === SyntaxKind.ForInStatement) return undefined
    const key = isIn(node) ? view(node).left! : view(node).argumentExpression!
    if (this.#source.valueOf(key) !== undefined) return undefined
    const type = this.#source.typeAt(key)
    return type !== undefined && this.#source.adapter.typeFacts(type).has("numberLike") && member !== undefined && !isIndex(member) ? undefined : key
  }

  /** A member under a key that nobody knows can be any, and one under a number any index. */
  #isKeyed(node: Node, change: BuiltInChange): boolean {
    if (change.owner === GLOBAL_OWNER) return false
    if (!isKeyedRead(node)) return false
    if (node.kind === SyntaxKind.ForInStatement) return change.side === "instance"
    if (this.#keyOf(node, change) === undefined) return false
    const of = isIn(node) ? view(node).right! : view(node).expression!
    const base = this.#source.typeAt(of)
    // An object with a written type of its keys is no list, no map and no text.
    if (change.side === "instance") return isShared(change.owner) || base === undefined || this.#source.prototypesOf(of).some((part) => part.owner !== SOME) || certain(() => this.#source.adapter.indexInfos(base)).length === 0
    return base === undefined || this.#source.adapter.typeFacts(base).has("any") || this.#source.valueAt(of).objects.some((part) => part.owner === change.owner)
  }

  /** Syntax or a call that can read a member it does not name: everything but the arithmetic of primitives, the reading of a field and the
   * call of a function of the program. */
  #readsUnnamed(node: Node): boolean {
    switch (node.kind) {
      case SyntaxKind.ForOfStatement:
      case SyntaxKind.SpreadElement:
      case SyntaxKind.ArrayBindingPattern:
      case SyntaxKind.AwaitExpression:
      case SyntaxKind.AsyncKeyword:
      case SyntaxKind.YieldExpression:
      case SyntaxKind.TaggedTemplateExpression:
        return true
      case SyntaxKind.ArrayLiteralExpression:
        return isAssignmentTarget(node)
      case SyntaxKind.TemplateSpan:
      case SyntaxKind.ComputedPropertyName:
        return !this.#source.isPrimitive(view(node).expression!)
      case SyntaxKind.PrefixUnaryExpression:
        return !this.#source.isPrimitive(view(node).operand!)
      case SyntaxKind.BinaryExpression: {
        const op = view(node).operatorToken!.kind
        return !CONVERTS_NOTHING.has(op) && !(this.#source.isPrimitive(view(node).left!) && this.#source.isPrimitive(view(node).right!))
      }
      case SyntaxKind.Identifier:
        // Of `Math.abs` the access decides.
        return !(node.parent !== undefined && isAccess(node.parent) && same(view(node.parent).expression, node)) && this.#isLibraryName(node) && !this.#getsPrimitives(node)
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression: {
        if (this.#isOwnLength(node)) return false
        const ref = this.#source.builtinOf(node)
        return ref === undefined ? isCalled(node) && !this.#isMemberOfProgram(node) : ref.placement === "instance" || !this.#getsPrimitives(node)
      }
      default:
        return false
    }
  }
  /** `Math.abs(x)`: a function of the library called with primitives, on no value. */
  #getsPrimitives(callee: Node): boolean {
    return isCalled(callee) && view(outermost(callee).parent as Node).arguments!.every((arg) => arg.kind !== SyntaxKind.SpreadElement && this.#source.isPrimitive(arg))
  }
  #isMemberOfProgram(access: Node): boolean {
    const declared = this.#source.declarationsOf(view(access).name ?? view(access).argumentExpression!)
    return declared.length > 0 && declared.every((d) => this.#source.isOfProject(d))
  }

  /** A function of a package calls built-ins that nobody lists. */
  #isOfPackage(node: Node): boolean {
    return once(this.#ofPackage, node, () => this.#asksPackage(node))
  }
  #asksPackage(node: Node): boolean {
    const isImported = node.kind === SyntaxKind.Identifier && !isDeclaredName(node) && this.#source.isImported(node)
    if (!isImported && (node.kind !== SyntaxKind.PropertyAccessExpression || !isCalled(node))) return false
    return resolveOrigin(this.#source.adapter, this.#source.inputs.program, node)?.k === "package"
  }
}

/** It reads a member under a key, which can be one that nobody knows. */
const isKeyedRead = (node: Node): boolean => node.kind === SyntaxKind.ForInStatement || node.kind === SyntaxKind.ElementAccessExpression || isIn(node)
const isIn = (node: Node): boolean => node.kind === SyntaxKind.BinaryExpression && view(node).operatorToken!.kind === SyntaxKind.InKeyword
/** The operators that take their operands as they are. (`in` converts its key, which {@link Users} judges as a key.) */
const CONVERTS_NOTHING: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.InKeyword, SyntaxKind.CommaToken, SyntaxKind.EqualsToken,
  SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.AmpersandAmpersandEqualsToken, SyntaxKind.BarBarEqualsToken, SyntaxKind.QuestionQuestionEqualsToken,
])

/** The writes that are not shown to reach no built-in, as changes that are assumed not to be. */
export interface Unshown extends Pick<Writes, "changes" | "receiving" | "loading"> {
  /** The writes that are shown to reach a built-in object from which something can inherit out of sight. */
  readonly inherited: readonly BuiltInChange[]
  readonly keys: readonly Node[]
  /** The places of `receiving` and `loading`. */
  readonly runs: ReadonlySet<string>
}

/** What the source of the project does to built-ins, in the order of its files. */
export function builtInWrites(inputs: ChangeInputs): Writes & { readonly unshown: Unshown } {
  const source = Source.of(inputs)
  const { changes, handedOut, receiving, loading } = new Changes(source).all()
  const placeOf = (at: SourceSpan): string => `${at.file} ${at.start}`
  const spanAt = (node: Node): SourceSpan => spanOf(node, fileOf(node), inputs.repoRoot)
  const seen = new Set(changes.map(({ at }) => placeOf(at)))
  const unshown = unshownWrites(source, receiving.length > 0, (at) => seen.has(placeOf(spanAt(at))))
  const running = unshown.filter(runsCode).map(({ at }) => at)
  // (It can be an object of Node as well, and no list here has their members. None of them is an index.)
  const loads = unshown.filter(({ member }) => member === undefined || !(isIndex(member) || member === "length")).map(({ at }) => at)
  return {
    changes: inFileOrder(changes), handedOut: inFileOrder(handedOut), receiving, loading,
    unshown: { inherited: inFileOrder(changes.filter(({ base }) => base === "maybe")), changes: inFileOrder(unshown.flatMap((write) => changesOf(write, spanAt(write.at)))), receiving: running, loading: loads, runs: new Set([...running, ...loads].map((node) => placeInFile(spanAt(node)))), keys: unshown.flatMap(({ key }) => key ?? []) },
  }
}
/** It can be a member of any object, and a name of the global one. */
const changesOf = ({ member }: UnshownWrite, at: SourceSpan): readonly BuiltInChange[] => [{ ...ANY_PROTOTYPE, member, at }, ...(member === undefined || GLOBAL_OBJECTS.has(member) || mayBeLibrary(member) ? [{ ...GLOBAL, member, at }] : [])]
/** The language, or a call by the name, runs what is put there on an object that has it from the library. */
const runsCode = ({ member, takesCode }: UnshownWrite): boolean => takesCode && (member === undefined || member.startsWith("@@") || NAMES_OF_LIBRARY.has(member))
const inFileOrder = <T extends { readonly at: SourceSpan }>(places: readonly T[]): readonly T[] => places.toSorted((a, b) => (a.at.file < b.at.file ? -1 : a.at.file > b.at.file ? 1 : a.at.start - b.at.start))

/** The declarations of the program whose code uses one of the built-ins that `changes` lists, and what each uses. */
export const usersOf = (program: TsirProgram, inputs: ChangeInputs, changes: readonly BuiltInChange[]): readonly ChangedUse[] => (changes.length === 0 ? [] : new Users(Source.of(inputs), changes).of(program))

/** Does a node run what one of `changes` puts there? */
export function runsOneOf(inputs: ChangeInputs, changes: readonly BuiltInChange[]): (node: Node) => boolean {
  const users = new Users(Source.of(inputs), changes)
  return (node) => users.runsChanged(node)
}

/** What the declarations of the program take for granted: of the constructors that the project hands to a package, and of the writes whose target the
 * source does not show. `holdsState`: those that hold or read module state which code on a built-in object could write. */
export function builtInAssumptions(program: TsirProgram, inputs: ChangeInputs, { handedOut, unshown }: ReturnType<typeof builtInWrites>, holdsState: ReadonlySet<string>): readonly Assumption[] {
  const users = new Users(Source.of(inputs), unshown.changes)
  const stateful = program.modules.flatMap((module) => [...module.functions, ...module.constants]).filter((decl) => holdsState.has(decl.id))
  return [...handedOut.flatMap((one) => users.ofHandedOut(program, one)), ...users.ofUnshown(program, unshown, stateful)]
}

/** The declarations whose code uses a built-in that Node 22 does not have. */
export const usersOfLacking = (program: TsirProgram, inputs: ChangeInputs, refused: readonly RefusedPlace[]): readonly ChangedUse[] => new Users(Source.of(inputs), []).ofLacking(program, refused)
