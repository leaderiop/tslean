/* Walks over the calls and the types of a program (T-P6-410). A chain of either can be as long as the program, so none of them uses
 * the stack, and each visits an edge once. */

/** The strongly connected components of the graph (Tarjan), callees before callers, each in the order its nodes leave the stack: `nodes`
 * are visited in the given order and `successors` in the order they are returned. A successor that is not in `nodes` is ignored. */
export function stronglyConnected<N extends string | object>(nodes: Iterable<N>, successors: (node: N) => Iterable<N>): N[][] {
  interface Visit {
    readonly node: N
    readonly at: number
    readonly next: Iterator<N>
    low: number
  }
  const known = new Set(nodes)
  const index = new Map<N, number>()
  const stack: N[] = []
  const onStack = new Set<N>()
  const groups: N[][] = []
  const enter = (node: N): Visit => {
    const at = index.size
    index.set(node, at)
    stack.push(node)
    onStack.add(node)
    return { node, at, next: successors(node)[Symbol.iterator](), low: at }
  }
  for (const root of known) {
    if (index.has(root)) continue
    const open = [enter(root)]
    for (let visit = open.at(-1); visit !== undefined; visit = open.at(-1)) {
      const { done, value: node } = visit.next.next()
      if (done !== true) {
        if (!known.has(node)) continue
        if (!index.has(node)) open.push(enter(node))
        else if (onStack.has(node)) visit.low = Math.min(visit.low, index.get(node)!)
        continue
      }
      open.pop()
      const caller = open.at(-1)
      if (caller !== undefined) caller.low = Math.min(caller.low, visit.low)
      if (visit.low !== visit.at) continue
      const group: N[] = []
      for (let node = stack.pop(); node !== undefined; node = node === visit.node ? undefined : stack.pop()) {
        onStack.delete(node)
        group.push(node)
      }
      groups.push(group)
    }
  }
  return groups
}

/** Asks what a node and all that it has a way to say together: `own` of each of them, joined. Whoever asks, each node is read once and its answer
 * kept, so the list of what is reached, which is as long as the square of a chain, is never made. `join` gets one answer or more, in no order,
 * and an answer can be among them twice. */
export function joinedOver<F>(successors: (node: string) => Iterable<string>, own: (node: string) => F, join: (answers: readonly F[]) => F): (node: string) => F {
  const known = new Map<string, F>()
  return (node) => {
    const found = new Set(known.has(node) ? [] : [node])
    // A set is walked with what is added to it on the way.
    for (const at of found) for (const next of successors(at)) if (!known.has(next)) found.add(next)
    for (const group of stronglyConnected(found, successors)) {
      // What the group leads to is known by now, and its own members are not.
      const answers = group.flatMap((member) => [own(member), ...[...successors(member)].filter((next) => known.has(next)).map((next) => known.get(next)!)])
      const joined = join(answers)
      for (const member of group) known.set(member, joined)
    }
    return known.get(node)!
  }
}

/** `found`, with each of `nodes` that has a way over `successors` to one of them added to it. */
export function addReaching(found: Set<string>, nodes: Iterable<string>, successors: (node: string) => Iterable<string>): Set<string> {
  const users = new Map<string, string[]>()
  for (const node of nodes) {
    for (const used of successors(node)) {
      const known = users.get(used)
      if (known === undefined) users.set(used, [node])
      else known.push(node)
    }
  }
  // A set is walked with what is added to it on the way.
  for (const node of found) for (const user of users.get(node) ?? []) found.add(user)
  return found
}

/** `roots` and all they mention, each once and after what it mentions: in the order a walk down from each root leaves them. */
export function mentionedFirst(roots: Iterable<string>, mentions: (node: string) => Iterable<string>): string[] {
  const met = new Set<string>()
  const ordered: string[] = []
  for (const root of roots) {
    if (met.has(root)) continue
    met.add(root)
    const open = [{ node: root, next: mentions(root)[Symbol.iterator]() }]
    for (let visit = open.at(-1); visit !== undefined; visit = open.at(-1)) {
      const { done, value: node } = visit.next.next()
      if (done === true) {
        ordered.push(visit.node)
        open.pop()
      } else if (!met.has(node)) {
        met.add(node)
        open.push({ node, next: mentions(node)[Symbol.iterator]() })
      }
    }
  }
  return ordered
}

/** The facts of `nodes`, each found by rounds over them all until none changes: `visit` finds the fact of a node anew, calls `reads` with
 * each node whose fact it asks for, and answers whether its own changed. A round visits only the nodes that read one which changed since
 * their last visit; every other visit would change nothing. So the changes come in the order of the full rounds, and the cost
 * grows with the reads and not with the nodes times the length of a chain. */
