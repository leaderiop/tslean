/** Programs that take a value of one tagged union to another, by every way TypeScript has, whether the value fits there or not
 * (T-P6-572). Each function returns a text of all that it reads, so a value that is not Node's shows. */

/** What one property of a member says: a constant, a constant that may be absent, one of two texts, any text, or nothing (the member has no
 * such property). `text` is the value it has. */
type Said = { readonly text: Text; readonly as: "constant" | "optional" | "oneOfTwo" | "string" } | undefined
type Text = "1" | "2" | "3" | "4"
/** A member: what it says of `p`, `q` and `r`, and the name of its number, if it has one. */
interface Member {
  readonly said: readonly Said[]
  readonly data: "n" | "m" | undefined
}
export interface UnionPair {
  readonly from: readonly Member[]
  readonly into: readonly Member[]
}
export interface UnionProgram {
  readonly name: string
  /** One declaration a line. */
  readonly lines: readonly string[]
  /** The functions without parameters that a run compares, each with the way it takes, and whether its value is of the type the way claims. */
  readonly runs: readonly UnionRun[]
}

export interface UnionRun {
  readonly name: string
  readonly way: string
  readonly fits: boolean
}

const PROPERTIES = ["p", "q", "r"] as const

/** mulberry32: the same numbers from the same seed. */
function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const memberText = (m: Member): string =>
  `{ ${[...m.said.flatMap((s, i) => (s === undefined ? [] : [`readonly ${PROPERTIES[i]!}${s.as === "optional" ? "?" : ""}: ${s.as === "string" ? "string" : s.as === "oneOfTwo" ? `"1" | "${s.text === "1" ? "2" : s.text}"` : `"${s.text}"`}`])), ...(m.data === undefined ? [] : [`readonly ${m.data}: number`])].join("; ")} }`
const valueText = (m: Member, i: number): string =>
  `{ ${[...m.said.flatMap((s, j) => (s === undefined ? [] : [`${PROPERTIES[j]!}: "${s.text}"`])), ...(m.data === undefined ? [] : [`${m.data}: ${i + 4}`])].join(", ")} }`

/** Is the value of the member `value` one of the type of `type`? A property that `type` does not speak of asks nothing. */
const isOf = (value: Member, type: Member): boolean =>
  (type.data === undefined || type.data === value.data) &&
  type.said.every((s, i) => {
    const has = value.said[i]?.text
    if (s === undefined) return true
    if (has === undefined) return s.as === "optional"
    return s.as === "string" || has === s.text || (s.as === "oneOfTwo" && has === (s.text === "1" ? "2" : "1"))
  })

/** Has the union a property that tells its members apart? Without one it is no tagged union. */
const toldApart = (members: readonly Member[]): boolean =>
  PROPERTIES.some((_, i) => new Set(members.map((m) => (m.said[i]?.as === "constant" ? m.said[i].text : undefined)).filter((s) => s !== undefined)).size === members.length)

/** Different pairs of unions: `into` keeps some members of `from`, changes a constant of others and adds one now and then. */
export function unionPairs(seed: number, count: number): readonly UnionPair[] {
  const next = random(seed)
  const below = (n: number): number => Math.floor(next() * n)
  const text = (): Text => (["1", "2", "3", "4"] as const)[below(4)]!
  const pairs = new Map<string, UnionPair>()
  while (pairs.size < count) {
    const width = 2 + below(2)
    const member = (): Member => ({
      said: Array.from({ length: width }, (_, i): Said => (i > 0 && below(12) === 0 ? undefined : { text: text(), as: i === 0 ? "constant" : (["optional", "oneOfTwo", "string"] as const)[below(14)] ?? "constant" })),
      data: ([undefined, undefined, undefined, undefined, "n", "m"] as const)[below(6)],
    })
    const distinct = (ms: readonly Member[]): readonly Member[] => [...new Map(ms.map((m) => [memberText(m), m])).values()]
    const from = distinct(Array.from({ length: 2 + below(3) }, member))
    const changed = (m: Member): Member => {
      const at = below(width)
      return { ...m, said: m.said.map((s, i) => (i === at ? { text: text(), as: "constant" } : s)) }
    }
    // Mostly a part of `from`, which a type predicate can claim.
    const [other, more] = [below(3) === 0, below(5) === 0]
    const into = distinct([...from.filter(() => below(3) > 0).map((m) => (other && below(2) === 0 ? changed(m) : m)), ...(more ? [member()] : [])])
    if (from.length < 2 || into.length < 2 || !toldApart(from) || !toldApart(into)) continue
    if (next() < 0.5) (into as Member[]).reverse()
    pairs.set(JSON.stringify([from, into]), { from, into })
  }
  return [...pairs.values()]
}

/** A text of all that the type of `members` lets one read of a value `x`. The operator `in` over a union with no such property is refused. */
function read(x: string, members: readonly Member[], start = ""): string {
  const narrowed = start !== ""
  const parts = PROPERTIES.flatMap((p, i) => {
    const said = members.map((m) => m.said[i])
    if (said.length === 0 || said.some((s) => s === undefined)) return []
    return [said.some((s) => s!.as === "optional") ? `\${${x}.${p} ?? "-"}` : `\${${x}.${p}}`]
  })
  const data = narrowed ? members[0]?.data : undefined
  if (data !== undefined && members.every((m) => m.data === data)) parts.push(`\${${x}.${data}}`)
  return `\`${[...(start === "" ? [] : [start]), ...parts].join(",")}\``
}

