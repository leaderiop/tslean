/**
 * Moves the calendar of a Node process 1000 days and 7 hours ahead (T-P6-374; `NODE_OPTIONS=--import=…` of a measurement,
 * so its workers and the Node programs it starts have it too). The date is an input of a test that no key can hold. A
 * test file that is green under this date too is taken not to depend on it; one that is not gets no key.
 *
 * Measured times (`performance.now`, `process.hrtime`) stay as they are, and so do the times of files: a test that
 * compares those with the date turns red here, and that is one more file without a key, never a wrong one.
 */
const AHEAD_MS = 1000 * 24 * 3_600_000 + 7 * 3_600_000

const RealDate = Date
const realNow = RealDate.now
const now = () => realNow() + AHEAD_MS

globalThis.Date = new Proxy(RealDate, {
  apply: () => new RealDate(now()).toString(),
  construct: (target, args, self) => Reflect.construct(target, args.length === 0 ? [now()] : args, self),
  // A test may put a clock of its own in its place, which may ask this one.
  get: (target, name, self) => (name === "now" && target.now === realNow ? now : Reflect.get(target, name, self)),
})
// `value.constructor` of a date is the same class.
Object.defineProperty(RealDate.prototype, "constructor", { value: globalThis.Date, writable: true, configurable: true })
