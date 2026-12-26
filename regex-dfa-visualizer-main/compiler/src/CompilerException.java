/**
 * Compiler frontend exceptions distinguishing Lexical (JFlex) vs Syntax (Java CUP) errors.
 */
public class CompilerException extends RuntimeException {
    public final String stage; // "LEXICAL" or "SYNTAX"
    public final int line;
    public final int column;
    public final int position;
    public final String lexeme;
    public final String tokenType;

    public CompilerException(
        String stage,
        String message,
        int line,
        int column,
        int position,
        String lexeme,
        String tokenType
    ) {
        super(message);
        this.stage = stage;
        this.line = line;
        this.column = column;
        this.position = position;
        this.lexeme = lexeme;
        this.tokenType = tokenType;
    }

    public static CompilerException lexical(String message, int line, int column, int position, String lexeme) {
        return new CompilerException("LEXICAL", message, line, column, position, lexeme, null);
    }

    public static CompilerException syntax(String message, int line, int column, int position, String lexeme, String tokenType) {
        return new CompilerException("SYNTAX", message, line, column, position, lexeme, tokenType);
    }

    public String toJson() {
        return "{"
            + "\"stage\":" + JsonUtil.str(stage) + ","
            + "\"message\":" + JsonUtil.str(getMessage()) + ","
            + "\"line\":" + line + ","
            + "\"column\":" + column + ","
            + "\"position\":" + position + ","
            + "\"lexeme\":" + JsonUtil.str(lexeme) + ","
            + "\"tokenType\":" + JsonUtil.str(tokenType)
            + "}";
    }
}
