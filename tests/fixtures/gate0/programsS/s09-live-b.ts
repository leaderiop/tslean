import copy, { bump, count, raise, shown, table } from "./s09-live-a.ts"
import * as all from "./s09-live-a.ts"
export function liveCount(): string { const before = count; bump(); return String(count - before) }
export function liveRenamed(): string { const before = shown; raise(); return `${shown - before} ${copy}` }
export function liveNamespace(): string { const before = all.count; bump(); return `${all.count - before} ${all.default}` }
export function sharedTable(): string { table.n = 5; const r = all.table.n; table.n = 1; return String(r) }
