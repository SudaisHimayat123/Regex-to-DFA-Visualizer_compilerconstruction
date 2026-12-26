import java.util.ArrayList;
import java.util.List;

/**
 * Abstract Syntax Tree (AST) node constructed by the Java CUP parser (parser.cup)
 * and serialized to JSON for Thompson's NFA Construction and frontend AST rendering.
 */
public class ASTNode {
    private static int nextIdCounter = 0;

    public final String id;
    public final String type;      // Literal, Epsilon, Union, Concat, Star, Plus, Optional
    public final String value;     // For Literal / Epsilon
    public final String operator;  // For Union '|', Concat '.', Star '*', Plus '+', Optional '?'
    public final ASTNode operand;  // For Unary nodes
    public final ASTNode left;     // For Binary nodes
    public final ASTNode right;    // For Binary nodes
    public final int line;
    public final int column;
    public final int position;

    private ASTNode(
        String type,
        String value,
        String operator,
        ASTNode operand,
        ASTNode left,
        ASTNode right,
        int line,
        int column,
        int position
    ) {
        this.id = "ast_" + (nextIdCounter++);
        this.type = type;
        this.value = value;
        this.operator = operator;
        this.operand = operand;
        this.left = left;
        this.right = right;
        this.line = line;
        this.column = column;
        this.position = position;
    }

    public static void resetIds() {
        nextIdCounter = 0;
    }

    public static ASTNode literal(String value, int line, int column, int position) {
        return new ASTNode("Literal", value, null, null, null, null, line, column, position);
    }

    public static ASTNode epsilon(String value, int line, int column, int position) {
        return new ASTNode("Epsilon", value, null, null, null, null, line, column, position);
    }

    public static ASTNode unary(String type, String operator, ASTNode operand, int line, int column, int position) {
        return new ASTNode(type, null, operator, operand, null, null, line, column, position);
    }

    public static ASTNode binary(String type, String operator, ASTNode left, ASTNode right, int line, int column, int position) {
        return new ASTNode(type, null, operator, null, left, right, line, column, position);
    }

    public String toPostfix() {
        switch (type) {
            case "Literal":
            case "Epsilon":
                return value;
            case "Star":
            case "Plus":
            case "Optional":
                return operand.toPostfix() + operator;
            case "Concat":
            case "Union":
                return left.toPostfix() + right.toPostfix() + operator;
            default:
                throw new IllegalStateException("Unknown AST node type: " + type);
        }
    }

    public String toExplicitConcat() {
        return toExplicitConcat(0);
    }

    private int precedence() {
        switch (type) {
            case "Union": return 1;
            case "Concat": return 2;
            case "Star":
            case "Plus":
            case "Optional": return 3;
            default: return 4;
        }
    }

    private String toExplicitConcat(int parentPrec) {
        String inner;
        int myPrec = precedence();
        switch (type) {
            case "Literal":
            case "Epsilon":
                return value;
            case "Star":
            case "Plus":
            case "Optional": {
                String child = operand.toExplicitConcat(myPrec);
                if (operand.precedence() <= myPrec && operand.precedence() < 4) {
                    child = "(" + child + ")";
                }
                inner = child + operator;
                break;
            }
            case "Concat": {
                String l = left.toExplicitConcat(myPrec);
                String r = right.toExplicitConcat(myPrec + 1);
                inner = l + "." + r;
                break;
            }
            case "Union": {
                String l = left.toExplicitConcat(myPrec);
                String r = right.toExplicitConcat(myPrec + 1);
                inner = l + "|" + r;
                break;
            }
            default:
                inner = "";
        }
        return myPrec < parentPrec ? "(" + inner + ")" : inner;
    }

    public int countNodes() {
        if (operand != null) return 1 + operand.countNodes();
        if (left != null && right != null) return 1 + left.countNodes() + right.countNodes();
        return 1;
    }

    public int countLeaves() {
        if (operand != null) return operand.countLeaves();
        if (left != null && right != null) return left.countLeaves() + right.countLeaves();
        return 1;
    }

    public int getDepth() {
        if (operand != null) return 1 + operand.getDepth();
        if (left != null && right != null) return 1 + Math.max(left.getDepth(), right.getDepth());
        return 1;
    }

    public String formatTextTree() {
        List<String> lines = new ArrayList<>();
        buildTextTree(lines, "", true, true);
        return String.join("\n", lines);
    }

    private void buildTextTree(List<String> lines, String prefix, boolean isLast, boolean isRoot) {
        String connector = isRoot ? "" : (isLast ? "└── " : "├── ");
        String label;
        List<ASTNode> children = new ArrayList<>();

        if ("Literal".equals(type)) {
            label = "Literal('" + value + "')";
        } else if ("Epsilon".equals(type)) {
            label = "Epsilon(ε)";
        } else if (operand != null) {
            label = type + "('" + operator + "')";
            children.add(operand);
        } else if (left != null && right != null) {
            label = type + "('" + operator + "')";
            children.add(left);
            children.add(right);
        } else {
            label = type;
        }

        lines.add(prefix + connector + label);
        String childPrefix = isRoot ? "" : prefix + (isLast ? "    " : "│   ");
        for (int i = 0; i < children.size(); i++) {
            children.get(i).buildTextTree(lines, childPrefix, i == children.size() - 1, false);
        }
    }

    public String toJson() {
        StringBuilder sb = new StringBuilder();
        sb.append("{");
        sb.append("\"id\":").append(JsonUtil.str(id)).append(",");
        sb.append("\"type\":").append(JsonUtil.str(type)).append(",");
        if (value != null) {
            sb.append("\"value\":").append(JsonUtil.str(value)).append(",");
        }
        if (operator != null) {
            sb.append("\"operator\":").append(JsonUtil.str(operator)).append(",");
        }
        if (operand != null) {
            sb.append("\"operand\":").append(operand.toJson()).append(",");
        }
        if (left != null) {
            sb.append("\"left\":").append(left.toJson()).append(",");
        }
        if (right != null) {
            sb.append("\"right\":").append(right.toJson()).append(",");
        }
        sb.append("\"line\":").append(line).append(",");
        sb.append("\"column\":").append(column).append(",");
        sb.append("\"position\":").append(position);
        sb.append("}");
        return sb.toString();
    }
}
