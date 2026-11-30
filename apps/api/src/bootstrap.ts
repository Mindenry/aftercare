import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { json } from 'express';
import { requestIdMiddleware } from './common/request-id.middleware';
import { GlobalValidationPipe } from './common/validation.pipe';
import { corsOrigins } from './config/env';

/**
 * One place that shapes the HTTP app, used by main.ts and the test harness, so
 * tests exercise the same middleware, prefix, guards and envelope as production.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService);
  const expressApp = app as NestExpressApplication;

  app.setGlobalPrefix('api/v1', { exclude: ['health/live', 'health/ready'] });

  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(cookieParser());
  app.use(json({ limit: config.get<string>('MAX_JSON_LIMIT') ?? '1mb' }));
  expressApp.useBodyParser('json', { limit: config.get<string>('MAX_JSON_LIMIT') ?? '1mb' });

  const origins = corsOrigins(config.get<string>('CORS_ORIGINS') ?? '');
  app.enableCors({
    origin: origins.length > 0 ? origins : false,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'x-csrf-token', 'x-request-id', 'If-Match', 'Idempotency-Key'],
    exposedHeaders: ['x-request-id', 'x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset', 'retry-after'],
  });

  app.useGlobalPipes(new GlobalValidationPipe());
  app.enableShutdownHooks();

  const swaggerEnabled =
    config.get<boolean>('SWAGGER_ENABLED') ?? config.get<string>('NODE_ENV') !== 'production';
  if (swaggerEnabled) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('AFTERCARE API')
        .setDescription('Warranty and field service operations API')
        .setVersion('1.0')
        .addCookieAuth('aftercare_session', { type: 'apiKey', in: 'cookie' })
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document, {
      swaggerOptions: { persistAuthorization: false },
    });
  }
}
