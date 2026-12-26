"""
Scanner (Lexical Analyzer) for the Regex-to-DFA Compiler Pipeline.

Responsibilities:
  - Read a regular expression string as Unicode code points.
  - Perform lexical analysis and classify characters into structured tokens:
      SYMBOL   : [a-zA-Z0-9_]
      EPSILON  : ε (U+03B5)
      UNION    : |
      STAR     : *
      PLUS     : +
      OPTIONAL : ?
      LPAREN   : (
      RPAREN   : )
      CONCAT   : implicit concatenation operator inserted between adjacent atoms
      EOF      : end-of-input sentinel
  - Track 0-based character positions for precise lexical and syntax error reporting.
  - Detect invalid characters, unexpected whitespace, and empty input as LexicalError.
"""

from __future__ import annotations

import json
import sys
from dataclasses import dataclass, asdict
from enum import Enum
from typing import List, Set


EPSILON = "ε"


class TokenType(str, Enum):
    SYMBOL = "SYMBOL"
    EPSILON = "EPSILON"
    UNION = "UNION"
    CONCAT = "CONCAT"
    STAR = "STAR"
    PLUS = "PLUS"
    OPTIONAL = "OPTIONAL"
    LPAREN = "LPAREN"
    RPAREN = "RPAREN"
    EOF = "EOF"


@dataclass(frozen=True)
class Token:
    id: int
    type: TokenType
    lexeme: str
    position: int
    end_position: int
    implicit: bool = False

    def to_dict(self) -> dict:
        d = asdict(self)
        d["type"] = self.type.value
        return d


class LexicalError(Exception):
    """Raised when the scanner encounters an invalid character or malformed token."""

    def __init__(self, message: str, position: int, lexeme: str = "") -> None:
        super().__init__(message)
        self.stage = "LEXICAL"
        self.message = message
        self.position = position
        self.lexeme = lexeme

    def to_dict(self) -> dict:
        return {
            "stage": self.stage,
            "message": self.message,
            "position": self.position,
            "lexeme": self.lexeme,
        }


# Token types that can END a factor/atom (left side of implicit concatenation)
_CAN_END_EXPR: Set[TokenType] = {
    TokenType.SYMBOL,
    TokenType.EPSILON,
    TokenType.RPAREN,
    TokenType.STAR,
    TokenType.PLUS,
    TokenType.OPTIONAL,
}

# Token types that can START a factor/atom (right side of implicit concatenation)
_CAN_START_EXPR: Set[TokenType] = {
    TokenType.SYMBOL,
    TokenType.EPSILON,
    TokenType.LPAREN,
}

_SINGLE_CHAR_TOKENS = {
    "|": TokenType.UNION,
    "*": TokenType.STAR,
    "+": TokenType.PLUS,
    "?": TokenType.OPTIONAL,
    "(": TokenType.LPAREN,
    ")": TokenType.RPAREN,
    EPSILON: TokenType.EPSILON,
}


def _is_valid_symbol(ch: str) -> bool:
    """Valid operand literals: ASCII letters, digits, or underscore."""
    return ("a" <= ch <= "z") or ("A" <= ch <= "Z") or ("0" <= ch <= "9") or ch == "_"


