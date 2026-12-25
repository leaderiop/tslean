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
