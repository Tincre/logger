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
 * - An error prints as its name, message, stack, code and cause and nothing
 *   else. Errors from HTTP clients often carry the request, with its
 *   headers and keys.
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
//
// - Letters and digits are any alphabet's, so `josé@example.com` is masked.
// - The name before the `@` is at most 64 characters, as an address's is.
//   With no limit, a long run of letters with no `@` after it is read again
//   from each of its characters: 100,000 of them took 11 seconds.
// - `@2x.png` ends an image's file name. It isn't a domain.
const EMAIL =
  /([\p{L}\p{N}])[\p{L}\p{N}._%+'-]{0,63}(@|%40)(?!\dx\.(?:png|jpe?g|gif|webp|avif|svg)\b)((?:[\p{L}\p{N}-]+\.)+\p{L}{2,})/gu;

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
 * What's printed of an error: its name, message and stack, its `code` when
 * that's text or a number (Node's `ECONNREFUSED`, Prisma's `P2002`), and its
 * `cause` when that's an error too, printed the same way. Nothing else: an
 * HTTP client's error also carries the request, with its headers and keys.
 */
function printableError(error: Error, parents: unknown[]): unknown {
  const copy: Record<string, unknown> = {
    name: error.name,
    message: error.message,
    stack: error.stack,
  };
  const { code, cause } = error as { code?: unknown; cause?: unknown };
  if (typeof code === 'string' || typeof code === 'number') copy.code = code;
  if (isError(cause)) {
    copy.cause = parents.includes(cause)
      ? '[Circular]'
      : printableError(cause, [...parents, error]);
  }
  return copy;
}

/**
 * A copy of `value` that's safe to hand to `JSON.stringify`: errors are cut
 * down to what `printableError` keeps, before their own `toJSON` can add
 * more; loops and bigints, which would throw, become text.
 */
function printable(value: unknown, parents: unknown[] = []): unknown {
  if (isError(value)) return printableError(value, parents);
  if (typeof value === 'bigint') return value.toString();
  if (value === null || typeof value !== 'object') return value;
  if (parents.includes(value)) return '[Circular]';
  const inside = [...parents, value];
  if (Array.isArray(value)) return value.map(item => printable(item, inside));
  // A Date, or anything else that says how it's printed. What it gives is
  // checked like any other value: it can hold an error, a loop or a bigint.
  const { toJSON } = value as { toJSON?: unknown };
  if (typeof toJSON === 'function') {
    const json: unknown = toJSON.call(value);
    if (json !== value) return printable(json, inside);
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
