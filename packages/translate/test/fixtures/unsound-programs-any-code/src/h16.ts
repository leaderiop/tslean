// A member of the prototype, read under a key of a caller.
const look = (d: Record<string, number>, k: string): number | undefined => d[k]
export function h16p3(d: Record<string, number>, k: string): number { return d[k] ?? 0 }
export function h16p3D(): number { return h16p3({}, "constructor") }
export function h16m(): boolean { return look({}, "valueOf") === undefined }
