type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEY = /^(apiKey|api_key|accessToken|access_token|token|secret|authorization|password)$/i;

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        SENSITIVE_KEY.test(key) ? "[redacted]" : redact(item),
      ]),
    );
  }
  return value;
}

export function logEvent(level: LogLevel, event: string, data: Record<string, unknown> = {}): void {
  const method = level === "error" ? "error" : level === "warn" ? "warn" : "info";
  console[method](JSON.stringify({ event, ...(redact(data) as Record<string, unknown>) }));
}

export const logger = {
  info: (event: string, data?: Record<string, unknown>) => logEvent("info", event, data),
  warn: (event: string, data?: Record<string, unknown>) => logEvent("warn", event, data),
  error: (event: string, data?: Record<string, unknown>) => logEvent("error", event, data),
};
