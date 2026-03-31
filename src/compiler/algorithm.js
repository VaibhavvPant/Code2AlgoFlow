const INDENT = "  ";

const TYPE_MAP = {
  int: "INTEGER",
  float: "REAL",
  bool: "BOOLEAN",
  string: "STRING"
};

export class AlgorithmGenerator {
  /**
   * @param {any} program
   */
  build(program) {
    const lines = ["ALGORITHM GeneratedAlgorithm"];
    lines.push(...this.statementList(program.statements, 0));
    lines.push("END");
    return lines.join("\n");
  }

  statementList(statements, depth) {
    const lines = [];
    for (const statement of statements) {
      lines.push(...this.statement(statement, depth));
    }
    return lines;
  }

  statement(statement, depth) {
    switch (statement.kind) {
      case "VariableDeclaration":
        return [this.line(depth, this.variableDeclarationText(statement))];
      case "AssignmentStatement":
        return [this.line(depth, `SET ${statement.name} = ${this.expressionToText(statement.value)}`)];
      case "PrintStatement":
        return [this.line(depth, `OUTPUT ${this.expressionToText(statement.expression)}`)];
      case "BlockStatement":
        return this.statementList(statement.statements, depth);
      case "IfStatement":
        return this.ifStatement(statement, depth);
      case "WhileStatement":
        return this.whileStatement(statement, depth);
      case "ForStatement":
        return this.forStatement(statement, depth);
      default:
        return [this.line(depth, statement.kind)];
    }
  }

  variableDeclarationText(statement) {
    const type = TYPE_MAP[statement.declaredType] ?? statement.declaredType.toUpperCase();
    if (!statement.initializer) {
      return `DECLARE ${statement.name} AS ${type}`;
    }

    return `DECLARE ${statement.name} AS ${type} = ${this.expressionToText(statement.initializer)}`;
  }

  ifStatement(statement, depth) {
    const lines = [
      this.line(depth, `IF ${this.expressionToText(statement.condition)} THEN`),
      ...this.blockBody(statement.thenBranch, depth + 1)
    ];

    if (statement.elseBranch) {
      if (statement.elseBranch.kind === "IfStatement") {
        lines.push(...this.elseIfChain(statement.elseBranch, depth));
      } else {
        lines.push(this.line(depth, "ELSE"));
        lines.push(...this.blockBody(statement.elseBranch, depth + 1));
      }
    }

    lines.push(this.line(depth, "ENDIF"));
    return lines;
  }

  elseIfChain(statement, depth) {
    const lines = [
      this.line(depth, `ELSE IF ${this.expressionToText(statement.condition)} THEN`),
      ...this.blockBody(statement.thenBranch, depth + 1)
    ];

    if (statement.elseBranch) {
      if (statement.elseBranch.kind === "IfStatement") {
        lines.push(...this.elseIfChain(statement.elseBranch, depth));
      } else {
        lines.push(this.line(depth, "ELSE"));
        lines.push(...this.blockBody(statement.elseBranch, depth + 1));
      }
    }

    return lines;
  }

  whileStatement(statement, depth) {
    return [
      this.line(depth, `WHILE ${this.expressionToText(statement.condition)} DO`),
      ...this.blockBody(statement.body, depth + 1),
      this.line(depth, "ENDWHILE")
    ];
  }

  forStatement(statement, depth) {
    const canonicalFor = this.extractCanonicalFor(statement);
    if (canonicalFor) {
      return [
        this.line(
          depth,
          `FOR ${canonicalFor.variable} = ${canonicalFor.start} TO ${canonicalFor.end} STEP ${canonicalFor.step}`
        ),
        ...this.blockBody(statement.body, depth + 1),
        this.line(depth, "ENDFOR")
      ];
    }

    const lines = [];
    if (statement.initializer) {
      lines.push(...this.statement(statement.initializer, depth));
    }

    lines.push(
      this.line(
        depth,
        `WHILE ${statement.condition ? this.expressionToText(statement.condition) : "TRUE"} DO`
      )
    );
    lines.push(...this.blockBody(statement.body, depth + 1));
    if (statement.increment) {
      lines.push(...this.statement(statement.increment, depth + 1));
    }
    lines.push(this.line(depth, "ENDWHILE"));
    return lines;
  }

