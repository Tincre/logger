export const LOG_LEVELS = ['debug', 'log', 'warn', 'error'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export type LoggerConfig = {
  /** The lowest level printed. */
  logLevel: LogLevel;
  /** Whether this is a production build. It only picks the default level. */
  isProduction: boolean;
};

function isLogLevel(value: unknown): value is LogLevel {
  return LOG_LEVELS.includes(value as LogLevel);
}

/** What `read` gives, or undefined where there is no `process.env`. */
function fromEnv(read: () => string | undefined): string | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/**
 * The config a logger runs with. Anything not given comes from the
 * environment: `isProduction` from `NODE_ENV`, and `logLevel` from
 * `LOG_LEVEL`, or else `log` in production and `debug` everywhere else.
 */
export function createLoggerConfig(
  config: Partial<LoggerConfig> = {}
): LoggerConfig {
  // Written out in full, not looked up by name: bundlers replace
  // `process.env.NODE_ENV` in browser code only when it's spelled like this.
  // Read without asking first whether `process` is there: in a browser it
  // often isn't, and the bundler has already put the value in its place.
  const nodeEnv = fromEnv(() => process.env.NODE_ENV);
  const envLevel = fromEnv(() => process.env.LOG_LEVEL)
    ?.trim()
    .toLowerCase();

  const isProduction = config.isProduction ?? nodeEnv === 'production';
  const logLevel = isLogLevel(config.logLevel)
    ? config.logLevel
    : isLogLevel(envLevel)
      ? envLevel
      : isProduction
        ? 'log'
        : 'debug';
  return { logLevel, isProduction };
}

export function shouldLog(level: LogLevel, config: LoggerConfig): boolean {
  return LOG_LEVELS.indexOf(level) >= LOG_LEVELS.indexOf(config.logLevel);
}
