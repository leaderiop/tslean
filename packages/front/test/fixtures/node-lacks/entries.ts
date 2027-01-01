// One use of each entry of `NODE_22_LACKS` that TypeScript knows, in the order of the list. The comment is the entry.
/* AsyncDisposableStack */ export const e1 = (): unknown => new AsyncDisposableStack()
/* Atomics.pause */ export const e2 = (): void => Atomics.pause(1)
/* DataView.prototype.getFloat16 */ export const e3 = (d: DataView): number => d.getFloat16(0)
/* DataView.prototype.setFloat16 */ export const e4 = (d: DataView): void => d.setFloat16(0, 1)
/* Date.prototype.toTemporalInstant */ export const e5 = (d: Date): unknown => d.toTemporalInstant()
/* DisposableStack */ export const e6 = (): unknown => new DisposableStack()
/* Error.isError */ export const e7 = (x: string): boolean => Error.isError(x)
/* Float16Array */ export const e8 = (): number => new Float16Array(2).length
/* Intl.DurationFormat */ export const e9 = (): unknown => new Intl.DurationFormat("en")
/* Intl.Locale.prototype.getCalendars */ export const e10 = (l: Intl.Locale): unknown => l.getCalendars()
/* Intl.Locale.prototype.getCollations */ export const e11 = (l: Intl.Locale): unknown => l.getCollations()
/* Intl.Locale.prototype.getHourCycles */ export const e12 = (l: Intl.Locale): unknown => l.getHourCycles()
/* Intl.Locale.prototype.getNumberingSystems */ export const e13 = (l: Intl.Locale): unknown => l.getNumberingSystems()
/* Intl.Locale.prototype.getTextInfo */ export const e14 = (l: Intl.Locale): unknown => l.getTextInfo()
/* Intl.Locale.prototype.getTimeZones */ export const e15 = (l: Intl.Locale): unknown => l.getTimeZones()
/* Intl.Locale.prototype.getWeekInfo */ export const e16 = (l: Intl.Locale): unknown => l.getWeekInfo()
/* Iterator.prototype.@@dispose */ export const e17 = (i: IteratorObject<number>): void => i[Symbol.dispose]()
/* Map.prototype.getOrInsert */ export const e18 = (m: Map<string, number>): number => m.getOrInsert("a", 1)
/* Map.prototype.getOrInsertComputed */ export const e19 = (m: Map<string, number>): number => m.getOrInsertComputed("a", () => 1)
/* Math.f16round */ export const e20 = (x: number): number => Math.f16round(x)
/* Promise.try */ export const e21 = (): Promise<number> => Promise.try(() => 1)
/* RegExp.escape */ export const e22 = (s: string): string => RegExp.escape(s)
/* SuppressedError */ export const e23 = (): string => new SuppressedError("a", "b", "c").message
/* Temporal */ export const e24 = (): string => Temporal.Now.timeZoneId()
/* Uint8Array.fromBase64 */ export const e25 = (s: string): number => Uint8Array.fromBase64(s).length
/* Uint8Array.fromHex */ export const e26 = (s: string): number => Uint8Array.fromHex(s).length
/* Uint8Array.prototype.setFromBase64 */ export const e27 = (b: Uint8Array): number => b.setFromBase64("").read
/* Uint8Array.prototype.setFromHex */ export const e28 = (b: Uint8Array): number => b.setFromHex("").read
/* Uint8Array.prototype.toBase64 */ export const e29 = (b: Uint8Array): string => b.toBase64()
/* Uint8Array.prototype.toHex */ export const e30 = (b: Uint8Array): string => b.toHex()
/* WeakMap.prototype.getOrInsert */ export const e31 = (m: WeakMap<Date, number>, d: Date): number => m.getOrInsert(d, 1)
/* WeakMap.prototype.getOrInsertComputed */ export const e32 = (m: WeakMap<Date, number>, d: Date): number => m.getOrInsertComputed(d, () => 1)
/* WebAssembly.Exception.prototype.stack */ export const e33 = (e: WebAssembly.Exception): string | undefined => e.stack
/* WebAssembly.Memory.prototype.toFixedLengthBuffer */ export const e34 = (m: WebAssembly.Memory): number => m.toFixedLengthBuffer().byteLength
/* WebAssembly.Memory.prototype.toResizableBuffer */ export const e35 = (m: WebAssembly.Memory): number => m.toResizableBuffer().byteLength