  extractCanonicalFor(statement) {
    if (!statement.initializer || !statement.condition || !statement.increment) {
      return null;
    }

    const initName =
      statement.initializer.kind === "VariableDeclaration" ||
      statement.initializer.kind === "AssignmentStatement"
        ? statement.initializer.name
        : null;
    if (!initName) {
      return null;
    }

    const start =
      statement.initializer.kind === "VariableDeclaration"
        ? statement.initializer.initializer
        : statement.initializer.value;
    if (!start) {
      return null;
    }

    const update = this.extractForUpdate(statement.increment, initName);
    const condition = this.extractForCondition(statement.condition, initName, update?.direction);
    if (!update || !condition) {
      return null;
    }

    return {
      variable: initName,
      start: this.expressionToText(start),
      end: condition.end,
      step: update.step
    };
  }

  extractForUpdate(statement, variableName) {
    if (statement.kind !== "AssignmentStatement") {
      return null;
    }

    const value = statement.value;
    if (
      value.kind !== "BinaryExpression" ||
      value.left.kind !== "Identifier" ||
      value.left.name !== variableName
    ) {
      return null;
    }

    if (value.operator === "PLUS") {
      return {
        direction: "up",
        step: this.expressionToText(value.right)
      };
    }

    if (value.operator === "MINUS") {
      return {
        direction: "down",
        step: `-${this.expressionToText(value.right)}`
      };
    }

    return null;
  }

  extractForCondition(expression, variableName, direction) {
    if (
      expression.kind !== "BinaryExpression" ||
      expression.left.kind !== "Identifier" ||
      expression.left.name !== variableName
    ) {
      return null;
    }

    const right = this.expressionToText(expression.right);

    switch (expression.operator) {
      case "LESS_EQUAL":
      case "GREATER_EQUAL":
        return { end: right };
      case "LESS":
        return {
          end: direction === "down" ? right : `(${right} - 1)`
        };
      case "GREATER":
        return {
          end: direction === "down" ? `(${right} + 1)` : right
        };
      default:
        return null;
    }
  }

  blockBody(statement, depth) {
    if (statement.kind === "BlockStatement") {
      return this.statementList(statement.statements, depth);
    }

    return this.statement(statement, depth);
  }

  expressionToText(expression) {
    switch (expression.kind) {
      case "Literal":
        if (typeof expression.value === "string") {
          return `"${expression.value}"`;
        }
        if (typeof expression.value === "boolean") {
          return expression.value ? "TRUE" : "FALSE";
        }
        return String(expression.value);
      case "Identifier":
        return expression.name;
      case "GroupingExpression":
        return `(${this.expressionToText(expression.expression)})`;
      case "UnaryExpression":
        return `${this.operatorText(expression.operator)}${this.expressionToText(expression.argument)}`;
      case "BinaryExpression":
        return `${this.expressionToText(expression.left)} ${this.operatorText(expression.operator)} ${this.expressionToText(expression.right)}`;
      default:
        return expression.kind;
    }
  }

  operatorText(operator) {
    const map = {
      PLUS: "+",
      MINUS: "-",
      STAR: "*",
      SLASH: "/",
      PERCENT: "%",
      BANG: "NOT ",
      BANG_EQUAL: "<>",
      EQUAL_EQUAL: "=",
      GREATER: ">",
      GREATER_EQUAL: ">=",
      LESS: "<",
      LESS_EQUAL: "<=",
      AND: "AND",
      OR: "OR"
    };

    return map[operator] ?? operator;
  }

  line(depth, text) {
    return `${INDENT.repeat(depth)}${text}`;
  }
}

/**
 * @param {any} program
 */
export function generateAlgorithm(program) {
  return new AlgorithmGenerator().build(program);
}
