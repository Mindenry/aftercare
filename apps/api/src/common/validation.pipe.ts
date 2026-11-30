import { Injectable, ValidationPipe, type ArgumentMetadata } from '@nestjs/common';

/**
 * Bodies reject unknown keys (contract 2.3); reads strip unknown query keys
 * (contract 2.2). The stock pipe can only do one, so this delegates per location.
 */
@Injectable()
export class GlobalValidationPipe extends ValidationPipe {
  constructor() {
    super({
      transform: true,
      whitelist: true,
      transformOptions: { enableImplicitConversion: false },
    });
  }

  override async transform(value: unknown, metadata: ArgumentMetadata): Promise<unknown> {
    const pipe = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: metadata.type === 'body',
      transformOptions: { enableImplicitConversion: false },
    });
    return pipe.transform(value, metadata);
  }
}
