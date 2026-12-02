export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogRecord {
  ts: string;
  level: LogLevel;
  service: string;
  event: string;
  [key: string]: unknown;
}

/** Emits single-line structured JSON telemetry suitable for cloud log aggregation. */
export function logEvent(level: LogLevel, event: string, fields: Record<string, unknown> = {}): LogRecord {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) clean[k] = v;
  }
  const entry: LogRecord = {
    ts: new Date().toISOString(),
    level,
    service: 'phoenix-os',
    event,
    ...clean,
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
  return entry;
}
