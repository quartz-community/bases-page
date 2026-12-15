import type { FilterNode } from "../types";
import { compileAst } from "./compiler";
import { lex } from "./lexer";
import { parse } from "./parser";
import { interpret, resolvePropertyValue } from "./interpreter";
import type { CompiledExpression } from "./compiler";
import type { EvalContext } from "./interpreter";
import { ErrorValue, FormulaError, isTruthy } from "./values";

export function compile(expression: string): CompiledExpression {
  const tokens = lex(expression);
  const ast = parse(tokens);
  return compileAst(ast);
}

// An expression's compiled form, kept: a base evaluates each filter and formula once per file
// (and per view), and compiled instructions are never mutated.
const compiledCache = new Map<string, CompiledExpression | { error: unknown }>();

function compileCached(expression: string): CompiledExpression {
  let cached = compiledCache.get(expression);
  if (!cached) {
    try {
      cached = compile(expression);
    } catch (error) {
      cached = { error };
    }
    compiledCache.set(expression, cached);
  }
  if ("error" in cached) throw cached.error;
  return cached;
}

export function evaluate(expression: string, context: EvalContext): unknown {
  try {
    const compiled = compileCached(expression);
    return interpret(compiled.instructions, context);
  } catch (error) {
    // Obsidian shows a formula's error in place of its value
    if (error instanceof FormulaError) return new ErrorValue(error.message);
    return undefined;
  }
}

export function evaluateFilter(node: FilterNode | undefined, context: EvalContext): boolean {
  if (!node) return true;
  if (typeof node === "string") {
    const result = evaluate(node, context);
    return !(result instanceof ErrorValue) && isTruthy(result);
  }
  if ("and" in node) {
    return node.and.every((child) => evaluateFilter(child, context));
  }
  if ("or" in node) {
    return node.or.some((child) => evaluateFilter(child, context));
  }
  if ("not" in node) {
    // "none of the following are true", as in Obsidian
    return !node.not.some((child) => evaluateFilter(child, context));
  }
  return true;
}

export { resolvePropertyValue };
export {
  BasesDate,
  Duration,
  ErrorValue,
  FormulaError,
  humanizeDuration,
  isDuration,
  isErrorValue,
  parseDuration,
  parseIsoDate,
  relativeFromNow,
  TagValue,
  UrlValue,
} from "./values";
export type { EvalContext, CompiledExpression };
