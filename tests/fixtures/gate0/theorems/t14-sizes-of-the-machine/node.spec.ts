import * as p from "./index.ts"
const t = (f: () => unknown): string => { try { return String(f()) } catch (e) { return e instanceof Error ? `${e.name}: ${e.message}` : "?" } }
console.log(t(() => p.down(1_000_000)), "|", t(() => p.twice("a".repeat(2 ** 29 - 100))), "|", p.tried(1_000_000))
