// T-P6-321: the same forms with a write that does change the state. `<name>Write` runs it; `<name>` read before and after differs in Node.
const GIVEN = { x: 1 }
const poke = (o: { x: number }): void => {
  o.x = 2
}
const go = (f: (o: { x: number }) => void): void => {
  const q: any = 1
  void q
  f(GIVEN)
}
export const given = (): number => GIVEN.x
export const givenWrite = (): void => go(poke)

const HELD = { x: 1 }
class Box {
  private n = 0
  bump(o: { x: number }): void {
    o.x = 2
    this.n = this.n + 1
  }
}
const hold = (box: Box): void => box.bump(HELD)
export const held = (): number => HELD.x
export const heldWrite = (): void => hold(new Box())

const LIST = ["a"]
export const list = (): number => (LIST.includes("b") ? 1 : 0)
export const listWrite = (): void => {
  const q: any = 1
  void q
  LIST.forEach((x, i, all) => {
    all[i] = "b"
  })
}

const PAIRS: [string, { n: number }][] = [["a", { n: 1 }]]
export const pairs = (): number => PAIRS[0]?.[1].n ?? 0
export const pairsWrite = (): void => {
  const q: any = 1
  void q
  for (const [name, o] of PAIRS) o.n = name.length + 1
}

const SHALLOW = Object.freeze({ inner: [1] })
export const shallow = (): number => SHALLOW.inner.length
export const shallowWrite = (): void => {
  const q: any = 1
  void q
  SHALLOW.inner.push(2)
}

interface Sink {
  push(n: number): number
}
const NUMBERS = [1]
export const numbers = (): number => NUMBERS.length
const drop = (sink: Sink): void => {
  const q: any = 1
  void q
  sink.push(1)
}
export const numbersWrite = (): void => drop(NUMBERS)
