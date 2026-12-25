// A script's interface merges with the library's of its name (T-P6-206): one type, whose values the library makes. It stays the
// library's type, and the member the script adds is no member of the model.
interface Set<T> { extra: number }
interface Map<K, V> { extra: number }

type SetAlias = Set<string>
function setSize(x: Set<string>): boolean { return x.size >= 0 }
function mapSize(x: Map<string, number>): boolean { return x.size >= 0 }
function setAlias(x: SetAlias): boolean { return x.size >= 0 }
function setMade(): Set<string> { return new Set(["a"]) }
function setExtra(x: Set<string>): number { return x.extra }
function mapExtra(x: Map<string, number>): number { return x.extra }
