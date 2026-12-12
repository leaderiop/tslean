// T-P0-75: explicit-stack walks with an identity-keyed visited set, the admitted form.

export interface Node {
  readonly name: string;
  readonly tags: ReadonlyArray<string>;
  readonly next: ReadonlyArray<Node>;
}

/** `roleNames`' shape: pop, skip undefined, skip visited, mark, collect, push the successors. */
export const names = (self: Node): ReadonlySet<string> => {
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

  return out;
};

export interface Perm {
  readonly resource: string;
  readonly action: string;
}

export interface Role {
  readonly perms: ReadonlyArray<Perm>;
  readonly meta: { readonly parents: ReadonlyArray<Role> };
}

const keyOf = (p: Perm): string => `${p.resource}:${p.action}`;

/** `flattenPermissions`' shape: a call in the added value, a nested `for…of`, successors through a field chain. */
export const keys = (self: Role): ReadonlySet<string> => {
  const out = new Set<string>();
  const seen = new Set<Role>();
  const stack: Array<Role> = [self];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    for (const p of current.perms) out.add(keyOf(p));
    for (const parent of current.meta.parents) stack.push(parent);
  }

  return out;
};

/** Two result sets (a string and a boolean one), a parameter read in a visit, and a successor's own field pushed. */
export const twoResults = (self: Node, prefix: string): boolean => {
  const named = new Set<string>();
  const leaf = new Set<boolean>();
  const seen = new Set<Node>();
  const stack: Array<Node> = [self];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) continue;
    if (seen.has(current)) continue;
    seen.add(current);
    named.add(prefix + current.name);
    leaf.add(current.next.length === 0);
    for (const tag of current.tags) named.add(tag);
    for (const n of current.next) for (const m of n.next) stack.push(m);
    for (const n of current.next) stack.push(n);
  }

  return named.has(prefix) && leaf.has(true);
};
