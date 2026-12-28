type LogLevel = "debug" | "info" | "warn" | "error";

interface LogFields {
  requestId?: string;
  route?: string;
  weddingId?: string;
  status?: number;
  durationMs?: number;
  [key: string]: unknown;
}

export function log(level: LogLevel, message: string, fields: LogFields = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...fields,
  };

  if (level === "error") {
    console.error(JSON.stringify(entry));
  } else if (level === "warn") {
    console.warn(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}
