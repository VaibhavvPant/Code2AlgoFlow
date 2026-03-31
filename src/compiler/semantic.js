const ERROR_TYPE = "error";

export class SemanticAnalyzer {
  constructor() {
    this.scopes = [new Map()];
    this.symbolTable = [];
    this.diagnostics = [];
  }

  /**
   * @param {any} program
   */
  analyze(program) {
    for (const statement of program.statements) {
      this.visitStatement(statement);
    }

    return {
      diagnostics: this.diagnostics,
      symbolTable: this.symbolTable
    };
  }

  visitStatement(statement) {
    switch (statement.kind) {
      case "VariableDeclaration":
        this.visitVariableDeclaration(statement);
        return;
      case "AssignmentStatement":
        this.visitAssignment(statement);
        return;
      case "PrintStatement":
        this.inferExpressionType(statement.expression);
        return;
      case "BlockStatement":
        this.withScope(() => {
          for (const nested of statement.statements) {
            this.visitStatement(nested);
          }
        });
        return;
      case "IfStatement":
        this.expectType(statement.condition, "bool", "If condition must be bool.");
        this.visitStatement(statement.thenBranch);
        if (statement.elseBranch) {
          this.visitStatement(statement.elseBranch);
        }
        return;
      case "WhileStatement":
        this.expectType(
          statement.condition,
          "bool",
          "While condition must be bool."
        );
        this.visitStatement(statement.body);
        return;
      case "ForStatement":
        this.withScope(() => {
          if (statement.initializer) {
            this.visitStatement(statement.initializer);
          }

          if (statement.condition) {
            this.expectType(
              statement.condition,
              "bool",
              "For condition must be bool."
            );
          }

          this.visitStatement(statement.body);

          if (statement.increment) {
            this.visitStatement(statement.increment);
          }
        });
        return;
      default:
        this.report(statement.location, `Unsupported statement kind "${statement.kind}".`);
    }
  }

  visitVariableDeclaration(statement) {
    const currentScope = this.scopes[this.scopes.length - 1];
    if (currentScope.has(statement.name)) {
      this.report(
        statement.nameToken,
        `Variable "${statement.name}" is already declared in this scope.`
      );
      return;
    }

    currentScope.set(statement.name, {
      type: statement.declaredType,
      location: statement.nameToken
    });

    this.symbolTable.push({
      name: statement.name,
      type: statement.declaredType,
      scopeDepth: this.scopes.length - 1,
      line: statement.nameToken.line,
      column: statement.nameToken.column
    });

    if (statement.initializer) {
      const initializerType = this.inferExpressionType(statement.initializer);
      if (
        initializerType !== ERROR_TYPE &&
        !this.isAssignable(statement.declaredType, initializerType)
      ) {
        this.report(
          statement.initializer.location,
          `Cannot assign ${initializerType} to ${statement.declaredType}.`
        );
      }
    }
  }

  visitAssignment(statement) {
    const variable = this.lookup(statement.name);
    if (!variable) {
      this.report(
        statement.nameToken,
        `Variable "${statement.name}" has not been declared.`
      );
      return;
    }

    const valueType = this.inferExpressionType(statement.value);
    if (valueType !== ERROR_TYPE && !this.isAssignable(variable.type, valueType)) {
      this.report(
        statement.value.location,
        `Cannot assign ${valueType} to ${variable.type}.`
      );
    }
  }

  inferExpressionType(expression) {
    switch (expression.kind) {
      case "Literal":
        return expression.valueType;
      case "Identifier": {
        const variable = this.lookup(expression.name);
        if (!variable) {
          this.report(
            expression.location,
            `Variable "${expression.name}" has not been declared.`
          );
          return ERROR_TYPE;
        }
        return variable.type;
      }
      case "GroupingExpression":
        return this.inferExpressionType(expression.expression);
      case "UnaryExpression":
        return this.inferUnaryType(expression);
      case "BinaryExpression":
        return this.inferBinaryType(expression);
      default:
        this.report(
          expression.location,
          `Unsupported expression kind "${expression.kind}".`
        );
        return ERROR_TYPE;
    }
  }

