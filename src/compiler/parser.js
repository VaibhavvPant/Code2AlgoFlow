import { CompilerError, mergeLocations, normalizeLocation } from "./errors.js";

const TYPE_TOKENS = new Set([
  "TYPE_INT",
  "TYPE_FLOAT",
  "TYPE_BOOL",
  "TYPE_STRING"
]);

const TYPE_MAP = {
  TYPE_INT: "int",
  TYPE_FLOAT: "float",
  TYPE_BOOL: "bool",
  TYPE_STRING: "string"
};

export class Parser {
  /**
   * @param {Array<any>} tokens
   */
  constructor(tokens) {
    this.tokens = tokens;
    this.current = 0;
  }

  parseProgram() {
    const statements = [];

    while (!this.isAtEnd()) {
      statements.push(this.statement());
    }

    const start = statements[0]?.location ?? normalizeLocation(null);
    const end =
      statements[statements.length - 1]?.location ?? normalizeLocation(start);

    return {
      kind: "Program",
      statements,
      location: mergeLocations(start, end)
    };
  }

  statement() {
    if (this.match("LET")) {
      return this.variableDeclaration(this.previous(), true);
    }

    if (this.match("IF")) {
      return this.ifStatement(this.previous());
    }

    if (this.match("WHILE")) {
      return this.whileStatement(this.previous());
    }

    if (this.match("FOR")) {
      return this.forStatement(this.previous());
    }

    if (this.match("PRINT")) {
      return this.printStatement(this.previous());
    }

    if (this.match("LEFT_BRACE")) {
      return this.blockStatement(this.previous());
    }

    if (this.check("IDENTIFIER") && this.checkNext("EQUAL")) {
      return this.assignmentStatement(true);
    }

    throw this.error(this.peek(), "Expected a valid statement.");
  }

  variableDeclaration(keywordToken, requiresSemicolon) {
    const name = this.consume("IDENTIFIER", "Expected a variable name.");
    this.consume("COLON", "Expected ':' after the variable name.");
    const typeToken = this.consumeAny(
      TYPE_TOKENS,
      "Expected a type after ':'."
    );

    let initializer = null;
    if (this.match("EQUAL")) {
      initializer = this.expression();
    }

    let endLocation = initializer
      ? initializer.location
      : normalizeLocation(typeToken);

    if (requiresSemicolon) {
      const terminator = this.consume(
        "SEMICOLON",
        "Expected ';' after variable declaration."
      );
      endLocation = normalizeLocation(terminator);
    }

    return {
      kind: "VariableDeclaration",
      name: name.lexeme,
      nameToken: normalizeLocation(name),
      declaredType: TYPE_MAP[typeToken.type],
      initializer,
      location: mergeLocations(normalizeLocation(keywordToken), endLocation)
    };
  }

  assignmentStatement(requiresSemicolon) {
    const name = this.consume("IDENTIFIER", "Expected a variable name.");
    this.consume("EQUAL", "Expected '=' in assignment.");
    const value = this.expression();

    let endLocation = value.location;
    if (requiresSemicolon) {
      const terminator = this.consume(
        "SEMICOLON",
        "Expected ';' after assignment."
      );
      endLocation = normalizeLocation(terminator);
    }

    return {
      kind: "AssignmentStatement",
      name: name.lexeme,
      nameToken: normalizeLocation(name),
      value,
      location: mergeLocations(normalizeLocation(name), endLocation)
    };
  }

  printStatement(keywordToken) {
    this.consume("LEFT_PAREN", "Expected '(' after print.");
    const expression = this.expression();
    this.consume("RIGHT_PAREN", "Expected ')' after print expression.");
    const terminator = this.consume(
      "SEMICOLON",
      "Expected ';' after print statement."
    );

    return {
      kind: "PrintStatement",
      expression,
      location: mergeLocations(
        normalizeLocation(keywordToken),
        normalizeLocation(terminator)
      )
    };
  }

  blockStatement(openBrace) {
    const statements = [];

    while (!this.check("RIGHT_BRACE") && !this.isAtEnd()) {
      statements.push(this.statement());
    }

    const closeBrace = this.consume("RIGHT_BRACE", "Expected '}' after block.");

    return {
      kind: "BlockStatement",
      statements,
      location: mergeLocations(
        normalizeLocation(openBrace),
        normalizeLocation(closeBrace)
      )
    };
  }

  ifStatement(keywordToken) {
    this.consume("LEFT_PAREN", "Expected '(' after if.");
    const condition = this.expression();
    this.consume("RIGHT_PAREN", "Expected ')' after if condition.");
    const thenBranch = this.branchStatement();
    const elseBranch = this.match("ELSE") ? this.branchStatement() : null;
    const endLocation = elseBranch?.location ?? thenBranch.location;

    return {
      kind: "IfStatement",
      condition,
      thenBranch,
      elseBranch,
      location: mergeLocations(normalizeLocation(keywordToken), endLocation)
    };
  }

  whileStatement(keywordToken) {
    this.consume("LEFT_PAREN", "Expected '(' after while.");
    const condition = this.expression();
    this.consume("RIGHT_PAREN", "Expected ')' after while condition.");
    const body = this.branchStatement();

    return {
      kind: "WhileStatement",
      condition,
      body,
      location: mergeLocations(normalizeLocation(keywordToken), body.location)
    };
  }

