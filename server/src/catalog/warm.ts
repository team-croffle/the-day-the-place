import 'reflect-metadata';
import { Logger, Module, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from '../app.module';
import { PlacesModule } from '../places/places.module';
import { CatalogWarmService } from './catalog-warm.service';

@Module({
  imports: [AppModule, PlacesModule],
  providers: [CatalogWarmService],
})
class CatalogWarmModule {}

async function main(): Promise<void> {
  const logger = new Logger('CatalogWarm');
  let app: INestApplicationContext | undefined;
  try {
    app = await NestFactory.createApplicationContext(CatalogWarmModule, {
      bufferLogs: false,
    });
    app.enableShutdownHooks();
    const result = await app.get(CatalogWarmService).run();
    logger.log(
      `장소 ${result.places}건, 특별전 ${result.exhibitions}건, 상세 ${result.details}건, 유지 ${result.kept}건`,
    );
  } catch (error) {
    logger.error(error instanceof Error ? error.message : 'catalog warm failed');
    process.exitCode = 1;
  } finally {
    await app?.close();
  }
}

void main();
