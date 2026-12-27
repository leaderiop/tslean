/** T-P6-301: what the ES library's declarations only claim of a call. Each function of the first part answers `false` in Node, where
 * a test decided by the declared type says `true`; each of the second part is typed by a fact. */
class Box { readonly a: number; constructor(a: number) { this.a = a } }
type A = { readonly k: "a"; readonly n: number }
type AB = A | { readonly k: "b"; readonly s: string }
interface Stored { readonly v: number | undefined }
interface Added { readonly v: number | undefined; readonly z: number }
interface AddedOptional { readonly v: number | undefined; readonly o?: number }
interface Same { readonly v: number; readonly z: number }
interface AddedPresent { readonly v: number | undefined; readonly o: number }
interface Sized { readonly size: number }
interface Beside { readonly j: number | undefined }
interface Opt { readonly k?: number | undefined }
interface Exact { readonly k?: number }
const isNumber = (x: number | string): x is number => true
const isNum = (x: number): boolean => typeof x === "number"
const down = -1 as const
const inferred = (x: number | string) => typeof x === "number"
const renamed = inferred
function declared(x: number | string) { return typeof x === "number" }

// ---- A claim JavaScript does not keep ----
// `Array.from` of an object with a `length`: an element the object does not have is `undefined`.
export function fromLength(): boolean { return Array.from<number>({ length: 1 }).every((x) => typeof x === "number") }
export function fromContext(n: number): boolean { const xs: number[] = Array.from({ length: n }); return xs.every((x) => typeof x === "number") }
export function fromSome(): boolean { return Array.from({ length: 2, 0: "a" }).every((x) => typeof x === "string") }
export function fromSpread(): boolean { return Array.from({ length: 2, ...{ 0: "a" } }).every((x) => typeof x === "string") }
export function fromNullable(): boolean { return Array.from<number | null>({ length: 1 }).every((x) => x === null || typeof x === "number") }
export function fromNamedObject(): boolean { const o = { length: 1 }; return Array.from<number>(o).every((x) => typeof x === "number") }
export function fromEither(n: number, x: string | { readonly length: number; readonly k: number } = { length: 1, k: 0 }): boolean { return Array.from<string>(x).every((y) => typeof y === "string") }
export function fromHuge(): boolean { return Array.from({ length: 1000000, 0: "a" }).slice(0, 2).every((x) => typeof x === "string") }
function copied<T>(n: number): T[] { return Array.from({ length: n }) }
export function fromGeneric(): boolean { return copied<number>(1).every((x) => typeof x === "number") }
export function mapTyped(): boolean { return Array.from({ length: 1 }, (x: number) => typeof x === "number").every((b) => b) }
export function mapWritten(): boolean { return Array.from<number, boolean>({ length: 1 }, (x) => typeof x === "number").every((b) => b) }
export function mapNamed(): boolean { return Array.from({ length: 1 }, isNum).every((b) => b) }
export function mapText(): boolean { return Array.from({ length: 1 }, (x: string, i) => typeof x === "string" && i === 0).every((b) => b) }
export function mapRest(): boolean { return Array.from({ length: 1 }, (...xs: number[]) => xs.every((x) => typeof x === "number")).every((b) => b) }
export function mapBlock(): boolean { return Array.from({ length: 1 }, (x: number) => { if (typeof x === "number") return true; return false }).every((b) => b) }
// `Object.values` and `Object.entries`: the values of every key, of `length` too.
export function valuesLength(): boolean { return Object.values<boolean>({ length: 1 }).every((x) => typeof x === "boolean") }
export function valuesBeside(): boolean { return Object.values<string>({ length: 1, 0: "a" }).every((x) => typeof x === "string") }
export function entriesLength(): boolean { return Object.entries<boolean>({ length: 1 }).every(([, x]) => typeof x === "boolean") }
export function valuesUndefined(): boolean { const o: { readonly length: number; readonly a?: number | undefined } = { length: 1, a: undefined }; return Object.values<number>(o).every((x) => typeof x === "number") }
// `flat`: the declared result counts a negative depth past the end of its table.
export function flatNegative(): boolean { const [x] = [[[1]]].flat(-1); return typeof x === "number" || typeof x?.[0] === "number" }
export function flatNamed(): boolean { const [x] = [[[1]]].flat(down); return typeof x === "number" || typeof x?.[0] === "number" }
// An absent depth and `undefined` are the depth 1, whatever the declared result counts.
export function flatMaybe(n: number, d?: 2): boolean { return [[[n]]].flat(d).every((x) => typeof x === "number") }
export function flatUndefined(n: number, d: 2 | undefined = undefined): boolean { return [[[n]]].flat(d).every((x) => typeof x === "number") }
export function flatEither(n: number, d?: 2 | 3): boolean { return [[[n]]].flat(d).every((x) => typeof x === "number") }
export function flatBranch(n: number): boolean { return [[[n]]].flat(n > 1 ? 2 : undefined).every((x) => typeof x === "number") }
export function flatField(n: number, o: { readonly d?: 2 } = {}): boolean { return [[[n]]].flat(o.d).every((x) => typeof x === "number") }
export function flatWritten(n: number): boolean { return [[[n]]].flat<number[][][], 2>(undefined).every((x) => typeof x === "number") }
export function flatAsserted(n: number): boolean { return [[[n]]].flat<number[][][], 2>(undefined!).every((x) => typeof x === "number") }
export function flatLeftOut(n: number): boolean { return [[[n]]].flat<number[][][], 2>().every((x) => typeof x === "number") }
export function flatChained(n: number, xs: number[][][] | undefined = [[[n]]]): boolean { return xs?.flat<number[][][], 2>().every((x) => typeof x === "number") ?? true }
// A predicate that claims what is not so, where no form checks it.
export function lastClaimed(): boolean { const xs: readonly (number | string)[] = ["a"]; const x = xs.findLast((y): y is number => true); return x === undefined || typeof x === "number" }
export function lastNamed(): boolean { const xs: readonly (number | string)[] = ["a"]; const x = xs.findLast(isNumber); return x === undefined || typeof x === "number" }
export function lastWrapped(): boolean { const xs: readonly (number | string)[] = ["a"]; const x = xs.findLast((y) => isNumber(y)); return x === undefined || typeof x === "number" }
export function lastField(): boolean { const xs: readonly Stored[] = [{ v: undefined }]; const x = xs.findLast((y): y is Same => true); return x === undefined || typeof x.v === "number" }
export function lastVariant(): boolean { const xs: readonly AB[] = [{ k: "b", s: "" }]; const x = xs.findLast((y): y is A => true); return x === undefined || x.k === "a" }
export function lastReassigned(): boolean { let p = (y: number | string) => typeof y === "number"; p = isNumber; const xs: readonly (number | string)[] = ["a"]; const x = xs.findLast(p); return x === undefined || typeof x === "number" }
export function lastParameter(n: number, p: (y: number | string) => y is number = isNumber): boolean { const xs: readonly (number | string)[] = ["a"]; const x = xs.findLast(p); return x === undefined || typeof x === "number" }
export function findWithList(): boolean { const xs: readonly (number | string)[] = ["a"]; const x = xs.find((y, i, all): y is number => i < all.length); return x === undefined || typeof x === "number" }
export function filterWithList(): boolean { const xs: readonly (number | string)[] = ["a"]; return xs.filter((y, i, all): y is number => i < all.length).every((x) => typeof x === "number") }
// What a replacer of a text is called with: the match, its position, the whole text.
export function replacePosition(): boolean { return "a".replace("a", (m: string, at: string) => (typeof at === "string" ? "y" : "n")) === "y" }
export function replaceAllPosition(): boolean { return "a".replaceAll("a", (m: string, at: string) => (typeof at === "string" ? "y" : "n")) === "y" }
export function replaceMatch(): boolean { return "a".replace("a", (m: number | string, at: number, all: number) => (typeof all === "number" ? "y" : "n")) === "y" }
export function replaceFourth(): boolean { return "a".replace("a", (m: string, at: number, all: string, more: string) => (typeof more === "string" ? "y" : "n")) === "y" }
export function replaceRest(): boolean { return "a".replace("a", (...xs: string[]) => (xs.every((x) => typeof x === "string") ? "y" : "n")) === "y" }
export function replaceEnum(n: number, x: "a" | "b" = "a"): boolean { return "a".replace(x, (m: string, at: string) => (typeof at === "string" ? "y" : "n")) === "y" }
export function replaceAllEnum(n: number, x: "a" | "b" = "a"): boolean { return "a".replaceAll(x, (m: string, at: string) => (typeof at === "string" ? "y" : "n")) === "y" }
function searched<S extends string>(x: S): boolean { return "a".replace(x, (m: string, at: string) => (typeof at === "string" ? "y" : "n")) === "y" }
export function replaceGeneric(x: "a" | "b" = "a"): boolean { return searched<"a" | "b">(x) }
// A regular expression, where the function is not one the form takes: its captures are not known.
export function replaceExpression(): boolean { return "a".replace(/a/, (m: string, at: boolean) => (typeof at === "boolean" ? "y" : "n")) === "y" }
export function replaceAllExpression(): boolean { return "a".replaceAll(/a/g, (m: string, at: boolean) => (typeof at === "boolean" ? "y" : "n")) === "y" }
export function replaceExpressionRest(): boolean { return "a".replace(/a/, (...xs: string[]) => (xs.every((x) => typeof x === "string") ? "y" : "n")) === "y" }
export function replaceExpressionThird(): boolean { return "a".replace(/a/, (m: string, at: unknown, all: number | undefined) => (typeof all === "string" ? "n" : "y")) === "y" }
// The replacer of `JSON.stringify`: the whole value, then each value inside what it answers.
export function stringifyList(): boolean { return JSON.stringify([1], (k: string, v: number) => (typeof v === "number" ? v : 0)) === "[1]" }
export function stringifyRecord(): boolean { return JSON.stringify({ a: 1 }, (k: string, v: number) => (typeof v === "number" ? v : 0)) === '{"a":1}' }
export function stringifyAnswer(): boolean { return JSON.stringify(1, (k: string, v: number): readonly boolean[] => (k !== "" && typeof v !== "number" ? [] : [true])) !== "[[]]" }
// `Object.assign`: the last object that has the key gives the value.
export function assignUndefined(): boolean { const o: Opt = { k: undefined }; return typeof Object.assign({ k: 1 }, o).k === "number" }

