// tsgoparse — parses a TypeScript file with the official TS 7 Go parser
// (microsoft/TypeScript tsc/internal/parser) and emits the AST as JSON.
//
// Usage: tsgoparse <file.ts>   (JSON AST on stdout; file must be given as an
// absolute, normalized path — the parser rejects relative names)
//
// Node shape:
//   kind     stringer name, "Kind" prefix stripped (e.g. "NumericLiteral")
//   pos      trivia-stripped start offset (core.SkipTrivia)
//   end      exclusive end offset
//   text     semantic text (n.Text(): identifiers/literals WITHOUT quotes)
//   children direct children (nil slots skipped, trivia excluded)
//
// The TypeScript compiler checkout is provided via a go.mod replace directive
// (see go.mod) pointing at a local clone of microsoft/TypeScript (tsc/
// subtree). Canonical source of this file lives in the effect-lean repo; the
// build step copies it into <checkout>/tsc/cmd/tsgoparse (internal packages
// require being in-module) and builds from there.
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/microsoft/TypeScript/tsc/internal/ast"
	"github.com/microsoft/TypeScript/tsc/internal/core"
	"github.com/microsoft/TypeScript/tsc/internal/parser"
	"github.com/microsoft/TypeScript/tsc/internal/scanner"
	"github.com/microsoft/TypeScript/tsc/internal/tspath"
)

type JNode struct {
	Kind     string   `json:"kind"`
	Pos      int      `json:"pos"`
	End      int      `json:"end"`
	Text     string   `json:"text,omitempty"`
	Children []*JNode `json:"children,omitempty"`
}

func kindName(k ast.Kind) string {
	return strings.TrimPrefix(k.String(), "Kind")
}

func conv(n *ast.Node, sourceFile *ast.SourceFile) *JNode {
	j := &JNode{
		Kind: kindName(n.Kind),
		Pos:  scanner.SkipTrivia(sourceFile.Text(), n.Pos()),
		End:  n.End(),
	}
	switch n.Kind {
	case ast.KindIdentifier, ast.KindStringLiteral, ast.KindNumericLiteral,
		ast.KindNoSubstitutionTemplateLiteral, ast.KindTemplateHead,
		ast.KindTemplateMiddle, ast.KindTemplateTail, ast.KindPrivateIdentifier,
		ast.KindBigIntLiteral, ast.KindRegularExpressionLiteral:
		j.Text = n.Text()
	}
	for child := range n.IterChildren() {
		if child == nil {
			continue
		}
		j.Children = append(j.Children, conv(child, sourceFile))
	}
	return j
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: tsgoparse <file.ts>")
		os.Exit(4)
	}
	fileName := os.Args[1]
	data, err := os.ReadFile(fileName)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(4)
	}
	abs, err := filepath.Abs(fileName)
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(4)
	}
	opts := ast.SourceFileParseOptions{
		FileName: abs,
		Path:     tspath.Path(abs),
	}
	sf := parser.ParseSourceFile(opts, string(data), core.ScriptKindTS)
	root := conv(sf.AsNode(), sf)
	enc := json.NewEncoder(os.Stdout)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(root); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(4)
	}
}
