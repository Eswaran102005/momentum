import pino from 'pino';

export function createLogger(level: string = 'info') {
  return pino({
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.token',
        '*.idToken',
        '*.secret',
        '*.serviceAccountJson',
      ],
      censor: '[REDACTED]',
    },
    base: {
      service: 'momentum-backend',
    },
  });
}

export type AppLogger = ReturnType<typeof createLogger>;

