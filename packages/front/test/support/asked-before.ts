import { SyntaxKind } from "../../src/tsapi.ts"
import type { CheckerProcess, Node } from "../../src/tsapi.ts"

type Snapshot = ReturnType<CheckerProcess["updateSnapshot"]>
type Project = ReturnType<Snapshot["getProjects"]>[number]

/** A start of checkers (`startCheckersWith`) whose checkers were asked, before the product asks anything, for the symbol and the type of
 * each node of the program's own files, and for the signature of each call, from the last node to the first (T-P6-605). */
export function reversedFirst(): { readonly start: (cwd: string, start: () => CheckerProcess) => CheckerProcess; readonly questions: () => number } {
  let questions = 0
  const ask = (question: () => unknown): void => {
    questions++
    try {
      question()
    } catch {
      // The checker panics on a few nodes, in any order; the product meets that panic too.
    }
  }
  const askAll = ({ program, checker, rootFiles }: Project): void => {
    const nodes: Node[] = []
    for (const file of rootFiles) {
      if (!/\.d\.[cm]?ts$/.test(file)) program.getSourceFile(file)?.forEachChild(function visit(node: Node) {
        nodes.push(node)
        node.forEachChild(visit)
      })
    }
    for (const node of nodes.reverse()) {
      ask(() => checker.getTypeAtLocation(node))
      ask(() => checker.getSymbolAtLocation(node))
      if (node.kind === SyntaxKind.CallExpression || node.kind === SyntaxKind.NewExpression) ask(() => checker.getResolvedSignature(node))
    }
  }
  return {
    questions: () => questions,
    start: (_cwd, start) => {
      const process = start()
      return {
        get client() {
          return process.client
        },
        updateSnapshot: (opening) => {
          const snapshot = process.updateSnapshot(opening)
          for (const project of snapshot.getProjects()) askAll(project)
          return snapshot
        },
        parseConfigFile: (path) => process.parseConfigFile(path),
        clearSourceFileCache: () => process.clearSourceFileCache(),
        close: () => process.close(),
      }
    },
  }
}
