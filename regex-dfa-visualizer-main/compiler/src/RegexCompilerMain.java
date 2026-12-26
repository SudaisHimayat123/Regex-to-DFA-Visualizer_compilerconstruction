import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java_cup.runtime.Symbol;

/**
 * CLI Driver connecting JFlex-generated RegexScanner and Java CUP-generated
 * RegexParser.
 *
 * Pipeline executed:
 * Input Regex -> RegexScanner (JFlex) -> Tokens -> RegexParser (Java CUP) ->
 * AST JSON
 *
 * Usage:
 * java -Dfile.encoding=UTF-8 -cp ... RegexCompilerMain "(a|b)*abb"
 * echo "(a|b)*abb" | java -Dfile.encoding=UTF-8 -cp ... RegexCompilerMain
 * --stdin
 */
public class RegexCompilerMain {
    public static void main(String[] args) throws Exception {
        PrintStream out = new PrintStream(System.out, true, StandardCharsets.UTF_8);

        String rawInput = "";
        if (args.length > 0 && "--stdin".equals(args[0])) {
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
                char[] buf = new char[1024];
                int n;
                while ((n = br.read(buf)) != -1) {
                    sb.append(buf, 0, n);
                }
            }
            rawInput = sb.toString();
            // Strip a single trailing newline if piped from CLI
            if (rawInput.endsWith("\r\n"))
                rawInput = rawInput.substring(0, rawInput.length() - 2);
            else if (rawInput.endsWith("\n"))
                rawInput = rawInput.substring(0, rawInput.length() - 1);
        } else if (args.length > 0) {
            rawInput = args[0];
        }

