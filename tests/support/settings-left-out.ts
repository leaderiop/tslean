import { pathToFileURL } from "node:url"
import { settingsText } from "../../scripts/lib/test-record.mjs"

/** What the settings `texts`, the first of them in `file`, let the keys leave out although it may matter: other lines than names of test files and comments, and names in a setting that is not the files of a project. */
export async function wronglyLeftOut(texts: readonly string[], file: string): Promise<{ dropped: number; wrong: string[] }> {
  const dropped = texts.flatMap((text) => {
    const kept = settingsText(text, "tests/no-such.test.ts").split("\n")
    let at = 0
    return text.split("\n").filter((line) => (line === kept[at] ? (at++, false) : true))
  })
  const { default: config } = await import(pathToFileURL(file).href)
  const { projects, ...common } = config.test
  const rest = [{ ...config, test: common }, ...projects.map(({ test: { include: _include, exclude: _exclude, ...others }, ...project }: { test: Record<string, unknown> }) => ({ ...project, test: others }))]
  return {
    dropped: dropped.length,
    wrong: [...dropped.filter((line) => !/^\s*(?:"[\w./-]+\.test\.ts",?\s*(?:\/\/.*)?$|\/\/|\/\*|\*[\s/]|\*$)/.test(line)), ...[...JSON.stringify(rest).matchAll(/"[^"]*\.test\.ts"/g)].map(([name]) => name)],
  }
}