/** The program of one pair: every way from a value of `S` to a reader of `T`. */
export function unionProgram(pair: UnionPair, name: string): UnionProgram {
  const { from, into } = pair
  const lines: string[] = []
  const runs: UnionRun[] = []
  from.forEach((m, i) => lines.push(`type S${i} = ${memberText(m)}`))
  into.forEach((m, i) => lines.push(`type T${i} = ${memberText(m)}`))
  lines.push(`export type S = ${from.map((_, i) => `S${i}`).join(" | ")}`, `export type T = ${into.map((_, i) => `T${i}`).join(" | ")}`)
  const all = (x: string): string => read(x, into)
  lines.push(`export function readT(x: T): string { return ${all("x")} }`)
  lines.push(`export function isT(c: S): c is T { return c.p.length === 1 }`)
  lines.push(`export function mustT(c: S): asserts c is T { if (c.p.length !== 1) throw new Error("no") }`)
  lines.push(`export function same<X>(x: X): X { return x }`)
  lines.push(`export function readX<X extends T>(x: X): string { return readT(x) }`)
  const isT = (m: Member): boolean => into.some((of) => isOf(m, of))
  const way = (id: string, body: string, param = "c: S", fits: (m: Member) => boolean = isT): void => {
    lines.push(`export function ${id}(${param}): string { ${body} }`)
    from.forEach((m, i) => {
      lines.push(`export function ${id}_${i}(): string { return ${id}(${valueText(m, i)}) }`)
      runs.push({ name: `${id}_${i}`, way: id, fits: fits(m) })
    })
  }
  const full = PROPERTIES.filter((_, i) => into.every((m) => m.said[i] !== undefined))
  way("cast", `const x = c as T; return ${all("x")}`)
  way("castGiven", `return readT(c as T)`)
  way("castBack", `const x = (c as T) as S; return ${read("x", from)}`)
  way("satisfied", `const x = (c satisfies S) as T; return ${all("x")}`)
  way("flows", `const x: T = c; return ${all("x")}`)
  way("predicate", `if (isT(c)) return ${all("c")}; return "no"`)
  way("predicateGiven", `if (isT(c)) return readT(c); return "no"`)
  way("asserted", `mustT(c); return ${all("c")}`)
  way("filtered", `const x = [c].filter(isT)[0]; return x === undefined ? "absent" : ${all("x")}`)
  way("found", `const x = [c].find(isT); return x === undefined ? "absent" : ${all("x")}`)
  way("inField", `const b = { u: c } as { readonly u: T }; return ${all("b.u")}`)
  way("inTwoFields", `const b = { v: { u: c } } as { readonly v: { readonly u: T } }; return ${all("b.v.u")}`)
  way("inList", `const xs = [c] as readonly T[]; const x = xs[0]; return x === undefined ? "absent" : ${all("x")}`)
  way("inTuple", `const xs = [c, 1] as readonly [T, number]; return ${all("xs[0]")}`)
  way("inMap", `const m = new Map<string, S>([["k", c]]) as ReadonlyMap<string, T>; const x = m.get("k"); return x === undefined ? "absent" : ${all("x")}`)
  way("inRecord", `const s: Readonly<Record<string, S>> = { k: c }; const m = s as Readonly<Record<string, T>>; const x = m["k"]; return x === undefined ? "absent" : ${all("x")}`)
  way("optional", `const x = c as T | undefined; return x === undefined ? "absent" : ${all("x")}`, "c: S | undefined")
  way("nullable", `const x = c as T | null; return x === null ? "absent" : ${all("x")}`, "c: S | null")
  way("generic", `return readT(same<T>(c as T))`)
  way("genericBound", `return readX(c as T)`)
  way("asFunction", `const f = readT as (s: S) => string; return f(c)`)
  way("asResult", `const f = ((s: S) => s) as (s: S) => T; return readT(f(c))`)
  way("chosen", `const x = (c.p === "1" ? c : c) as T; return ${all("x")}`)
  for (const p of full) {
    const at = PROPERTIES.indexOf(p)
    const [is, not] = [(v: string): readonly Member[] => into.filter((m) => m.said[at]!.text === v || m.said[at]!.as !== "constant"), (v: string): readonly Member[] => into.filter((m) => m.said[at]!.text !== v ||  m.said[at]!.as !== "constant")]
    for (const v of ["1", "2"]) way(`test_${p}${v}`, `const x = c as T; if (x.${p} === "${v}") return ${read("x", is(v), "is")}; return ${read("x", not(v), "not")}`)
    way(`switch_${p}`, `const x = c as T; switch (x.${p}) { case "1": return ${read("x", is("1"), "a")}; case "2": return ${read("x", is("2"), "b")}; default: return ${read("x", not("1").filter((m) => not("2").includes(m)), "c")} }`)
    way(`source_${p}`, `if (c.${p} === "1") { const x = c as T; return ${all("x")} } return "other"`)
    way(`given_${p}`, `const { ${p} } = c as T; return ${p} ?? "-"`)
  }
  into.forEach((m, j) => {
    const one = read("x", [m])
    way(`toMember_${j}`, `const x = c as T${j}; return ${one}`, undefined, (v) => isOf(v, m))
    way(`toMemberTwice_${j}`, `const x = (c as T) as T${j}; return ${one}`, undefined, (v) => isOf(v, m))
  })
  from.forEach((m, i) => {
    way(`memberCast_${i}`, `const s: S${i} = ${valueText(m, i)}; const x = s as T; return ${all("x")}`, undefined, () => isT(m))
    way(`memberOfS_${i}`, `const x = (c as S${i}) as T; return ${all("x")}`, undefined, (v) => isT(v) && isOf(v, m))
  })
  return { name, lines, runs }
}
