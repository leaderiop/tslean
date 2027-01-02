/** The environment for what runs code of the program or of its packages (T-P6-867): without the options for Node of who started ts-lean. A file that they load first
 * (`--require`) is no part of the program, and what it changes would count as the program's. All else stays, since a program can read it. */
export function withoutNodeOptions(env: Readonly<Record<string, string | undefined>>): Readonly<Record<string, string | undefined>> {
  const { NODE_OPTIONS: _, ...own } = env
  return own
}
