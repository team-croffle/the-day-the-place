import 'reflect-metadata';
import { Logger, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { CatalogProcessModule } from './catalog-process.module';
import { CatalogWorkerService } from './catalog-worker.service';

async function main(): Promise<void> {
  const logger = new Logger('CatalogWarm');
  let app: INestApplicationContext | undefined;
  try {
    app = await NestFactory.createApplicationContext(CatalogProcessModule, {
      bufferLogs: false,
    });
    app.enableShutdownHooks();
    const ran = await app.get(CatalogWorkerService).runOnce();
    if (!ran) {
      process.exitCode = 1;
    }
  } catch (error) {
    logger.error(error instanceof Error ? error.message : 'catalog warm failed');
    process.exitCode = 1;
  } finally {
    await app?.close();
  }
}

void main();