export function settle<N>(nodes: Iterable<N>, visit: (node: N, reads: (other: N) => void) => boolean): void {
  settleFacts<N, N>(nodes, (node, reads) => (visit(node, reads) ? [node] : []))
}

/** {@link settle} where the facts are not the nodes' own: `visit` calls `reads` with each fact it asks for, and answers those that changed. */
export function settleFacts<N, F>(nodes: Iterable<N>, visit: (node: N, reads: (fact: F) => void) => Iterable<F>): void {
  const order = [...new Set(nodes)]
  const readers = new Map<F, Set<number>>()
  let round = new Queue(order.map((_, i) => i))
  for (let next = new Queue([]); round.size > 0; round = next, next = new Queue([])) {
    for (let at = round.take(); at !== undefined; at = round.take()) {
      const reader = at
      const changed = visit(order[reader]!, (fact) => {
        const known = readers.get(fact)
        if (known === undefined) readers.set(fact, new Set([reader]))
        else known.add(reader)
      })
      // One before it, or itself, had its turn in this round.
      for (const fact of changed) for (const one of readers.get(fact) ?? []) (one > reader ? round : next).add(one)
    }
  }
}

/** Numbers, the least first (a binary heap), each taken once however often it is added. */
class Queue {
  readonly #heap: number[]
  readonly #added: Set<number>
  /** `sorted` ascends, so it is a heap. */
  constructor(sorted: number[]) {
    this.#heap = sorted
    this.#added = new Set(sorted)
  }
  get size(): number {
    return this.#heap.length
  }
  add(value: number): void {
    if (this.#added.has(value)) return
    this.#added.add(value)
    const heap = this.#heap
    let at = heap.length
    heap.push(value)
    while (at > 0) {
      const above = (at - 1) >> 1
      if (heap[above]! <= value) break
      heap[at] = heap[above]!
      at = above
    }
    heap[at] = value
  }
  take(): number | undefined {
    const heap = this.#heap
    const least = heap[0]
    const value = heap.pop()
    if (least === undefined || value === undefined) return undefined
    if (heap.length === 0) return least
    let at = 0
    for (;;) {
      let below = 2 * at + 1
      if (below + 1 < heap.length && heap[below + 1]! < heap[below]!) below++
      if (below >= heap.length || heap[below]! >= value) break
      heap[at] = heap[below]!
      at = below
    }
    heap[at] = value
    return least
  }
}

/** A walk written as a recursion that does not use the stack for it: where it goes deeper than the program may be long, it says so with
 * {@link deeper}, and {@link walked} keeps what waits in a list. */
export type Walk<T> = Generator<Walk<unknown>, T, unknown>

/** What `walk` answers, which nests in this one without a frame of the stack. */
export function* deeper<T>(walk: Walk<T>): Walk<T> {
  return (yield walk) as T
}

/** What `walk` answers, or what it throws. */
export function walked<T>(walk: Walk<T>): T {
  const open: Walk<unknown>[] = [walk]
  let answer: unknown
  let failure: { readonly error: unknown } | undefined
  for (let top = open.at(-1); top !== undefined; top = open.at(-1)) {
    try {
      const step: IteratorResult<Walk<unknown>, unknown> = failure === undefined ? top.next(answer) : top.throw(failure.error)
      failure = undefined
      if (step.done === true) {
        open.pop()
        answer = step.value
      } else open.push(step.value)
    } catch (error) {
      open.pop()
      failure = { error }
    }
  }
  if (failure !== undefined) throw failure.error
  return answer as T
}

/** The text of `root`, whatever its depth: `spell` answers what a part is written as, its own texts and the parts between them, in order. */
export function textOf<P extends object>(root: P, spell: (part: P) => readonly (string | P)[]): string {
  const out: string[] = []
  const left: (string | P)[] = [root]
  for (let next = left.pop(); next !== undefined; next = left.pop()) {
    if (typeof next === "string") out.push(next)
    else {
      const pieces = spell(next)
      for (let i = pieces.length - 1; i >= 0; i -= 1) left.push(pieces[i]!)
    }
  }
  return out.join("")
}

/** `open`, the `parts` of a list with a comma between them, and `close`. */
export function* listed<P>(open: string, parts: Iterable<readonly (string | P)[]>, close: string, comma: string): Iterable<string | P> {
  yield open
  let first = true
  for (const part of parts) {
    if (!first) yield comma
    first = false
    yield* part
  }
  yield close
}
