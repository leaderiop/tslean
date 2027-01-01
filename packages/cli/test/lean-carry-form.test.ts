import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"
import { PROGRAM, carrier, toolchainFolder } from "./support/carrier.ts"
import { Plain, entriesOf, list, num, text } from "./support/plain-data.ts"
import { ENV, REPO, removeScratch } from "./support/verify-run.ts"
import { folder } from "./support/walled-library.ts"

await sharedLean("TsLeanJudge")

/* T-P6-474: `tsl-carry take` takes the one form and nothing beside it. What it does not know ends it with code 1 and a reason. */

removeScratch()

function take(data: Uint8Array, modules: readonly string[] = ["A"], counted: readonly string[] = []) {
  const dir = folder()
  writeFileSync(join(dir, "data"), data)
  writeFileSync(join(dir, "request"), [...modules.map((each) => `module\t${each}\n`), ...counted.map((each) => `count\t${each}\n`)].join(""))
  const r = carrier(["take", join(dir, "data"), join(dir, "request"), join(dir, "out")])
  return { ...r, dir: join(dir, "out") }
}
/** Why `data` was refused; `null` when it was taken. */
const refused = (data: Uint8Array, modules?: readonly string[], counted?: readonly string[]): string | null => {
  const r = take(data, modules, counted)
  if (r.code === 0) return null
  expect([r.code, r.stdout]).toEqual([1, ""])
  return r.stderr.trim().replace(/^uncaught exception: at byte \d+: /, "")
}

/** A module `A` with a theorem, before its end. */
const begun = (): Plain => {
  const plain = new Plain().module("A")
  return plain.theorem("A.t", plain.constant("True"), plain.constant("True.intro"))
}

describe("what is of the form is taken", () => {
  it("a file is written for each module, and what was read is said", () => {
    const plain = begun().module("A.B", ["A", "Init"])
    plain.theorem("A.B.t", plain.constant("True"), plain.constant("A.t")).raw([48, ...num(plain.name("Some.ext")), ...num(7)])
    const r = take(plain.end(), ["A", "A.B"])
    expect([r.code, r.stderr]).toEqual([0, ""])
    expect(JSON.parse(r.stdout)).toEqual({ declarations: 2, terms: 4, left: ["Some.ext"], others: ["Init"] })
    expect([readdirSync(r.dir).sort(), readdirSync(join(r.dir, "A"))]).toEqual([["A", "A.olean"], ["B.olean"]])
  })

  it("the tests cut the form as the giver writes it", () => {
    const dir = folder()
    const at = join(REPO, ".lake/build/lib/lean/TsLeanCarry")
    writeFileSync(join(dir, "modules"), ["Form", "Give", "Take"].map((each) => `TsLeanCarry.${each}\t${join(at, `${each}.olean`)}\n`).join(""))
    // Written by the shell, for the answer is no text.
    const libraries = toolchainFolder()
    runCommand("sh", ["-c", `"$1" give "$2" > "$3"`, "give", PROGRAM, join(dir, "modules"), join(dir, "data")], { env: { ...ENV, LD_LIBRARY_PATH: libraries, DYLD_LIBRARY_PATH: libraries } })
    const data = readFileSync(join(dir, "data")) as unknown as Uint8Array
    const { entries, names } = entriesOf(data)
    expect(entries.at(-1)!.kind).toBe(50)
    expect(entries.filter((each) => each.kind === 40).map((each) => names[each.of])).toEqual(["TsLeanCarry.Form", "TsLeanCarry.Give", "TsLeanCarry.Take"])
    expect(names).toContain("TsLeanCarry.Take.maxDepth")
    expect(take(data, ["TsLeanCarry.Form", "TsLeanCarry.Give", "TsLeanCarry.Take"]).code).toBe(0)
  })
})

