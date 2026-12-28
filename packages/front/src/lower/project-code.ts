import type { SourceFile } from "../tsapi.ts"

/**
 * The code of the project: what every search for "does some code of this program do that?" looks through (EL-COMP-005 §2.1).
 *
 * It is every source file that the configuration opens or that one of them imports, whoever imports it, whichever unit of it the program
 * calls, and whichever module is extracted (`onlyModule`): so a module extracted alone gets the answer it gets in its project. No narrowing
 * by "who can reach it": a value is handed on without an import and without a name.
 *
 * It does not see declaration files, the code of packages (`project.ts` leaves both out of the sources, or their bodies are not there), files
 * outside the configuration, and code that is loaded at run time. A claim that rests on such a search says so.
 */
export function projectCode(sourceFiles: readonly SourceFile[]): readonly SourceFile[] {
  return sourceFiles.filter((file) => !file.isDeclarationFile).sort((a, b) => a.fileName.localeCompare(b.fileName))
}