// ---- A claim nothing guarantees ----
export function noFlatFraction(xs: readonly (readonly number[])[]): number { return xs.flat(1.5).length }
export function noFlatDeep(xs: readonly (readonly number[])[]): number { return xs.flat(22).length }
export function noFlatMaybeZero(xs: readonly (readonly number[])[], d?: 0): number { return xs.flat(d).length }
export function noFlatLeftOutZero(xs: number[][]): number { return xs.flat<number[][], 0>().length }
export function noFlatTuple(p: [number[][], number[][]]): number { return p.flat<[number[][], number[][]], 2>().length }
export function noFlatMaybeDeep(xs: readonly (readonly number[])[], d?: 1 | 22): number { return xs.flat(d).length }
// The type of a parameter says the depth, and a caller may claim it (`f(xs, d as 1)`): T-P6-407.
export function noFlatMaybeOne(xs: readonly (readonly number[])[], d?: 1): readonly number[] { return xs.flat(d) }
export function noFlatMaybeEither(xs: readonly (readonly number[])[], d?: 1 | 2): readonly number[] { return xs.flat(d) }
export function noFlatDefaulted(xs: readonly (readonly (readonly number[])[])[], d: 2 = 2): readonly number[] { return xs.flat(d) }
export function noFlatTested(xs: readonly (readonly (readonly number[])[])[], d?: 2): readonly number[] { return d === undefined ? [] : xs.flat(d) }
export function noEnumPart(b: boolean): string { return JSON.stringify(b ? "a" : "c", (k: string, v: "a" | "b") => v) }
export function noEnumText(s: string): string { return JSON.stringify(s, (k: string, v: "a" | "b") => v) }
export function noUnionList(x: number | string[]): string { return JSON.stringify(x, (k: string, v: number | string[]) => v) }
export function noNull(x: number | null): string { return JSON.stringify(x, (k: string, v: number) => v) }
export function noTupleRead(x: readonly [number, string]): string { return JSON.stringify(x, (k: string, v: number) => v) }
export function noKeyed(x: Readonly<Record<string, number>>): string { return JSON.stringify(x, (k: string, v: Readonly<Record<string, number>>) => Object.keys(v).length) }
export function noInstance(x: number): string { return JSON.stringify(new Box(x), (k: string, v: number) => v) }
export function noKindUnion(x: number | string): string { return JSON.stringify(x, (k: string, v: number) => v) }
export function noEnum(x: "a" | "b"): string { return JSON.stringify(x, (k: string, v: number) => v) }
export function noOptionalReplacer(f?: (k: string, v: number) => number): string { return JSON.stringify([1], f) }
export function noFindOptional(xs: readonly Stored[]): boolean { return xs.findLast((x): x is { readonly v: number; readonly o: number } => true) === undefined }
export function noFindFromUnion(xs: readonly AB[]): boolean { return xs.findLast((x): x is { readonly k: "a"; readonly n: number } => x.k === "a") === undefined }
export function noFromLess(): boolean { return Array.from({ length: 3, 0: "a", 1: "b" }).every((x) => typeof x === "string") }
export function noFromHole(): boolean { return Array.from({ length: 2, 0: "a", 2: "b" }).every((x) => typeof x === "string") }
export function noFromFraction(): boolean { return Array.from({ length: 1.5, 0: "a" }).every((x) => typeof x === "string") }
export function noFromNullMaybe(n: number): boolean { return Array.from({ length: n }, (x: number | null) => x === null).every((b) => b) }
export function noList(xs: readonly number[]): string { return JSON.stringify(xs, (k: string, v: readonly number[]) => v.length) }
export function noNullText(x: number | null): string { return JSON.stringify(x, (k: string, v: string | null) => v) }
export function noAssignBeside(): number { const o: Opt = { k: undefined }; const t: Beside = { j: undefined }; return Object.assign({ ...t, k: 1 }, o).k }
export function noLastEvery(xs: readonly (readonly (number | string)[])[]): boolean { return xs.findLast((x) => x.every(isNumber)) === undefined }
export function noFindPresent(xs: readonly AddedOptional[]): boolean { return xs.findLast((x): x is AddedPresent => true) === undefined }
export function noFindOneField(xs: readonly Added[]): boolean { return xs.findLast((x): x is Same => true) === undefined }
export function noFindMap(xs: readonly Sized[]): boolean { return xs.findLast((x): x is ReadonlyMap<string, number> => true) === undefined }

