/**
 * Structured lexical token emitted by the JFlex-generated RegexScanner.
 */
public class TokenRecord {
    public final int id;
    public final String type;
    public final String lexeme;
    public final int line;
    public final int column;
    public final int position;
    public final int endPosition;

    public TokenRecord(int id, String type, String lexeme, int line, int column, int position) {
        this.id = id;
        this.type = type;
        this.lexeme = lexeme;
        this.line = line;
        this.column = column;
        this.position = position;
        this.endPosition = position + (lexeme != null && !"EOF".equals(type) ? lexeme.length() : 0);
    }

    public String toJson() {
        return "{"
            + "\"id\":" + id + ","
            + "\"type\":" + JsonUtil.str(type) + ","
            + "\"lexeme\":" + JsonUtil.str(lexeme) + ","
            + "\"line\":" + line + ","
            + "\"column\":" + column + ","
            + "\"position\":" + position + ","
            + "\"endPosition\":" + endPosition
            + "}";
    }
}
