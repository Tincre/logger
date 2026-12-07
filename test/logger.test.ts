import { Logger, logger as exportedLogger, maskEmails } from '../src/logger';
import { LoggerConfig } from '../src/config';

describe('Logger', () => {
  const env = process.env;
  // Made for each test, with no LOG_LEVEL set. The exported `logger` took
  // its level when this file was loaded, from whatever the shell had set.
  let logger: Logger;
  let consoleLogSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;
  let consoleWarnSpy: jest.SpyInstance;
  let consoleDebugSpy: jest.SpyInstance;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.LOG_LEVEL;
    process.env.NODE_ENV = 'test';
    logger = new Logger();
    consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
    consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
    consoleDebugSpy = jest.spyOn(console, 'debug').mockImplementation();
  });

  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it('exports a logger ready to use', () => {
    expect(exportedLogger).toBeInstanceOf(Logger);
  });

  /** The one line `spy` was given. */
  function printed(spy: jest.SpyInstance): string {
    expect(spy).toHaveBeenCalledTimes(1);
    return (spy.mock.calls[0] as string[])[0];
  }

  it('logs messages at the correct levels', () => {
    logger.log('Log message');
    logger.error('Error message');
    logger.warn('Warning message');
    logger.debug('Debug message');

    expect(printed(consoleLogSpy)).toContain('Log message');
    expect(printed(consoleErrorSpy)).toContain('Error message');
    expect(printed(consoleWarnSpy)).toContain('Warning message');
    expect(printed(consoleDebugSpy)).toContain('Debug message');
  });

  it('prints everything but debug in production', () => {
    const prodLogger = new Logger({ isProduction: true });

    prodLogger.log('Log message');
    prodLogger.error('Error message');
    prodLogger.warn('Warning message');
    prodLogger.debug('Should not log');

    expect(printed(consoleLogSpy)).toContain('Log message');
    expect(printed(consoleErrorSpy)).toContain('Error message');
    expect(printed(consoleWarnSpy)).toContain('Warning message');
    expect(consoleDebugSpy).not.toHaveBeenCalled();
  });

  it('prints debug in production when the level says so', () => {
    new Logger({ isProduction: true, logLevel: 'debug' }).debug('Debugging');
    expect(printed(consoleDebugSpy)).toContain('Debugging');
  });

  it('respects log level settings', () => {
    const config: LoggerConfig = { logLevel: 'warn', isProduction: false };
    const warnLogger = new Logger(config);

    warnLogger.log('Should not log');
    warnLogger.error('Should log error');
    warnLogger.warn('Should log warning');
    warnLogger.debug('Should not log');

    expect(consoleLogSpy).not.toHaveBeenCalled();
    expect(printed(consoleErrorSpy)).toContain('Should log error');
    expect(printed(consoleWarnSpy)).toContain('Should log warning');
    expect(consoleDebugSpy).not.toHaveBeenCalled();
  });

  it('starts each line with its level and the time', () => {
    logger.warn('Low disk space');
    expect(printed(consoleWarnSpy)).toMatch(
      /^\[WARN\] \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z: Low disk space$/
    );
  });

  it('prints data after the message', () => {
    logger.log('Saved', { pid: 'abc123', budget: 500 });
    expect(printed(consoleLogSpy)).toMatch(
      /: Saved \{"pid":"abc123","budget":500\}$/
    );
  });

  it('prints data that is zero, false or empty', () => {
    logger.log('Count', 0);
    logger.warn('Flag', false);
    logger.error('Text', '');
    expect(printed(consoleLogSpy)).toMatch(/: Count 0$/);
    expect(printed(consoleWarnSpy)).toMatch(/: Flag false$/);
    expect(printed(consoleErrorSpy)).toMatch(/: Text $/);
  });

  describe('emails', () => {
    it('masks an email in the message', () => {
      logger.log('Invited jane.doe+ads@example.com to the team');
      const line = printed(consoleLogSpy);
      expect(line).toContain('Invited j***@example.com to the team');
      expect(line).not.toContain('jane.doe');
    });

    it('masks emails in the data, however deep', () => {
      logger.warn('Not found', {
        clientEmail: 'jane@example.co.uk',
        team: [{ email: 'sam@b00st.com' }],
      });
      const line = printed(consoleWarnSpy);
      expect(line).toContain('"clientEmail":"j***@example.co.uk"');
      expect(line).toContain('"email":"s***@b00st.com"');
    });

    it('masks an email in an error and in a URL', () => {
      logger.error(
        'Lookup failed for https://api.example.com/users?email=jane%40example.com',
        new Error('No user jane@example.com')
      );
      const line = printed(consoleErrorSpy);
      expect(line).toContain('email=j***%40example.com');
      expect(line).toContain('No user j***@example.com');
      expect(line).not.toContain('jane');
    });

    it('leaves text that only looks a little like an email', () => {
      expect(maskEmails('@tincre/logger and typescript@4.2.4')).toBe(
        '@tincre/logger and typescript@4.2.4'
      );
    });

    it('masks an email with an accent or an apostrophe in it', () => {
      expect(maskEmails('josé@example.com')).toBe('j***@example.com');
      expect(maskEmails("mary.o'brien@example.com")).toBe('m***@example.com');
      expect(maskEmails('jane@bücher.de')).toBe('j***@bücher.de');
    });

    it("leaves an image's file name", () => {
      expect(maskEmails('https://cdn.example.com/banner@2x.png')).toBe(
        'https://cdn.example.com/banner@2x.png'
      );
      expect(maskEmails('jane@2x.com')).toBe('j***@2x.com');
    });

    it('reads a long run of letters once, not once for each letter', () => {
      const started = Date.now();
      expect(maskEmails('a'.repeat(200000))).toHaveLength(200000);
      expect(Date.now() - started).toBeLessThan(2000);
    });
  });

  describe('errors', () => {
    it('prints an error as its name, message and stack', () => {
      const error = new TypeError('Something went wrong');
      logger.error('Unexpected', error);
      const line = printed(consoleErrorSpy);
      const data = JSON.parse(line.slice(line.indexOf('{'))) as Record<
        string,
        string
      >;
      expect(data).toEqual({
        name: 'TypeError',
        message: 'Something went wrong',
        stack: error.stack,
      });
    });

    it('prints nothing else an error carries, not even through toJSON', () => {
      // The shape of an HTTP client's network error.
      const config = { headers: { Authorization: 'Bearer sk_live_secret' } };
      const error = Object.assign(new Error('timeout of 2000ms exceeded'), {
        config,
        toJSON: (): unknown => ({ message: 'timeout', config }),
      });
      logger.error('Request failed', error);
      logger.warn('Request failed', { attempt: 2, error });
      for (const line of [printed(consoleErrorSpy), printed(consoleWarnSpy)]) {
        expect(line).toContain('timeout of 2000ms exceeded');
        expect(line).not.toContain('sk_live_secret');
        expect(line).not.toContain('headers');
      }
    });

    it("prints an error the same way inside another object's toJSON", () => {
      const config = { headers: { Authorization: 'Bearer sk_live_secret' } };
      const error = Object.assign(new Error('timeout of 2000ms exceeded'), {
        toJSON: (): unknown => ({ message: 'timeout', config }),
      });
      logger.error('Job failed', { toJSON: (): unknown => ({ id: 7, error }) });
      const line = printed(consoleErrorSpy);
      expect(line).toContain('"id":7');
      expect(line).toContain('timeout of 2000ms exceeded');
      expect(line).not.toContain('sk_live_secret');
    });

    it("prints an error's code when it is text or a number", () => {
      const refused = Object.assign(new Error('connect failed'), {
        code: 'ECONNREFUSED',
      });
      const numbered = Object.assign(new Error('exited'), { code: 137 });
      const odd = Object.assign(new Error('odd'), { code: { secret: 'x' } });
      logger.error('Refused', refused);
      logger.warn('Numbered', numbered);
      logger.log('Odd', odd);
      expect(printed(consoleErrorSpy)).toContain('"code":"ECONNREFUSED"');
      expect(printed(consoleWarnSpy)).toContain('"code":137');
      expect(printed(consoleLogSpy)).not.toContain('code');
    });

    it("prints an error's cause when it is an error, cut down the same way", () => {
      const inner = Object.assign(new Error('timeout for jane@example.com'), {
        code: 'ETIMEDOUT',
        config: { headers: { Authorization: 'Bearer sk_live_secret' } },
      });
      const outer = Object.assign(new Error('Could not save'), {
        cause: inner,
      });
      logger.error('Save failed', outer);
      const line = printed(consoleErrorSpy);
      const data = JSON.parse(line.slice(line.indexOf('{'))) as {
        cause: Record<string, unknown>;
      };
      expect(Object.keys(data.cause).sort()).toEqual([
        'code',
        'message',
        'name',
        'stack',
      ]);
      expect(data.cause.message).toBe('timeout for j***@example.com');
      expect(line).not.toContain('sk_live_secret');
    });

    it('leaves out a cause that is not an error', () => {
      const error = Object.assign(new Error('Could not save'), {
        cause: { token: 'sk_live_secret' },
      });
      logger.error('Save failed', error);
      const line = printed(consoleErrorSpy);
      expect(line).not.toContain('cause');
      expect(line).not.toContain('sk_live_secret');
    });

    it('stops at a cause that loops back', () => {
      const first = new Error('first') as Error & { cause?: unknown };
      const second = Object.assign(new Error('second'), { cause: first });
      first.cause = second;
      logger.error('Loop', first);
      expect(printed(consoleErrorSpy)).toContain('"cause":"[Circular]"');
    });

    it('prints an error given as the message', () => {
      logger.error(new Error('Only an error'));
      expect(printed(consoleErrorSpy)).toContain('"message":"Only an error"');
    });
  });

  describe('data that JSON refuses', () => {
    it('prints a loop as [Circular]', () => {
      const loop: Record<string, unknown> = { name: 'loop' };
      loop.self = loop;
      logger.log('Loop', loop);
      expect(printed(consoleLogSpy)).toContain(
        '{"name":"loop","self":"[Circular]"}'
      );
    });

    it('prints the same object twice when it is not a loop', () => {
      const shared = { id: 1 };
      logger.log('Twice', { first: shared, second: shared });
      expect(printed(consoleLogSpy)).toContain(
        '{"first":{"id":1},"second":{"id":1}}'
      );
    });

    it('prints a bigint, a date and undefined', () => {
      logger.log('Values', {
        big: BigInt(10),
        when: new Date('2026-12-06T00:00:00.000Z'),
      });
      logger.warn(undefined);
      expect(printed(consoleLogSpy)).toContain(
        '{"big":"10","when":"2026-12-06T00:00:00.000Z"}'
      );
      expect(printed(consoleWarnSpy)).toMatch(/: undefined$/);
    });

    it('prints a bigint and a loop that a toJSON gives', () => {
      const row = {
        toJSON(): unknown {
          return { id: BigInt(10), row };
        },
      };
      logger.log('Row', row);
      expect(printed(consoleLogSpy)).toContain(
        '{"id":"10","row":"[Circular]"}'
      );
    });

    it('says so when data cannot be printed at all', () => {
      logger.log('Broken', {
        toJSON() {
          throw new Error('no');
        },
      });
      expect(printed(consoleLogSpy)).toMatch(/: Broken \[unprintable\]$/);
    });
  });
});