  inferUnaryType(expression) {
    const argumentType = this.inferExpressionType(expression.argument);
    if (argumentType === ERROR_TYPE) {
      return ERROR_TYPE;
    }

    if (expression.operator === "BANG") {
      if (argumentType !== "bool") {
        this.report(expression.location, "Operator ! requires a bool operand.");
        return ERROR_TYPE;
      }
      return "bool";
    }

    if (expression.operator === "MINUS") {
      if (!this.isNumeric(argumentType)) {
        this.report(expression.location, "Unary - requires a numeric operand.");
        return ERROR_TYPE;
      }
      return argumentType;
    }

    this.report(expression.location, "Unsupported unary operator.");
    return ERROR_TYPE;
  }

  inferBinaryType(expression) {
    const leftType = this.inferExpressionType(expression.left);
    const rightType = this.inferExpressionType(expression.right);

    if (leftType === ERROR_TYPE || rightType === ERROR_TYPE) {
      return ERROR_TYPE;
    }

    switch (expression.operator) {
      case "PLUS":
        if (leftType === "string" && rightType === "string") {
          return "string";
        }
        return this.inferNumericResult(expression.location, leftType, rightType);
      case "MINUS":
      case "STAR":
        return this.inferNumericResult(expression.location, leftType, rightType);
      case "SLASH":
        if (!this.areNumericOperands(leftType, rightType, expression.location)) {
          return ERROR_TYPE;
        }
        return "float";
      case "PERCENT":
        if (leftType === "int" && rightType === "int") {
          return "int";
        }
        this.report(expression.location, "Operator % requires int operands.");
        return ERROR_TYPE;
      case "GREATER":
      case "GREATER_EQUAL":
      case "LESS":
      case "LESS_EQUAL":
        if (!this.areNumericOperands(leftType, rightType, expression.location)) {
          return ERROR_TYPE;
        }
        return "bool";
      case "EQUAL_EQUAL":
      case "BANG_EQUAL":
        if (this.isComparable(leftType, rightType)) {
          return "bool";
        }
        this.report(
          expression.location,
          `Cannot compare ${leftType} with ${rightType}.`
        );
        return ERROR_TYPE;
      case "AND":
      case "OR":
        if (leftType === "bool" && rightType === "bool") {
          return "bool";
        }
        this.report(expression.location, "Logical operators require bool operands.");
        return ERROR_TYPE;
      default:
        this.report(expression.location, "Unsupported binary operator.");
        return ERROR_TYPE;
    }
  }

  inferNumericResult(location, leftType, rightType) {
    if (!this.areNumericOperands(leftType, rightType, location)) {
      return ERROR_TYPE;
    }

    return leftType === "float" || rightType === "float" ? "float" : "int";
  }

  areNumericOperands(leftType, rightType, location) {
    if (this.isNumeric(leftType) && this.isNumeric(rightType)) {
      return true;
    }

    this.report(location, "Numeric operator requires int or float operands.");
    return false;
  }

  expectType(expression, expectedType, message) {
    const actualType = this.inferExpressionType(expression);
    if (actualType === ERROR_TYPE) {
      return;
    }

    if (!this.isAssignable(expectedType, actualType)) {
      this.report(expression.location, message);
    }
  }

  isAssignable(targetType, sourceType) {
    return targetType === sourceType || (targetType === "float" && sourceType === "int");
  }

  isComparable(leftType, rightType) {
    return (
      leftType === rightType ||
      (this.isNumeric(leftType) && this.isNumeric(rightType))
    );
  }

  isNumeric(type) {
    return type === "int" || type === "float";
  }

  lookup(name) {
    for (let index = this.scopes.length - 1; index >= 0; index -= 1) {
      const candidate = this.scopes[index].get(name);
      if (candidate) {
        return candidate;
      }
    }

    return null;
  }

  withScope(callback) {
    this.scopes.push(new Map());
    callback();
    this.scopes.pop();
  }

  report(location, message) {
    this.diagnostics.push({
      stage: "semantic",
      severity: "error",
      message,
      location
    });
  }
}

/**
 * @param {any} program
 */
export function analyzeProgram(program) {
  return new SemanticAnalyzer().analyze(program);
}
