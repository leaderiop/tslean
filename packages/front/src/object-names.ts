/** The places an object can be in, and the ways between them (T-P6-302; `foreign-reach.ts`). */
import { pushAll } from "@ts-lean/tsir"
import type { Body } from "./function-sources.ts"

export interface Edge {
  readonly to: Node | Names
  /** The body the use is in; `null` for one a function of the program makes after the call that gives it the object. */
  readonly body: Body | null
  /** How the object gets out, on an edge to the outside. */
  readonly how?: string
}
/** A place an object can be in. */
export class Node {
  readonly out: Edge[] = []
  readonly in: Node[] = []
  /** Every name of an object that a value was written into, when this place is one. */
  names: Names | undefined
  readonly #to = new Map<Node | Names, Set<Body | null>>()
  /** Another name of the object is outside: a parameter, a module constant, or a value code outside made. */
  readonly foreign: boolean
  constructor(foreign = false) {
    this.foreign = foreign
  }
  /** Whether the edge is new. */
  add(edge: Edge): boolean {
    const bodies = this.#to.get(edge.to) ?? new Set()
    if (bodies.has(edge.body)) return false
    this.#to.set(edge.to, bodies.add(edge.body))
    this.out.push(edge)
    if (edge.to instanceof Names) edge.to.hold(this)
    else {
      edge.to.in.push(this)
      edge.to.names?.follow(this)
    }
    return true
  }
}

/** The names of an object that values are written into: `node`, and every place that came to it, by an edge or because it was itself
 * written into one of them. A value written there has one way to them all, and not one to each: a list that n values are written into
 * would have n ways to each of n values. The value is an operand of the one write: no other place, and nothing is written into it by name.
 *
 * No way is missing. In accepted programs none too many was found (T-P6-556: 4,531 searches in 594 generated programs); that is measured and not
 * proven, and one would be an assumption too many, never one too few. A write through a name of an object is
 * refused when its result is used (TSL-E313), and so is one into an object with a second name: there the write is all that becomes of the value.
 * A write into an object just made is accepted, and its result can be used. Then the value is in the result as well, which is where the object is. */
export class Names {
  readonly node: Node
  /** Those of the places with an edge to `node`. */
  readonly from: Names[] = []
  /** What is written into a place that only code outside has a name of, and the names it is among: no name of the program holds it. */
  #outside: { readonly written: Node[]; readonly among: Names[] } | undefined
  #group = new Group()

  private constructor(node: Node) {
    this.node = node
    this.#outside = node.foreign ? { written: [], among: [] } : undefined
  }
  static of(start: Node): Names {
    if (start.names !== undefined) return start.names
    const names = (start.names = new Names(start))
    // A chain of names can be longer than the stack is deep.
    const found = [names]
    for (const one of found) for (const node of one.node.in) {
      if (node.names === undefined) found.push((node.names = new Names(node)))
      one.#link(node.names)
    }
    return names
  }

  /** What is written into any of these places. */
  get written(): Group | undefined {
    return this.#outside === undefined ? (this.#group = this.#group.root()) : undefined
  }
  hold(value: Node): void {
    if (this.#outside !== undefined) this.#outside.written.push(value)
    else this.#hold(value)
  }
  /** `node` has an edge to this place now. */
  follow(node: Node): void {
    this.#link(Names.of(node))
  }
  #link(from: Names): void {
    this.from.push(from)
    if (from.#outside !== undefined) from.#outside.among.push(this)
    else this.#share(from)
  }
  #hold(value: Node): void {
    this.written!.add(value)
    this.#share(this)
  }
  /** `this` names the place of `place` too: what is written into either of them is in it. */
  #share(place: Names): void {
    const shared: (readonly [Names, Names])[] = [[this, place]]
    for (const [names, by] of shared) {
      const outside = names.#outside
      names.#outside = undefined
      const group = names.written!.join(by.written!)
      for (const value of outside?.written ?? []) group.add(value)
      for (const one of outside?.among ?? []) shared.push([one, names])
      // A value is a name of what another one is written into, not of what it is written into itself. One that is written alone gets no
      // names here: the places that came to it would share what is written into them, and only the value lies between them (T-P6-556).
      for (const value of group.met()) shared.push([names, Names.of(value)])
    }
  }
}
/** What is written into the places of some {@link Names}, all that share a place. */
class Group {
  #values: Node[] = []
  /** Those of the values that {@link met} has not given yet. */
  #alone: Node[] = []
  #in: Group | undefined
  get values(): readonly Node[] {
    return this.#values
  }
  root(): Group {
    let root: Group = this
    while (root.#in !== undefined) root = root.#in
    for (let one: Group = this; one.#in !== undefined; ) [one.#in, one] = [root, one.#in]
    return root
  }
  add(value: Node): void {
    this.#values.push(value)
    this.#alone.push(value)
  }
  /** The values that another one is written beside since the last call. */
  met(): readonly Node[] {
    if (this.#values.length < 2) return []
    const met = this.#alone
    this.#alone = []
    return met
  }
  join(other: Group): Group {
    if (other === this) return this
    const [large, small] = this.#values.length < other.#values.length ? [other, this] : [this, other]
    pushAll(large.#values, small.#values)
    pushAll(large.#alone, small.#alone)
    small.#values = []
    small.#in = large
    return large
  }
}

/** Where a way from a parameter ends, for the calls of the function. `late`: on a way through a body that runs after the call. */
export interface End {
  readonly to: Node
  readonly late: boolean
  readonly how?: string
}
/** Where the ways that lead from `start` end: at `out`, and at each node that `stops` holds of. */
export function endsOf(start: Node, body: Body | undefined, out: Node, stops: (node: Node) => boolean): readonly End[] {
  const ends: End[] = []
  const seen = [new Set<Node | Names | Group>(), new Set<Node | Names | Group>()]
  const next: { readonly node: Node; readonly late: boolean }[] = [{ node: start, late: false }]
  seen[0]!.add(start)
  /** The one value of a group that was not followed yet: the way began there. */
  const skipped = [new Map<Group, Names>(), new Map<Group, Names>()]
  const isNew = (one: Node | Names | Group, late: boolean): boolean => !seen[Number(late)]!.has(one) && seen[Number(late)]!.add(one) !== undefined
  const reach = (to: Node, late: boolean, how: string | undefined): void => {
    if (!isNew(to, late)) return
    if (to === out) ends.push({ to, late, how: how! })
    else if (stops(to)) ends.push({ to, late })
    else next.push({ node: to, late })
  }
  for (const { node, late } of next) for (const edge of node.out) {
    const after = late || edge.body !== body
    if (!(edge.to instanceof Names)) {
      reach(edge.to, after, edge.how)
      continue
    }
    // A value written into an object is in each name of it at once: not in what it came from, unless that is a name by another value.
    const { written } = edge.to
    const alone = written === undefined ? undefined : skipped[Number(after)]!.get(written)
    const names = alone === undefined || alone.node === node ? [edge.to] : [edge.to, alone]
    for (const one of names) {
      if (one.node === node && one !== alone) {
        if (written !== undefined && !seen[Number(after)]!.has(one)) skipped[Number(after)]!.set(written, one)
        continue
      }
      if (!isNew(one, after)) continue
      reach(one.node.foreign ? out : one.node, after, edge.how)
      pushAll(names, one.from)
      if (one.written !== undefined && isNew(one.written, after)) for (const value of one.written.values) {
        // A value that is written alone has no names: it is a way to its own place only.
        if (value.names !== undefined) names.push(value.names)
        else if (value !== node) reach(value, after, edge.how)
      }
    }
  }
  return ends
}