// ---- Refused for another reason ----
export function otherSearch(s: string, x: RegExp): string { return s.replace(x, (m: string, at: unknown) => m) }
export function otherMatch(s: string): string { return s.replace(/a/, (m: string | number, at: unknown) => (typeof m === "string" && typeof at === "number" ? m : "n")) }
export function otherType(m: ReadonlyMap<string, number>): number { return Array.from(m.values()).length }

// ---- A claim that is a fact ----
export function okUndefined(n: number): boolean { return Array.from<number | undefined>({ length: n }).every((x) => typeof x === "number") }
export function okAbsent(n: number): readonly undefined[] { return Array.from<undefined>({ length: n }) }
export function okUnknown(n: number): number { return Array.from({ length: n }).length }
export function okNoParameter(n: number): readonly number[] { return Array.from({ length: n }, () => 0) }
export function okUnread(n: number): readonly number[] { return Array.from<number, number>({ length: n }, (_, i) => i) }
export function okUnreadBlock(n: number): readonly number[] { return Array.from({ length: n }, (_: string, i: number) => { const j = i + 1; return j }) }
export function okAbsentParameter(n: number): readonly number[] { return Array.from({ length: n }, (_: undefined, i) => i) }
export function okMaybeParameter(n: number): readonly boolean[] { return Array.from({ length: n }, (x: number | undefined) => typeof x === "number") }
export function okDefault(n: number): readonly boolean[] { return Array.from({ length: n }, (x: number = 5) => typeof x === "number") }
export function okAllGiven(): boolean { return Array.from({ length: 2, 0: "a", 1: "b" }).every((x) => typeof x === "string") }
export function okNoneAsked(): number { return Array.from<number>({ length: 0 }).length }
export function okAllGivenMapped(): readonly string[] { return Array.from({ length: 1, 0: "a" }, (x) => x) }
export function okList(xs: readonly number[]): boolean { return Array.from(xs).every((x) => typeof x === "number") }
export function okSet(xs: ReadonlySet<number>): boolean { return Array.from(xs).every((x) => typeof x === "number") }
export function okText(s: string): boolean { return Array.from(s).every((x) => typeof x === "string") }
export function okLetter(): boolean { return Array.from("ab" as const).every((x) => typeof x === "string") }
export function okTuple(p: readonly [number, string]): number { return Array.from(p, (x) => (typeof x === "number" ? x : 0)).length }
export function okValues(): readonly number[] { return Object.values({ a: 1, b: 2 }) }
export function okValuesLength(): boolean { return Object.values<number>({ length: 1 }).every((x) => typeof x === "number") }
export function keysValuesAbsent(): boolean { const o: { readonly length: number; readonly a?: number } = { length: 1 }; return Object.values<number>(o).every((x) => typeof x === "number") }
export function okEntries(): number { return Object.entries({ a: 1 }).length }
export function okFlat(xs: readonly (readonly (readonly number[])[])[]): readonly number[] { return xs.flat(2) }
const TWO = 2
export function okFlatNamed(xs: readonly (readonly (readonly number[])[])[]): readonly number[] { return xs.flat(TWO) }
export function okFlatLocal(xs: readonly (readonly number[])[]): readonly number[] { const d = 1; return xs.flat(d) }
export function okFlatMaybeWritten(xs: readonly (readonly number[])[], b: boolean): readonly number[] { return xs.flat(b ? 1 : undefined) }
export function okFlatZero(xs: readonly (readonly number[])[]): number { return xs.flat(0).length }
export function okFlatNone(xs: readonly (readonly number[])[]): readonly number[] { return xs.flat() }
export function okFlatOne(xs: number[][]): readonly number[] { return xs.flat<number[][], 1>() }
export function okFlatMaybeNumber(xs: readonly number[], d?: number): readonly number[] { return xs.flat(d) }
export function okFlatAnyNumber(xs: number[]): readonly number[] { return xs.flat<number[], number>(-1) }
export function okFlatNumber(xs: readonly number[], d: number): readonly number[] { return xs.flat(d) }
export function okLast(xs: readonly number[]): number | undefined { return xs.findLast((x) => x > 1) }
export function okLastTested(xs: readonly (number | string)[]): boolean { return typeof xs.findLast((x) => typeof x === "number") === "string" }
export function okLastNamed(xs: readonly (number | string)[]): boolean { return typeof xs.findLast(inferred) === "number" || typeof xs.findLast(renamed) === "number" || typeof xs.findLast(declared) === "number" }
export function okLastList(xs: readonly (string | string[])[]): number { return xs.findLast((x) => Array.isArray(x))?.length ?? 0 }
export function okLastSame(xs: readonly number[]): number | undefined { return xs.findLast((x): x is number => x > 1) }
export function keysLastAdded(xs: readonly Stored[]): number { return xs.findLast((x): x is Added => true)?.v ?? 1 }
export function okReplace(s: string): string { return s.replace("a", (m: string, at: number, all: string) => m + all + String(at)) }
export function okReplaceUnread(s: string): string { return s.replace("a", (m: string, at: string) => m) }
export function okReplaceEnum(s: string, x: "a" | "b"): string { return s.replace(x, (m: string, at: number, all: string) => m + all + String(at)) }
export function okReplaceExpression(s: string): string { return s.replace(/a/, (m: string, at: number) => m + String(at)) }
export function okReplaceText(s: string): string { return s.replaceAll("a", "b") }
export function okStringify(n: number): string { return JSON.stringify(n, (k: string, v: number) => v + 1) }
export function okStringifyEnum(b: boolean): string { return JSON.stringify(b ? "a" : "b", (k: string, v: string) => v) }
export function okStringifyWiderEnum(b: boolean): string { return JSON.stringify(b ? "a" : "b", (k: string, v: "a" | "b" | "c") => v) }
export function okStringifyKinds(b: boolean): string { return JSON.stringify(b ? "a" : 1, (k: string, v: string | number | boolean) => v) }
export function okStringifyAnswersEnum(): string { return JSON.stringify(1, (k: string, v: number) => (v > 0 ? "a" : "b")) }
export function okStringifyUnread(n: number): string { return JSON.stringify(n, (k: string, v: string) => k) }
export function okAssign(): number { return Object.assign({ v: 1 }, { k: 2 }).k }
export function keysAssignExact(): number { const o: Exact = { k: 2 }; return Object.assign({ k: 1 }, o).k }
export function okFlatEither(xs: readonly (readonly (readonly number[])[])[], b: boolean): number { return xs.flat(b ? 1 : 1).length }
export function okFlatDeep(xs: readonly (readonly number[])[]): number { return xs.flat(21).length }
export function okNull(x: number | null): string { return JSON.stringify(x, (k: string, v: number | null) => v) }
export function okLiteral(): string { return JSON.stringify("a" as const, (k: string, v: string) => v) }
export function okBoolean(): string { return JSON.stringify(true as const, (k: string, v: boolean) => v) }
export function okNumberLiteral(): string { return JSON.stringify(1 as const, (k: string, v: number) => v) }
export function okOptionalReplacer(n: number, f?: (k: string, v: number) => number): string { return JSON.stringify(n, f) }
export function okReplaceUnion(s: string): string { return s.replace("a", (m: string | number, at: number | string) => (typeof m === "string" ? m : typeof at === "number" ? "n" : "s")) }
export function okReplaceMore(s: string): string { return s.replace("a", (m: string, at: number, all: string, more: string | undefined) => (more === undefined ? m : more)) }
// The list may hold objects with a key that only the claimed type declares.
export function keysFindOptional(xs: readonly Stored[]): number { return xs.findLast((x): x is AddedOptional => true)?.v ?? 1 }
export function okFindVariant(xs: readonly AB[]): number { return xs.findLast((x) => x.k === "a")?.n ?? 0 }
export function okFromEnum(x: "a" | "b"): number { return Array.from(x).length }
export function okFromMap(m: ReadonlyMap<string, number>): number { return Array.from(m).length }
export function okFromEither(m: string | readonly string[]): number { return Array.from(m).length }
export function okFromVoid(n: number): number { return Array.from({ length: n }, (x: void) => x === undefined).length }
export function okReplaceRest(s: string): string { return s.replace("a", (...xs: (string | number)[]) => String(xs.length)) }
export function okFlatUndefined(xs: readonly number[]): readonly number[] { return xs.flat(undefined) }
export function okStringifyOther(n: number): string { return JSON.stringify(n, (k: string, v: number) => k + String(v)) }