describe("what is not of the form is refused, with a reason", () => {
  it.each<readonly [string, string, (plain: Plain) => unknown]>([
    ["a kind that it does not know", "an unknown kind 99", (p) => p.raw([99])],
    ["a kind between those of terms and of declarations", "an unknown kind 28", (p) => p.raw([28])],
    ["a kind of declaration that it does not know", "an unknown kind 34", (p) => p.raw([34])],
    ["a name that comes later", "a name that was not given", (p) => p.raw([1, ...num(p.names), ...text("x")])],
    ["a level that comes later", "a level that was not given", (p) => p.raw([3, 1])],
    ["a term that comes later", "a term that was not given", (p) => p.raw([13, 0, ...num(p.terms)])],
    ["a number with a byte too many", "a number is not in its shortest form", (p) => p.raw([11, 128, 0])],
    ["a number of 33 bits", "a number is too large", (p) => p.raw([3, ...num(2n ** 32n)])],
    ["a number without an end", "a number is too large", (p) => p.raw([3, ...Array<number>(40).fill(255)])],
    ["a variable over Lean's limit", "a number is too large", (p) => p.raw([10, ...num(2 ** 20 - 1)])],
    ["a number in a term with more than 2^20 bits", "a number is too large", (p) => p.raw([25, ...num(1n << (2n ** 20n))])],
    ["a text that is no UTF-8", "a text is not UTF-8", (p) => p.raw([26, 2, 0xc3, 0x28])],
    ["a text longer than the data", "a text is longer than the data", (p) => p.raw([26, ...num(4_000_000_000), 1])],
    ["a list longer than the data", "a list is longer than the data", (p) => p.raw([12, 0, ...num(4_000_000_000), 1])],
    ["neither yes nor no", "neither yes nor no", (p) => p.raw([30, ...num(p.name("x")), ...list([]), 0, 2])],
    ["a kind of metadata", "an unknown kind of metadata", (p) => p.raw([27, 0, 1, 0, 9])],
    ["a kind of definition", "an unknown kind of definition", (p) => p.raw([31, ...num(p.name("x")), ...list([]), 0, 3])],
    ["a hint of a definition", "an unknown hint", (p) => p.raw([31, ...num(p.name("x")), ...list([]), 0, 0, 3])],
    ["a declaration without a name", "a declaration without a name", (p) => p.raw([32, 0, ...list([]), 0, ...list([]), 0])],
    ["a declaration with a variable of nobody", "a term with a free variable", (p) => p.theorem("A.u", p.term(10, 0), 0)],
    ["a declaration twice", "A.t is declared twice", (p) => p.theorem("A.t", 0, 0)],
    ["a module that nobody asked for", "the module B, which was not asked for", (p) => p.module("B")],
    ["a name of more than 1000 parts", "a name has too many parts", (p) => p.name(Array<string>(1001).fill("x").join("."))],
  ])("%s", (_, why, write) => {
    const plain = begun()
    write(plain)
    expect(refused(plain.end())).toBe(why)
  })

  it("another beginning, an end that is missing or says something else, and something behind it", () => {
    const whole = begun().end()
    expect(refused(whole)).toBeNull()
    expect(refused(whole.subarray(1))).toBe("it does not begin as this form does")
    expect(refused(new Uint8Array())).toBe("it does not begin as this form does")
    expect(refused(begun().bytes())).toBe("it ends too early")
    expect(refused(Uint8Array.from([...whole, 50]))).toBe("something stands behind the end")
    expect(refused(Uint8Array.from([...whole, ...whole]))).toBe("something stands behind the end")
    const other = begun()
    other.terms += 1
    expect(refused(other.end())).toBe("the counts at the end are others than what was given")
  })

  it("a module that is missing, or stands in the place of another, and what stands before the first", () => {
    expect(refused(begun().end(), ["A", "B"])).toBe("the module B is missing")
    expect(refused(begun().end(), ["B", "A"])).toBe("the module A in the place of B")
    const early = new Plain()
    expect(refused(early.theorem("A.t", early.constant("True"), 0).end())).toBe("it stands before the first module")
  })

  it("the entries of an extension that are counted twice", () => {
    const plain = begun()
    const count = [48, ...num(plain.name("Some.ext")), 1]
    expect(refused(plain.raw(count).raw(count).end(), ["A"], ["Some.ext"])).toBe("the entries of Some.ext are counted twice")
  })
})

describe("the depth of a term", () => {
  /** `f (f (f …))`, with `depth` levels in all. */
  const deep = (depth: number): Uint8Array => {
    const plain = begun()
    const f = plain.constant("f")
    for (let at = 1, last = f; at < depth; at++) last = plain.term(13, num(f), num(last))
    return plain.theorem("A.deep", plain.terms - 1, 0).end()
  }
  it("one just below the limit is taken, and one above it is refused with a reason. The deepest of Lean's own library has 266", () => {
    expect(refused(deep(20_000))).toBeNull()
    expect(refused(deep(20_001))).toBe("a term is too deep")
    expect(refused(deep(1_000_000))).toBe("a term is too deep")
  })

  it("many small terms are no deep one: 400,000 of them", () => {
    const plain = begun()
    const small = [...Array(400)].map((_, i) => plain.term(25, num(i)))
    for (let i = 0; i < 400_000; i++) plain.term(13, num(small[i % 400]!), num(small[(i >> 9) % 400]!))
    expect(refused(plain.end())).toBeNull()
  })

  it("a level just below its limit, and one above it", () => {
    const levels = (depth: number): Uint8Array => {
      const plain = begun()
      for (let i = 0; i < depth; i++) plain.level(3, num(i))
      return plain.end()
    }
    expect([refused(levels(1000)), refused(levels(1001))]).toEqual([null, "a level is too deep"])
  })
})

it("data of ours with other bytes at evenly spaced places is taken or refused, and the program never ends in another way", () => {
  const plain = begun()
  for (const each of ["A.u", "A.v", "A.w"]) plain.theorem(each, plain.term(18, num(plain.name("x")), 0, 0), plain.term(14, num(plain.name("y")), 0, 1))
  const data = plain.end()
  let took = 0
  for (let at = 0; at < data.length; at += 5) {
    const other = Uint8Array.from(data)
    other[at] = (other[at]! + 1 + ((at * 97) % 255)) % 256
    if (refused(other) === null) took += 1
  }
  expect(took).toBeLessThan(data.length / 10)
})
