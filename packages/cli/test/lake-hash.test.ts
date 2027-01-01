import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { lakeHash } from "../src/lean/judge.ts"

/* T-P6-808: `lakeHash` computes with halves of 32 bits. Here it is held against the form that it had before, with `BigInt`, which can be
 * read beside Lake's own definition. */

const REPO = resolve(import.meta.dirname, "../../..")
const MASK = (1n << 64n) - 1n
const FACTOR = 0xc6a4a7935bd1e995n
const times = (a: bigint): bigint => (a * FACTOR) & MASK
const turned = (a: bigint): bigint => a ^ (a >> 47n)
function before(bytes: Uint8Array): string {
  const whole = bytes.length - (bytes.length % 8)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let h = 11n ^ times(BigInt(bytes.length))
  for (let i = 0; i < whole; i += 8) h = times(h ^ times(turned(times(view.getBigUint64(i, true)))))
  if (whole < bytes.length) {
    let rest = 0n
    for (let i = whole; i < bytes.length; i++) rest |= BigInt(bytes[i]!) << BigInt(8 * (i - whole))
    h = times(h ^ rest)
  }
  h = turned(times(turned(h)))
  return times(1723n ^ turned(times(h)) ^ FACTOR).toString(16).padStart(16, "0")
}

/** Bytes that are the same in every run. */
function bytesFrom(seed: number): (length: number) => Uint8Array {
  let state = seed
  const next = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) | 0
    return state >>> 24
  }
  return (length) => Uint8Array.from({ length }, next)
}
const expectSame = (bytes: Uint8Array, what: string): void => expect(lakeHash(bytes), what).toBe(before(bytes))

describe("the hash that Lake gives a file", () => {
  it("random bytes of every length from none to nine blocks, 40 of each", () => {
    const random = bytesFrom(808)
    for (let length = 0; length <= 72; length++) for (let i = 0; i < 40; i++) expectSame(random(length), `${length} bytes, number ${i}`)
  })

  it("bytes at the edges of a half and of a sign, in every place of two blocks and a rest", () => {
    for (const value of [0x00, 0x01, 0x7f, 0x80, 0xff])
      for (let length = 0; length <= 23; length++) {
        expectSame(new Uint8Array(length).fill(value), `${length} times ${value}`)
        for (let at = 0; at < length; at++) {
          for (const around of [0x00, 0xff]) expectSame(new Uint8Array(length).fill(around).fill(value, at, at + 1), `${value} at ${at} of ${length}, ${around} around it`)
        }
      }
  })

  it("a part of a larger buffer, at any place", () => {
    const whole = bytesFrom(3)(200)
    for (let from = 0; from < 17; from++) expectSame(whole.subarray(from, from + 61), `from ${from}`)
  })

  it("large ones, around a whole number of blocks", () => {
    const random = bytesFrom(17)
    for (const length of [2 ** 16 - 1, 2 ** 16, 2 ** 16 + 1, 3_000_001]) expectSame(random(length), `${length} bytes`)
  })

  it("every compiled file of the repository's own library", () => {
    const below = (folder: string): string[] => readdirSync(folder).flatMap((name) => {
      const path = join(folder, name)
      return statSync(path).isDirectory() ? below(path) : /\.(?:olean|ilean|c|o|export|noexport)$/.test(name) ? [path] : []
    })
    const files = below(join(REPO, ".lake/build"))
    expect(files.length).toBeGreaterThan(50)
    for (const file of files) expectSame(readFileSync(file), file)
  }, 120_000)
})
