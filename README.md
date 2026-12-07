# @tincre/logger

[![npm package][npm-img]][npm-url]  
[![Build Status][build-img]][build-url]  
[![Downloads][downloads-img]][downloads-url]  
[![Issues][issues-img]][issues-url]  
[![Code Coverage][codecov-img]][codecov-url]  
[![Commitizen Friendly][commitizen-img]][commitizen-url]  
[![Semantic Release][semantic-release-img]][semantic-release-url]

## Install

```bash
npm install @tincre/logger
```

## Usage

```ts
import { logger } from '@tincre/logger';

logger.debug('Fetching API data', { endpoint: '/users', method: 'GET' });
logger.log('User logged in', { userId: 123 });
logger.warn('Low disk space', { availableGB: 2 });
logger.error('Database connection failed', new Error('Connection timeout'));
```

Each call prints one line: the level, the time, the message, and the data
if there is any.

```
[ERROR] 2026-12-06T12:00:00.000Z: Database connection failed {"name":"Error","message":"Connection timeout","stack":"Error: Connection timeout\n    at …"}
```

## What's printed, and when

`logger.error`, `logger.warn` and `logger.log` print everywhere, production
included. `logger.debug` prints everywhere but production.

| Level   | Outside production | In production |
| ------- | ------------------ | ------------- |
| `debug` | printed            | not printed   |
| `log`   | printed            | printed       |
| `warn`  | printed            | printed       |
| `error` | printed            | printed       |

Production means `NODE_ENV` is `production`. To change the lowest level
printed, set `LOG_LEVEL` to `debug`, `log`, `warn` or `error`, or make your
own logger:

```ts
import { Logger } from '@tincre/logger';

const quiet = new Logger({ logLevel: 'error' });
```

`new Logger(config)` takes `logLevel` and `isProduction`. What you give
comes first, then `LOG_LEVEL`, then the default for the environment.

## What's kept out of the logs

**Email addresses are masked** wherever they appear: in the message, in the
data at any depth, in an error's message, and in a URL. The first character
and the domain stay, so one person's lines can still be told apart.

```ts
logger.log('Invited jane.doe@example.com', { by: 'sam@example.com' });
// [LOG] …: Invited j***@example.com {"by":"s***@example.com"}
```

`maskEmails(text)` is exported if you need the same masking elsewhere.

**An error prints as its name, message and stack**, its `code` when that's
text or a number (Node's `ECONNREFUSED`, Prisma's `P2002`), and its `cause`
when that's an error too, printed the same way. Nothing else: its other
properties and its `toJSON` are never printed, at the top of the data or
inside it. Errors from HTTP clients such as axios carry the request, with
its headers and API keys.

Nothing else is removed. Don't pass tokens, keys, passwords or signed URLs
to the logger.

## API

### `logger.debug(message, data?)`, `logger.log(…)`, `logger.warn(…)`, `logger.error(…)`

- `message`: usually a string. Anything else is printed as `data` is.
- `data` (optional): anything. Objects and arrays print as JSON; a loop
  prints as `"[Circular]"` and a bigint as its digits.

### `new Logger(config?)`

- `logLevel`: `'debug' | 'log' | 'warn' | 'error'`, the lowest level
  printed.
- `isProduction`: whether this is a production build. It only picks the
  default `logLevel`: `log` in production, `debug` elsewhere.

### `maskEmails(text)`

Returns `text` with every email address masked.

## Environment variables

| Variable    | What it does                                                 |
| ----------- | ------------------------------------------------------------ |
| `NODE_ENV`  | `production` turns `debug` off by default.                   |
| `LOG_LEVEL` | The lowest level printed: `debug`, `log`, `warn` or `error`. |

`LOG_LEVEL` is read where the code runs, so it only reaches a server. In a
browser, the bundler fills in `NODE_ENV` but not `LOG_LEVEL`. To change the
level there, make your own logger with `new Logger({ logLevel })`.

## Upgrading from 0.0.x

Versions up to 0.0.6 printed nothing when `NODE_ENV` was `production`.
From 0.1.0, `log`, `warn` and `error` print there. Before you upgrade,
read what your calls print: anything that was hidden in production will
now be in your logs. To keep production as quiet as before, set
`LOG_LEVEL=error`; there is no setting that prints nothing.

`LOG_LEVEL` doesn't reach a browser. Code that runs there now prints
`log`, `warn` and `error` to each visitor's console, whatever `LOG_LEVEL`
is on the server. To quiet it, use `new Logger({ logLevel: 'error' })` in
place of `logger`.

---

## Contributing

We welcome contributions! Please follow our commit guidelines and open issues if you encounter any problems.

---

[build-img]: https://github.com/Tincre/logger/actions/workflows/release.yml/badge.svg
[build-url]: https://github.com/Tincre/logger/actions/workflows/release.yml
[downloads-img]: https://img.shields.io/npm/dt/@tincre/logger
[downloads-url]: https://www.npmtrends.com/@tincre/logger
[npm-img]: https://img.shields.io/npm/v/@tincre/logger
[npm-url]: https://www.npmjs.com/package/@tincre/logger
[issues-img]: https://img.shields.io/github/issues/Tincre/logger
[issues-url]: https://github.com/Tincre/logger/issues
[codecov-img]: https://codecov.io/gh/Tincre/logger/branch/main/graph/badge.svg
[codecov-url]: https://codecov.io/gh/Tincre/logger
[semantic-release-img]: https://img.shields.io/badge/%20%20%F0%9F%93%A6%F0%9F%9A%80-semantic--release-e10079.svg
[semantic-release-url]: https://github.com/semantic-release/semantic-release
[commitizen-img]: https://img.shields.io/badge/commitizen-friendly-brightgreen.svg
[commitizen-url]: http://commitizen.github.io/cz-cli/
