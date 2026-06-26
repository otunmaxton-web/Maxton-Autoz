/**
 * Structured logger for Netlify Functions.
 *
 * - Emits JSON lines so Netlify's log viewer / 3rd-party log shippers parse them.
 * - Redacts secret-shaped values (passwords, tokens, connection strings, JWTs).
 * - Adds a request-scoped correlation id when available.
 */
import type { HandlerEvent } from "@netlify/functions";

export type LogLevel = "debug" | "info" | "warn" | "error";

// Keys whose values are always redacted in log output.
const SENSITIVE_KEY_RE = /(pass(word)?|secret|token|cookie|authorization|connection|database_url|db_url|api[_-]?key)/i;

// Patterns that look like credentials inside otherwise-public strings.
const SENSITIVE_VALUE_RES: RegExp[] = [
  /postgres(?:ql)?:\/\/[^@\s]+@/gi, // postgres credentials
  /Bearer\s+[A-Za-z0-9._\-+/=]{20,}/g, // Bearer tokens
  /eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/g, // JWT-shaped
];

function redactString(s: string): string {
  let out = s;
  for (const re of SENSITIVE_VALUE_RES) out = out.replace(re, "[REDACTED]");
  return out;
}

export function redact(input: unknown): unknown {
  if (input == null) return input;
  if (typeof input === "string") return redactString(input);
  if (Array.isArray(input)) return input.map(redact);
  if (typeof input === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) out[k] = "[REDACTED]";
      else out[k] = redact(v);
    }
    return out;
  }
  return input;
}

export function reqId(event?: HandlerEvent): string | undefined {
  if (!event) return undefined;
  const headers = event.headers || {};
  // Netlify forwards x-nf-request-id; honour also standard trace headers.
  const id = headers["x-nf-request-id"] || headers["x-request-id"] || headers["traceparent"];
  return id ? String(id).slice(0, 80) : undefined;
}

export interface LogContext {
  event?: HandlerEvent;
  fn?: string;        // function name (e.g. "auth-login")
  user?: string;      // user id / email (logged AS-IS; do NOT pass PW)
  [k: string]: unknown;
}

function emit(level: LogLevel, msg: string, ctx?: LogContext) {
  const line: Record<string, unknown> = {
    ts: new Date().toISOString(),
    level,
    msg,
  };
  if (ctx?.event) line.req_id = reqId(ctx.event);
  if (ctx) {
    for (const [k, v] of Object.entries(ctx)) {
      if (k === "event") continue;
      line[k] = redact(v);
    }
  }
  const json = JSON.stringify(line);
  if (level === "error") console.error(json);
  else if (level === "warn") console.warn(json);
  else console.log(json);
}

export const log = {
  debug: (msg: string, ctx?: LogContext) => {
    if (process.env.LOG_LEVEL === "debug") emit("debug", msg, ctx);
  },
  info: (msg: string, ctx?: LogContext) => emit("info", msg, ctx),
  warn: (msg: string, ctx?: LogContext) => emit("warn", msg, ctx),
  error: (msg: string, ctx?: LogContext) => emit("error", msg, ctx),
};
