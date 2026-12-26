import { describe, it, expect } from "vitest";
import { evaluateMathExpression } from "../lib/safe-math";

describe("evaluateMathExpression (safe recursive-descent parser)", () => {
  it("evaluates arithmetic with correct precedence", () => {
    expect(evaluateMathExpression("2 + 3 * 4")).toBe(14);
    expect(evaluateMathExpression("(2 + 3) * 4")).toBe(20);
    expect(evaluateMathExpression("10 % 3")).toBe(1);
    expect(evaluateMathExpression("2 ** 3 ** 2")).toBe(512);
    expect(evaluateMathExpression("-2 ** 2")).toBe(-4);
    expect(evaluateMathExpression("2 ** -3")).toBe(0.125);
    expect(evaluateMathExpression("1.5e2 + .5")).toBe(150.5);
  });

  it("evaluates allowlisted Math functions, constants, and factorial", () => {
    expect(evaluateMathExpression("factorial(5)")).toBe(120);
    expect(evaluateMathExpression("factorial(0)")).toBe(1);
    expect(evaluateMathExpression("Math.sqrt(16) + Math.pow(2, 3)")).toBe(12);
    expect(evaluateMathExpression("Math.max(1, 9, 3) - Math.min(4, 2, 8)")).toBe(7);
    expect(evaluateMathExpression("Math.sin(Math.PI / 2)")).toBeCloseTo(1, 12);
    expect(evaluateMathExpression("Math.log10(1000)")).toBeCloseTo(3, 12);
    expect(evaluateMathExpression("Math.hypot(3, 4)")).toBe(5);
  });

  it("rejects non-finite results and invalid arity", () => {
    expect(() => evaluateMathExpression("1 / 0")).toThrow("Result is not a finite number");
    expect(() => evaluateMathExpression("factorial(171)")).toThrow("Result is not a finite number");
    expect(() => evaluateMathExpression("factorial(-1)")).toThrow("Result is not a finite number");
    expect(() => evaluateMathExpression("Math.pow(2)")).toThrow("Math.pow expects 2 arguments");
    expect(() => evaluateMathExpression("Math.max()")).toThrow("Math.max expects at least 1 argument");
    expect(() => evaluateMathExpression("")).toThrow("Expression cannot be empty");
  });

  it("blocks code injection, prototype access, and arbitrary identifiers", () => {
    for (const payload of [
      "process.exit(1)",
      "globalThis",
      "constructor",
      "Math.constructor",
      "Math.toString()",
      "__proto__",
      "this.alert(1)",
      "1; 2",
      "Math.PI()",
    ]) {
      expect(() => evaluateMathExpression(payload)).toThrow();
    }
  });

  it("bounds excessive length and parenthesis nesting depth", () => {
    expect(() => evaluateMathExpression("1+".repeat(300) + "1")).toThrow(
      "Expression exceeds maximum allowed length"
    );
    expect(() => evaluateMathExpression("(".repeat(80) + "1" + ")".repeat(80))).toThrow(
      "Expression nesting too deep"
    );
  });
});