class Scanner:
    """Lexical analyzer converting a raw regex string into a token stream."""

    def __init__(self, source: str) -> None:
        if not isinstance(source, str):
            raise LexicalError("Regular expression input must be a string.", 0)
        self.source = source

    def scan(self, insert_implicit_concat: bool = True) -> List[Token]:
        """
        Tokenizes the input regular expression.

        Args:
            insert_implicit_concat: If True, inserts explicit CONCAT tokens
                between adjacent expressions where concatenation is implied.

        Returns:
            Ordered list of Token objects ending with an EOF token.

        Raises:
            LexicalError: If input is empty or contains invalid characters.
        """
        if len(self.source.strip()) == 0:
            raise LexicalError(
                "Expression is empty. Enter a regular expression to scan.",
                position=0,
                lexeme="",
            )

        raw_tokens: List[Token] = []
        chars = list(self.source)

        # Strip leading/trailing whitespace only if we preserve original index offsets
        start_idx = 0
        end_idx = len(chars)
        while start_idx < end_idx and chars[start_idx].isspace():
            start_idx += 1
        while end_idx > start_idx and chars[end_idx - 1].isspace():
            end_idx -= 1

        token_id = 0
        for i in range(start_idx, end_idx):
            ch = chars[i]

            if ch.isspace():
                raise LexicalError(
                    f"Invalid whitespace character at position {i}. Remove spaces inside the regular expression.",
                    position=i,
                    lexeme=ch,
                )

            if ch == ".":
                raise LexicalError(
                    f"Invalid character '.' at position {i}. Concatenation is implicit and inserted automatically by the scanner.",
                    position=i,
                    lexeme=ch,
                )

            if ch in _SINGLE_CHAR_TOKENS:
                tok_type = _SINGLE_CHAR_TOKENS[ch]
                raw_tokens.append(
                    Token(
                        id=token_id,
                        type=tok_type,
                        lexeme=ch,
                        position=i,
                        end_position=i + 1,
                        implicit=False,
                    )
                )
                token_id += 1
            elif _is_valid_symbol(ch):
                raw_tokens.append(
                    Token(
                        id=token_id,
                        type=TokenType.SYMBOL,
                        lexeme=ch,
                        position=i,
                        end_position=i + 1,
                        implicit=False,
                    )
                )
                token_id += 1
            else:
                raise LexicalError(
                    f"Invalid character '{ch}' at position {i}. Allowed operands: a-z, A-Z, 0-9, _, ε; operators: |, *, +, ?, (, ).",
                    position=i,
                    lexeme=ch,
                )

        if not insert_implicit_concat:
            raw_tokens.append(
                Token(
                    id=len(raw_tokens),
                    type=TokenType.EOF,
                    lexeme="EOF",
                    position=end_idx,
                    end_position=end_idx,
                    implicit=False,
                )
            )
            return raw_tokens

        # Insert implicit CONCAT tokens where required
        final_tokens: List[Token] = []
        seq_id = 0
        for idx, tok in enumerate(raw_tokens):
            final_tokens.append(
                Token(
                    id=seq_id,
                    type=tok.type,
                    lexeme=tok.lexeme,
                    position=tok.position,
                    end_position=tok.end_position,
                    implicit=False,
                )
            )
            seq_id += 1

            if idx + 1 < len(raw_tokens):
                nxt = raw_tokens[idx + 1]
                if tok.type in _CAN_END_EXPR and nxt.type in _CAN_START_EXPR:
                    final_tokens.append(
                        Token(
                            id=seq_id,
                            type=TokenType.CONCAT,
                            lexeme=".",
                            position=nxt.position,
                            end_position=nxt.position,
                            implicit=True,
                        )
                    )
                    seq_id += 1

        final_tokens.append(
            Token(
                id=seq_id,
                type=TokenType.EOF,
                lexeme="EOF",
                position=end_idx,
                end_position=end_idx,
                implicit=False,
            )
        )
        return final_tokens


def scan_regex(source: str, insert_implicit_concat: bool = True) -> List[Token]:
    """Convenience function to scan a regular expression string into tokens."""
    return Scanner(source).scan(insert_implicit_concat=insert_implicit_concat)


def extract_alphabet(tokens: List[Token]) -> List[str]:
    """Extracts sorted unique alphabet symbols Σ from tokens (excluding ε)."""
    return sorted({tok.lexeme for tok in tokens if tok.type == TokenType.SYMBOL})


if __name__ == "__main__":
    expr = sys.argv[1] if len(sys.argv) > 1 else "(a|b)*abb"
    try:
        toks = scan_regex(expr)
        print(
            json.dumps(
                {
                    "regex": expr,
                    "alphabet": extract_alphabet(toks),
                    "tokens": [t.to_dict() for t in toks],
                },
                ensure_ascii=False,
                indent=2,
            )
        )
    except LexicalError as err:
        print(json.dumps({"error": err.to_dict()}, ensure_ascii=False, indent=2), file=sys.stderr)
        sys.exit(1)
