import type { RunnerTestFile, RunnerTestSuite } from "vitest"

/** Of `items`, those that a shared preparation has to make for the rows this run asks for (T-P6-621): all of them in a whole run, one when `-t`
 * names its row. Call it in a `beforeAll` of the `describe` whose rows read the preparation, with the suite that the hook is given
 * (`beforeAll(({}, suite) => …)`): vitest has chosen the rows by then.
 *
 * `title` is the title of the row of an item. A row that is asked for and is none of these titles may read everything, so then all are made: a title
 * that is written in another way than vitest writes it costs time and loses nothing. */
export function askedRows<T>(items: readonly T[], title: (item: T, at: number) => string, suite: Readonly<RunnerTestSuite | RunnerTestFile>): readonly T[] {
  const titles = items.map(title)
  const known = new Set(titles)
  const asked = new Set<string>()
  for (const task of suite.tasks) {
    if (task.mode === "skip" || task.mode === "todo") continue
    if (task.type !== "test" || !known.has(task.name)) return items
    asked.add(task.name)
  }
  return items.filter((_, at) => asked.has(titles[at]!))
}

/** What several rows of a file read: made for the first of them that asks and kept for the others, so a run of a row that reads none of it does not
 * wait (T-P6-621). A preparation that fails is not tried again: each row that asks is red with its error, as after a `beforeAll`. Each row that asks
 * needs the time limit of the preparation, because each can be the first. */
export function onDemand<T>(make: () => Promise<T>): () => Promise<T> {
  let made: Promise<T> | undefined
  return () => (made ??= make())
}
