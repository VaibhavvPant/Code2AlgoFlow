import { CompilerError } from "./errors.js";

const KEYWORDS = {
  let: "LET",
  if: "IF",
  else: "ELSE",
  while: "WHILE",
  for: "FOR",
  print: "PRINT",
  true: "TRUE",
  false: "FALSE",
  int: "TYPE_INT",
  float: "TYPE_FLOAT",
  bool: "TYPE_BOOL",
  string: "TYPE_STRING"
};

export class Lexer {
  /**
   * @param {string} source
   */
  constructor(source) {
    this.source = source;
    this.tokens = [];
    this.start = 0;
    this.current = 0;
    this.line = 1;
    this.column = 1;
    this.startLine = 1;
    this.startColumn = 1;
  }

  scanTokens() {
    while (!this.isAtEnd()) {
      this.start = this.current;
      this.startLine = this.line;
      this.startColumn = this.column;
      this.scanToken();
    }

    this.tokens.push({
      type: "EOF",
      lexeme: "",
      literal: null,
      line: this.line,
      column: this.column,
      endLine: this.line,
      endColumn: this.column
    });

    return this.tokens;
  }

  isAtEnd() {
    return this.current >= this.source.length;
  }

  advance() {
    const character = this.source[this.current];
    this.current += 1;

    if (character === "\n") {
      this.line += 1;
      this.column = 1;
    } else {
      this.column += 1;
    }

    return character;
  }

  peek() {
    return this.isAtEnd() ? "\0" : this.source[this.current];
  }

  peekNext() {
    return this.current + 1 >= this.source.length
      ? "\0"
      : this.source[this.current + 1];
  }

  match(expected) {
    if (this.isAtEnd() || this.source[this.current] !== expected) {
      return false;
    }

    this.advance();
    return true;
  }

  addToken(type, literal = null, extra = {}) {
    this.tokens.push({
      type,
      lexeme: this.source.slice(this.start, this.current),
      literal,
      line: this.startLine,
      column: this.startColumn,
      endLine: this.line,
      endColumn: this.column,
      ...extra
    });
  }

  scanToken() {
    const character = this.advance();

    switch (character) {
      case "(":
        this.addToken("LEFT_PAREN");
        break;
      case ")":
        this.addToken("RIGHT_PAREN");
        break;
      case "{":
        this.addToken("LEFT_BRACE");
        break;
      case "}":
        this.addToken("RIGHT_BRACE");
        break;
      case ",":
        this.addToken("COMMA");
        break;
      case ";":
        this.addToken("SEMICOLON");
        break;
      case ":":
        this.addToken("COLON");
        break;
      case "+":
        this.addToken("PLUS");
        break;
      case "-":
        this.addToken("MINUS");
        break;
      case "*":
        this.addToken("STAR");
        break;
      case "%":
        this.addToken("PERCENT");
        break;
      case "!":
        this.addToken(this.match("=") ? "BANG_EQUAL" : "BANG");
        break;
      case "=":
        this.addToken(this.match("=") ? "EQUAL_EQUAL" : "EQUAL");
        break;
      case "<":
        this.addToken(this.match("=") ? "LESS_EQUAL" : "LESS");
        break;
      case ">":
        this.addToken(this.match("=") ? "GREATER_EQUAL" : "GREATER");
        break;
      case "&":
        if (this.match("&")) {
          this.addToken("AND");
          break;
        }

        throw this.error("Use && for logical and.");
      case "|":
        if (this.match("|")) {
          this.addToken("OR");
          break;
        }

        throw this.error("Use || for logical or.");
      case "/":
        if (this.match("/")) {
          while (this.peek() !== "\n" && !this.isAtEnd()) {
            this.advance();
          }
          break;
        }

        this.addToken("SLASH");
        break;
      case "\"":
        this.string();
        break;
      case " ":
      case "\r":
      case "\t":
      case "\n":
        break;
      default:
        if (this.isDigit(character)) {
          this.number();
          break;
        }

        if (this.isAlpha(character)) {
          this.identifier();
          break;
        }

        throw this.error(`Unexpected character "${character}".`);
    }
  }

  string() {
    while (this.peek() !== "\"" && !this.isAtEnd()) {
      this.advance();
    }

    if (this.isAtEnd()) {
      throw this.error("Unterminated string literal.");
    }

    this.advance();
    const value = this.source.slice(this.start + 1, this.current - 1);
    this.addToken("STRING", value);
  }

  number() {
    while (this.isDigit(this.peek())) {
      this.advance();
    }

    let numericKind = "int";

    if (this.peek() === "." && this.isDigit(this.peekNext())) {
      numericKind = "float";
      this.advance();

      while (this.isDigit(this.peek())) {
        this.advance();
      }
    }

    const text = this.source.slice(this.start, this.current);
    this.addToken("NUMBER", Number(text), { literalType: numericKind });
  }

  identifier() {
    while (this.isAlphaNumeric(this.peek())) {
      this.advance();
    }

    const text = this.source.slice(this.start, this.current);
    this.addToken(KEYWORDS[text] ?? "IDENTIFIER");
  }

  isDigit(character) {
    return character >= "0" && character <= "9";
  }

  isAlpha(character) {
    return (
      (character >= "a" && character <= "z") ||
      (character >= "A" && character <= "Z") ||
      character === "_"
    );
  }

  isAlphaNumeric(character) {
    return this.isAlpha(character) || this.isDigit(character);
  }

  error(message) {
    return new CompilerError("lexical", message, {
      line: this.startLine,
      column: this.startColumn,
      endLine: this.line,
      endColumn: this.column
    });
  }
}

/**
 * @param {string} source
 */
export function lexSource(source) {
  return new Lexer(source).scanTokens();
}
