import { createLoggerConfig, shouldLog, LoggerConfig } from '../src/config';

describe('createLoggerConfig', () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.LOG_LEVEL;
    process.env.NODE_ENV = 'test';
  });

  afterEach(() => {
    process.env = env;
  });

  it('prints everything outside production', () => {
    expect(createLoggerConfig()).toEqual({
      logLevel: 'debug',
      isProduction: false,
    });
  });

  it('leaves debug off in production', () => {
    process.env.NODE_ENV = 'production';
    expect(createLoggerConfig()).toEqual({
      logLevel: 'log',
      isProduction: true,
    });
  });

  it('takes the level from LOG_LEVEL', () => {
    process.env.NODE_ENV = 'production';
    process.env.LOG_LEVEL = 'debug';
    expect(createLoggerConfig().logLevel).toBe('debug');
    process.env.LOG_LEVEL = 'error';
    expect(createLoggerConfig().logLevel).toBe('error');
  });

  it('ignores a LOG_LEVEL that is not a level', () => {
    process.env.NODE_ENV = 'production';
    process.env.LOG_LEVEL = 'loud';
    expect(createLoggerConfig().logLevel).toBe('log');
  });

  it('puts the given config ahead of the environment', () => {
    process.env.NODE_ENV = 'production';
    process.env.LOG_LEVEL = 'error';
    expect(
      createLoggerConfig({ logLevel: 'warn', isProduction: false })
    ).toEqual({ logLevel: 'warn', isProduction: false });
  });

  it('picks the default level from a given isProduction', () => {
    expect(createLoggerConfig({ isProduction: true }).logLevel).toBe('log');
  });

  it('ignores a given level that is not a level', () => {
    expect(
      createLoggerConfig({ logLevel: 'loud' as LoggerConfig['logLevel'] })
        .logLevel
    ).toBe('debug');
  });
});

describe('shouldLog', () => {
  const config: LoggerConfig = { logLevel: 'warn', isProduction: false };

  it('returns true for messages at or above the configured level', () => {
    expect(shouldLog('warn', config)).toBe(true);
    expect(shouldLog('error', config)).toBe(true);
  });

  it('returns false for messages below the configured level', () => {
    expect(shouldLog('log', config)).toBe(false);
    expect(shouldLog('debug', config)).toBe(false);
  });
});
