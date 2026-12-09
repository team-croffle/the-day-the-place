import 'reflect-metadata';
import { Logger, Module, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module';
import { PlacesModule } from '../places/places.module';
import { CATALOG_REFRESH_DISABLED } from './catalog-refresh';
import { formatWarmCounts } from './catalog-warm-plan';
import { CatalogWarmService } from './catalog-warm.service';

@Module({
  imports: [AppModule, PlacesModule],
})
class CatalogWarmModule {}

async function main(): Promise<void> {
  process.env[CATALOG_REFRESH_DISABLED] = '1';
  const logger = new Logger('CatalogWarm');
  let app: INestApplicationContext | undefined;
  try {
    app = await NestFactory.createApplicationContext(CatalogWarmModule, {
      bufferLogs: false,
    });
    app.enableShutdownHooks();
    const result = await app.get(CatalogWarmService).run();
    logger.log(formatWarmCounts(result));
  } catch (error) {
    logger.error(error instanceof Error ? error.message : 'catalog warm failed');
    process.exitCode = 1;
  } finally {
    await app?.close();
  }
}

void main();
