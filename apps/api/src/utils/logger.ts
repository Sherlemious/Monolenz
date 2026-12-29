import winston from 'winston';

interface LogContext {
  requestId?: string;
  userId?: string;
  operation?: string;
  duration?: number;
  [key: string]: unknown;
}

/** Errors have no enumerable fields, so without this they are logged as `{}`. */
function describeError(error: unknown, depth = 0): unknown {
  if (!(error instanceof Error)) return error;
  const { code, cause } = error as Error & { code?: unknown };
  return {
    name: error.name,
    message: error.message,
    ...(code === undefined ? {} : { code }),
    ...(depth === 0 ? { stack: error.stack } : {}),
    ...(cause === undefined || depth > 3 ? {} : { cause: describeError(cause, depth + 1) }),
  };
}

export class Logger {
  private logger: winston.Logger;

  constructor(private service: string) {
    this.logger = winston.createLogger({
      level: process.env.LOG_LEVEL || 'info',
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json(),
        winston.format.printf(({ timestamp, level, message, service, ...meta }) => {
          return JSON.stringify({
            timestamp,
            level,
            message,
            service: service || this.service,
            ...meta,
          });
        })
      ),
      defaultMeta: { service: this.service },
      transports: [
        new winston.transports.Console({
          format: winston.format.combine(winston.format.colorize(), winston.format.simple()),
        }),
      ],
    });
  }

  info(message: string, context?: LogContext) {
    this.logger.info(message, context);
  }

  error(message: string, context?: LogContext & { error?: Error }) {
    this.logger.error(
      message,
      context && 'error' in context ? { ...context, error: describeError(context.error) } : context
    );
  }

  warn(message: string, context?: LogContext) {
    this.logger.warn(
      message,
      context && 'error' in context ? { ...context, error: describeError(context.error) } : context
    );
  }

  debug(message: string, context?: LogContext) {
    this.logger.debug(message, context);
  }
}
