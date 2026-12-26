/* ============================================================================
 * JFlex Lexical Specification for SigmaX — Regex to DFA Visualizer
 * File: scanner.jflex
 *
 * Generates: RegexScanner.java (implements java_cup.runtime.Scanner)
 * Consumed by: Java CUP generated RegexParser (parser.cup)
 *
 * Recognizes regular expression tokens:
 *   SYMBOL    : [a-zA-Z0-9_]
 *   EPSILON   : ε (U+03B5)
 *   UNION     : |
 *   STAR      : *
 *   PLUS      : +
 *   OPTIONAL  : ?
 *   LPAREN    : (
 *   RPAREN    : )
 *   Whitespace: ignored
 *   Other     : throws CompilerException (LEXICAL error with line/column/offset)
 * ============================================================================ */

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java_cup.runtime.Symbol;

%%

%public
%class RegexScanner
%cup
%unicode
%line
%column
%char

%{
    private final List<TokenRecord> emittedTokens = new ArrayList<>();
    private final Set<String> detectedAlphabet = new TreeSet<>();
    private boolean eofRecorded = false;

    private Symbol emit(int symId, String typeName, Object value, String lexeme) {
        int lineNum = yyline + 1;
        int colNum = yycolumn;
        int charPos = (int) yychar;
        emittedTokens.add(new TokenRecord(emittedTokens.size(), typeName, lexeme, lineNum, colNum, charPos));
        return new Symbol(symId, lineNum, colNum, value);
    }

    public List<TokenRecord> getEmittedTokens() {
        return Collections.unmodifiableList(emittedTokens);
    }

    public List<String> getDetectedAlphabet() {
        return new ArrayList<>(detectedAlphabet);
    }
%}

%eofval{
    int lineNum = yyline + 1;
    int colNum = yycolumn;
    int charPos = (int) yychar;
    if (!eofRecorded) {
        eofRecorded = true;
        emittedTokens.add(new TokenRecord(emittedTokens.size(), "EOF", "EOF", lineNum, colNum, charPos));
    }
    return new Symbol(sym.EOF, lineNum, colNum, "EOF");
%eofval}

/* ─── Lexical Macros ──────────────────────────────────────────────────────── */
WHITESPACE = [ \t\r\n]+
SYMBOL     = [a-zA-Z0-9_]
EPSILON    = \u03B5

%%

/* ─── Token Rules ─────────────────────────────────────────────────────────── */

{WHITESPACE} {
    /* Ignore whitespace between tokens */
}

"|" {
    return emit(sym.UNION, "UNION", "|", "|");
}

"*" {
    return emit(sym.STAR, "STAR", "*", "*");
}

"+" {
    return emit(sym.PLUS, "PLUS", "+", "+");
}

"?" {
    return emit(sym.OPTIONAL, "OPTIONAL", "?", "?");
}

"(" {
    return emit(sym.LPAREN, "LPAREN", "(", "(");
}

")" {
    return emit(sym.RPAREN, "RPAREN", ")", ")");
}

{EPSILON} {
    /* First-class epsilon literal (excluded from alphabet Σ) */
    return emit(sym.EPSILON, "EPSILON", yytext(), yytext());
}

{SYMBOL} {
    String lexeme = yytext();
    detectedAlphabet.add(lexeme);
    return emit(sym.SYMBOL, "SYMBOL", lexeme, lexeme);
}

"." {
    int lineNum = yyline + 1;
    int colNum = yycolumn;
    int charPos = (int) yychar;
    throw CompilerException.lexical(
        "Invalid character '.' at line " + lineNum + ", column " + colNum
            + ". Concatenation is implicit (e.g. ab) and handled by the grammar.",
        lineNum,
        colNum,
        charPos,
        yytext()
    );
}

[^] {
    int lineNum = yyline + 1;
    int colNum = yycolumn;
    int charPos = (int) yychar;
    throw CompilerException.lexical(
        "Invalid character '" + yytext() + "' at line " + lineNum + ", column " + colNum
            + ". Allowed operands: a-z, A-Z, 0-9, _, ε; operators: |, *, +, ?, (, ).",
        lineNum,
        colNum,
        charPos,
        yytext()
    );
}
