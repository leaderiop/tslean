type SetAlias = ReadonlySet<string>
type MapAlias = ReadonlyMap<string, number>
function setSize(x: ReadonlySet<string>): number { return x.size }
function mapSize(x: ReadonlyMap<string, number>): number { return x.size }
function setAlias(x: SetAlias): number { return x.size }
function mapAlias(x: MapAlias): number { return x.size }
// The library's `Set` is no class of the program: it stays the library's.
function librarySize(x: Set<string>): number { return x.size }
function arrayLength(x: ReadonlyArray<string>): number { return x.length }
function readonlyLength(x: readonly string[]): number { return x.length }
function libraryLength(x: string[]): number { return x.length }
// The library's own type, its own class, and an interface of the library beside a value of the program.
function iterators(own: Iterator<number>, inner: InstanceType<typeof globalThis.Iterator<number>>, beside: Iterable<number>, merged: PromiseLike<number>): void {}
// What such a class declares is its own, claimed of a value that is no instance of it.
const isKeyed = (text: string): text is string & ReadonlySet<number> => text !== ""
function claimedOwn(text: string): number { return isKeyed(text) ? text.own : 0 }
