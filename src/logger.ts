/**
 * @module Logger
 *
 * A small console logger. Each line is a level, a timestamp, the message and
 * the data, if any:
 *
 * ```
 * [ERROR] 2026-12-06T12:00:00.000Z: Couldn't save {"name":"Error","message":"…"}
 * ```
 *
 * It prints in production. There, `debug` is off unless `LOG_LEVEL` or the
 * config says otherwise. Two things keep a line safe to store:
 *
 * - Email addresses are masked wherever they appear: `j***@example.com`.
 * - An error prints as its name, message and stack and nothing else. Errors
 *   from HTTP clients often carry the request, with its headers and keys.
 *
 * ```typescript
 * import { logger, Logger } from '@tincre/logger';
 *
 * logger.log('Campaign saved', { pid: 'abc123' });
 * logger.error("Couldn't save the campaign", error);
 *
 * const quiet = new Logger({ logLevel: 'error' });
 * ```
 */
import {
  LoggerConfig,
  LogLevel,
  createLoggerConfig,
  shouldLog,
} from './config';

// The first character and the domain are kept, so one person's lines can
// still be told apart. `%40` is `@` in a URL.
const EMAIL =
  /([A-Za-z0-9])[A-Za-z0-9._%+-]*(@|%40)((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})/g;

/** `text` with every email address in it masked: `j***@example.com`. */
export function maskEmails(text: string): string {
  return text.replace(EMAIL, '$1***$2$3');
}

function isError(value: unknown): value is Error {
  // Not only `instanceof`: an error from another realm (a test runner, a
  // worker) isn't an instance of this realm's Error.
  return (
    value instanceof Error ||
    Object.prototype.toString.call(value) === '[object Error]'
  );
}

/**
 * A copy of `value` that's safe to hand to `JSON.stringify`: errors become
 * their name, message and stack, before their own `toJSON` can add more;
 * loops and bigints, which would throw, become text.
 */
function printable(value: unknown, parents: unknown[] = []): unknown {
  if (isError(value)) {
    return { name: value.name, message: value.message, stack: value.stack };
  }
  if (typeof value === 'bigint') return value.toString();
  if (value === null || typeof value !== 'object') return value;
  if (parents.includes(value)) return '[Circular]';
  const inside = [...parents, value];
  if (Array.isArray(value)) return value.map(item => printable(item, inside));
  // A Date, or anything else that says how it's printed.
  if (typeof (value as { toJSON?: unknown }).toJSON === 'function') {
    return value;
  }
  const copy: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    copy[key] = printable(item, inside);
  }
  return copy;
}

function text(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    const json = JSON.stringify(printable(value));
    return json === undefined ? String(value) : json;
  } catch {
    return '[unprintable]';
  }
}

export class Logger {
  private config: LoggerConfig;

  constructor(config: Partial<LoggerConfig> = {}) {
    this.config = createLoggerConfig(config);
  }

  private formatMessage(
    level: LogLevel,
    message: unknown,
    data?: unknown
  ): string {
    const timestamp = new Date().toISOString();
    const formattedData = data === undefined ? '' : ` ${text(data)}`;
    return maskEmails(
      `[${level.toUpperCase()}] ${timestamp}: ${text(message)}${formattedData}`
    );
  }

  log(message: unknown, data?: unknown): void {
    if (!shouldLog('log', this.config)) return;
    console.log(this.formatMessage('log', message, data));
  }

  error(message: unknown, data?: unknown): void {
    if (!shouldLog('error', this.config)) return;
    console.error(this.formatMessage('error', message, data));
  }

  warn(message: unknown, data?: unknown): void {
    if (!shouldLog('warn', this.config)) return;
    console.warn(this.formatMessage('warn', message, data));
  }

  debug(message: unknown, data?: unknown): void {
    if (!shouldLog('debug', this.config)) return;
    console.debug(this.formatMessage('debug', message, data));
  }
}

export const logger = new Logger();