        out.println(compileToJson(rawInput));
    }

    public static String compileToJson(String rawInput) {
        ASTNode.resetIds();
        String trimmed = rawInput == null ? "" : rawInput.trim();

        if (trimmed.isEmpty()) {
            CompilerException emptyErr = CompilerException.lexical(
                    "Expression is empty. Enter a regular expression to scan.",
                    1,
                    0,
                    0,
                    "");
            return buildLexicalErrorJson(trimmed, emptyErr);
        }

        // Phase 1: Run JFlex-generated RegexScanner across entire input to collect all
        // tokens & lexical errors
        RegexScanner lexScanner = new RegexScanner(new StringReader(rawInput));
        try {
            while (true) {
                Symbol tok = lexScanner.next_token();
                if (tok == null || tok.sym == sym.EOF)
                    break;
            }
        } catch (CompilerException lexErr) {
            return buildLexicalErrorJson(trimmed, lexErr);
        } catch (Exception ex) {
            CompilerException lexErr = CompilerException.lexical(
                    "Unexpected scanner failure: " + ex.getMessage(),
                    1,
                    0,
                    0,
                    "");
            return buildLexicalErrorJson(trimmed, lexErr);
        }

        List<TokenRecord> tokens = lexScanner.getEmittedTokens();
        List<String> alphabet = lexScanner.getDetectedAlphabet();

        // Phase 2: Feed a JFlex RegexScanner directly into the Java CUP RegexParser to
        // build the AST
        ASTNode.resetIds();
        RegexScanner parseScanner = new RegexScanner(new StringReader(rawInput));
        RegexParser parser = new RegexParser(parseScanner);

        try {
            Symbol parseResult = parser.parse();
            ASTNode ast = (ASTNode) parseResult.value;
            if (ast == null) {
                CompilerException synErr = CompilerException.syntax(
                        "Syntax error: parser produced an empty AST.",
                        1,
                        0,
                        0,
                        "",
                        "EOF");
                return buildSyntaxErrorJson(trimmed, tokens, alphabet, synErr);
            }
            return buildSuccessJson(trimmed, tokens, alphabet, ast);
        } catch (CompilerException synErr) {
            return buildSyntaxErrorJson(trimmed, tokens, alphabet, synErr);
        } catch (Exception ex) {
            CompilerException synErr = CompilerException.syntax(
                    "Syntax error: " + (ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName()),
                    1,
                    0,
                    0,
                    "",
                    "ERROR");
            return buildSyntaxErrorJson(trimmed, tokens, alphabet, synErr);
        }
    }

    private static String tokensToJson(List<TokenRecord> tokens) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < tokens.size(); i++) {
            if (i > 0)
                sb.append(",");
            sb.append(tokens.get(i).toJson());
        }
        sb.append("]");
        return sb.toString();
    }

    private static String stringListToJson(List<String> list) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < list.size(); i++) {
            if (i > 0)
                sb.append(",");
            sb.append(JsonUtil.str(list.get(i)));
        }
        sb.append("]");
        return sb.toString();
    }

    private static String buildLexicalErrorJson(String regex, CompilerException err) {
        return "{"
                + "\"engine\":\"JFlex 1.9.1 + Java CUP v0.11b\","
                + "\"valid\":false,"
                + "\"error\":" + JsonUtil.str(err.getMessage()) + ","
                + "\"errorStage\":\"LEXICAL\","
                + "\"position\":" + err.position + ","
                + "\"line\":" + err.line + ","
                + "\"column\":" + err.column + ","
                + "\"regex\":" + JsonUtil.str(regex) + ","
                + "\"explicitConcat\":\"\","
                + "\"postfix\":\"\","
                + "\"alphabet\":[],"
                + "\"tokens\":[],"
                + "\"ast\":null,"
                + "\"scanner\":{"
                + "\"ok\":false,"
                + "\"tokens\":[],"
                + "\"alphabet\":[],"
                + "\"error\":" + err.toJson()
                + "},"
                + "\"parser\":{"
                + "\"ok\":false,"
                + "\"status\":\"blocked\","
                + "\"ast\":null,"
                + "\"stats\":{\"nodeCount\":0,\"leafCount\":0,\"depth\":0},"
                + "\"postfix\":\"\","
                + "\"explicitConcat\":\"\","
                + "\"textTree\":\"\","
                + "\"error\":null"
                + "}"
                + "}";
    }

    private static String buildSyntaxErrorJson(
            String regex,
            List<TokenRecord> tokens,
            List<String> alphabet,
            CompilerException err) {
        String toksJson = tokensToJson(tokens);
        String alphaJson = stringListToJson(alphabet);
        return "{"
                + "\"engine\":\"JFlex 1.9.1 + Java CUP v0.11b\","
                + "\"valid\":false,"
                + "\"error\":" + JsonUtil.str(err.getMessage()) + ","
                + "\"errorStage\":\"SYNTAX\","
                + "\"position\":" + err.position + ","
                + "\"line\":" + err.line + ","
                + "\"column\":" + err.column + ","
                + "\"regex\":" + JsonUtil.str(regex) + ","
                + "\"explicitConcat\":\"\","
                + "\"postfix\":\"\","
                + "\"alphabet\":" + alphaJson + ","
                + "\"tokens\":" + toksJson + ","
                + "\"ast\":null,"
                + "\"scanner\":{"
                + "\"ok\":true,"
                + "\"tokens\":" + toksJson + ","
                + "\"alphabet\":" + alphaJson + ","
                + "\"error\":null"
                + "},"
                + "\"parser\":{"
                + "\"ok\":false,"
                + "\"status\":\"error\","
                + "\"ast\":null,"
                + "\"stats\":{\"nodeCount\":0,\"leafCount\":0,\"depth\":0},"
                + "\"postfix\":\"\","
                + "\"explicitConcat\":\"\","
                + "\"textTree\":\"\","
                + "\"error\":" + err.toJson()
                + "}"
                + "}";
    }

    private static String buildSuccessJson(
            String regex,
            List<TokenRecord> tokens,
            List<String> alphabet,
            ASTNode ast) {
        String toksJson = tokensToJson(tokens);
        String alphaJson = stringListToJson(alphabet);
        String astJson = ast.toJson();
        String postfix = ast.toPostfix();
        String explicitConcat = ast.toExplicitConcat();
        String textTree = ast.formatTextTree();
        String statsJson = "{\"nodeCount\":" + ast.countNodes()
                + ",\"leafCount\":" + ast.countLeaves()
                + ",\"depth\":" + ast.getDepth() + "}";

        return "{"
                + "\"engine\":\"JFlex 1.9.1 + Java CUP v0.11b\","
                + "\"valid\":true,"
                + "\"error\":null,"
                + "\"errorStage\":null,"
                + "\"position\":null,"
                + "\"line\":null,"
                + "\"column\":null,"
                + "\"regex\":" + JsonUtil.str(regex) + ","
                + "\"explicitConcat\":" + JsonUtil.str(explicitConcat) + ","
                + "\"postfix\":" + JsonUtil.str(postfix) + ","
                + "\"alphabet\":" + alphaJson + ","
                + "\"tokens\":" + toksJson + ","
                + "\"ast\":" + astJson + ","
                + "\"scanner\":{"
                + "\"ok\":true,"
                + "\"tokens\":" + toksJson + ","
                + "\"alphabet\":" + alphaJson + ","
                + "\"error\":null"
                + "},"
                + "\"parser\":{"
                + "\"ok\":true,"
                + "\"status\":\"valid\","
                + "\"ast\":" + astJson + ","
                + "\"stats\":" + statsJson + ","
                + "\"postfix\":" + JsonUtil.str(postfix) + ","
                + "\"explicitConcat\":" + JsonUtil.str(explicitConcat) + ","
                + "\"textTree\":" + JsonUtil.str(textTree) + ","
                + "\"error\":null"
                + "}"
                + "}";
    }
}
