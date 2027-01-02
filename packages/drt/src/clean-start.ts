/** The environment for what runs code of the program or of its packages (T-P6-867): without the options for Node of who started ts-lean. A file that they load first
 * (`--require`) is no part of the program, and what it changes would count as the program's. All else stays, since a program can read it. */
export function withoutNodeOptions(env: Readonly<Record<string, string | undefined>>): Readonly<Record<string, string | undefined>> {
  const { NODE_OPTIONS: _, ...own } = env
  return own
}

/** All options of a worker (T-P6-867). None comes from who started ts-lean (see `withoutNodeOptions` too): a file that they load first (`--require`) runs in each
 * worker too, and what it changes there is no part of the program. A module and its library can be TypeScript. And the call that a fault comes from is known
 * without a cost to the program (T-P6-604) by an option that Node 22 and 23 take and later ones have on. */
export const workerFlags = (known: ReadonlySet<string> = (process as unknown as { readonly allowedNodeEnvironmentFlags: ReadonlySet<string> }).allowedNodeEnvironmentFlags): readonly string[] => ["--no-warnings", "--experimental-strip-types", "--experimental-async-context-frame"].filter((flag) => known.has(flag))
