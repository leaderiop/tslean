// T-P0-75: explicit-stack walks whose visited set is NOT dropped: each keeps the `Set<Node>` and stays TSL-E304
// (or is refused earlier by another rule, named in the test).

export interface Node {
  readonly name: string;
  readonly weight: number;
  readonly next: ReadonlyArray<Node>;
}

/** Pushes `current` itself back: the model would walk it forever, JavaScript skips it. */
export const pushesCurrent = (self: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    stack.push(current);
  }
  return out;
};

/** Pushes a parameter: not a sub-value of `current`. */
export const pushesParam = (self: Node, other: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    stack.push(other);
  }
  return out;
};

/** Pushes the elements of a parameter's list: bound by a `for…of` whose iterable is no sub-value. */
export const pushesParamElements = (self: Node, others: ReadonlyArray<Node>): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    for (const o of others) stack.push(o);
  }
  return out;
};

/** A number result set: the model's `add` of a present fractional number fails. */
export const numberResult = (self: Node): ReadonlySet<number> => {
  const out = new Set<number>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.weight);
    for (const n of current.next) stack.push(n);
  }
  return out;
};

/** A list result: a second visit of a node appends its name again. */
export const listResult = (self: Node): ReadonlyArray<string> => {
  const out: Array<string> = [];
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.push(current.name);
    for (const n of current.next) stack.push(n);
  }
  return out;
};

/** A counter: the number of visits is observable. */
export const countsVisits = (self: Node): number => {
  let visits = 0;
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    visits = visits + 1;
    for (const n of current.next) stack.push(n);
  }
  return visits;
};

/** The added value reads the result set: a visit depends on the visits before it. */
export const readsResult = (self: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name + String(out.size));
    for (const n of current.next) stack.push(n);
  }
  return out;
};

/** The visited set is read after the walk. */
export const readsSeenAfter = (self: Node): boolean => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    for (const n of current.next) stack.push(n);
  }
  return seen.has(self);
};

/** A queue (`shift`), not a stack: first-in-first-out. */
export const queueWalk = (self: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const queue: Array<Node> = [self];
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    for (const n of current.next) queue.push(n);
  }
  return out;
};

/** The walk leaves early: how far it got is observable. */
export const breaksOut = (self: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    if (current.name === "stop") break;
    out.add(current.name);
    for (const n of current.next) stack.push(n);
  }
  return out;
};

/** The visit comes before the guard. */
export const visitsBeforeGuard = (self: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    out.add(current.name);
    if (seen.has(current)) continue;
    seen.add(current);
    for (const n of current.next) stack.push(n);
  }
  return out;
};

/** The stack is read after the walk. */
export const readsStackAfter = (self: Node): number => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    for (const n of current.next) stack.push(n);
  }
  return stack.length + out.size;
};

/** The visited set starts with an element. */
export const seededSeen = (self: Node, skip: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>([skip]);
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    for (const n of current.next) stack.push(n);
  }
  return out;
};

/** A labelled loop. */
export const labelled = (self: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  walk: while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    for (const n of current.next) stack.push(n);
  }
  return out;
};

/** A local binding inside the visit. */
export const letInVisit = (self: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    const name = current.name;
    out.add(name);
    for (const n of current.next) stack.push(n);
  }
  return out;
};

/** A `do … while`: the same walk, kept narrow. */
export const doWhileWalk = (self: Node): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];
  do {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    out.add(current.name);
    for (const n of current.next) stack.push(n);
  } while (stack.length > 0);
  return out;
};