  forStatement(keywordToken) {
    this.consume("LEFT_PAREN", "Expected '(' after for.");

    let initializer = null;
    if (!this.match("SEMICOLON")) {
      if (this.match("LET")) {
        initializer = this.variableDeclaration(this.previous(), false);
      } else if (this.check("IDENTIFIER") && this.checkNext("EQUAL")) {
        initializer = this.assignmentStatement(false);
      } else {
        throw this.error(
          this.peek(),
          "Expected a loop initializer before ';'."
        );
      }

      this.consume("SEMICOLON", "Expected ';' after loop initializer.");
    }

    let condition = null;
    if (!this.check("SEMICOLON")) {
      condition = this.expression();
    }
    this.consume("SEMICOLON", "Expected ';' after loop condition.");

    let increment = null;
    if (!this.check("RIGHT_PAREN")) {
      if (this.check("IDENTIFIER") && this.checkNext("EQUAL")) {
        increment = this.assignmentStatement(false);
      } else {
        throw this.error(this.peek(), "Expected an assignment as loop update.");
      }
    }
    this.consume("RIGHT_PAREN", "Expected ')' after for clauses.");

    const body = this.branchStatement();

    return {
      kind: "ForStatement",
      initializer,
      condition,
      increment,
      body,
      location: mergeLocations(normalizeLocation(keywordToken), body.location)
    };
  }

  branchStatement() {
    if (this.match("LEFT_BRACE")) {
      return this.blockStatement(this.previous());
    }

    return this.statement();
  }

  expression() {
    return this.logicalOr();
  }

  logicalOr() {
    let expression = this.logicalAnd();

    while (this.match("OR")) {
      const operator = this.previous();
      const right = this.logicalAnd();
      expression = this.binaryExpression(expression, operator, right);
    }

    return expression;
  }

  logicalAnd() {
    let expression = this.equality();

    while (this.match("AND")) {
      const operator = this.previous();
      const right = this.equality();
      expression = this.binaryExpression(expression, operator, right);
    }

    return expression;
  }

  equality() {
    let expression = this.comparison();

    while (this.match("EQUAL_EQUAL", "BANG_EQUAL")) {
      const operator = this.previous();
      const right = this.comparison();
      expression = this.binaryExpression(expression, operator, right);
    }

    return expression;
  }

  comparison() {
    let expression = this.term();

    while (
      this.match("GREATER", "GREATER_EQUAL", "LESS", "LESS_EQUAL")
    ) {
      const operator = this.previous();
      const right = this.term();
      expression = this.binaryExpression(expression, operator, right);
    }

    return expression;
  }

  term() {
    let expression = this.factor();

    while (this.match("PLUS", "MINUS")) {
      const operator = this.previous();
      const right = this.factor();
      expression = this.binaryExpression(expression, operator, right);
    }

    return expression;
  }

  factor() {
    let expression = this.unary();

    while (this.match("STAR", "SLASH", "PERCENT")) {
      const operator = this.previous();
      const right = this.unary();
      expression = this.binaryExpression(expression, operator, right);
    }

    return expression;
  }

  unary() {
    if (this.match("BANG", "MINUS")) {
      const operator = this.previous();
      const right = this.unary();

      return {
        kind: "UnaryExpression",
        operator: operator.type,
        location: mergeLocations(normalizeLocation(operator), right.location),
        argument: right
      };
    }

    return this.primary();
  }

  primary() {
    if (this.match("FALSE")) {
      const token = this.previous();
      return this.literalNode(token, false, "bool");
    }

    if (this.match("TRUE")) {
      const token = this.previous();
      return this.literalNode(token, true, "bool");
    }

    if (this.match("NUMBER")) {
      const token = this.previous();
      return this.literalNode(token, token.literal, token.literalType);
    }

    if (this.match("STRING")) {
      const token = this.previous();
      return this.literalNode(token, token.literal, "string");
    }

    if (this.match("IDENTIFIER")) {
      const token = this.previous();
      return {
        kind: "Identifier",
        name: token.lexeme,
        location: normalizeLocation(token)
      };
    }

    if (this.match("LEFT_PAREN")) {
      const open = this.previous();
      const expression = this.expression();
      const close = this.consume("RIGHT_PAREN", "Expected ')' after expression.");

      return {
        kind: "GroupingExpression",
        expression,
        location: mergeLocations(normalizeLocation(open), normalizeLocation(close))
      };
    }

    throw this.error(this.peek(), "Expected an expression.");
  }

  literalNode(token, value, valueType) {
    return {
      kind: "Literal",
      value,
      valueType,
      location: normalizeLocation(token)
    };
  }

  binaryExpression(left, operatorToken, right) {
    return {
      kind: "BinaryExpression",
      operator: operatorToken.type,
      left,
      right,
      location: mergeLocations(left.location, right.location)
    };
  }

  match(...types) {
    for (const type of types) {
      if (this.check(type)) {
        this.advance();
        return true;
      }
    }

    return false;
  }

  consume(type, message) {
    if (this.check(type)) {
      return this.advance();
    }

    throw this.error(this.peek(), message);
  }

  consumeAny(types, message) {
    if (types.has(this.peek().type)) {
      return this.advance();
    }

    throw this.error(this.peek(), message);
  }

  check(type) {
    if (this.isAtEnd()) {
      return false;
    }

    return this.peek().type === type;
  }

  checkNext(type) {
    if (this.current + 1 >= this.tokens.length) {
      return false;
    }

    return this.tokens[this.current + 1].type === type;
  }

  advance() {
    if (!this.isAtEnd()) {
      this.current += 1;
    }

    return this.previous();
  }

  isAtEnd() {
    return this.peek().type === "EOF";
  }

  peek() {
    return this.tokens[this.current];
  }

  previous() {
    return this.tokens[this.current - 1];
  }

  error(token, message) {
    return new CompilerError("syntax", message, normalizeLocation(token));
  }
}

/**
 * @param {Array<any>} tokens
 */
export function parseTokens(tokens) {
  return new Parser(tokens).parseProgram();
}
