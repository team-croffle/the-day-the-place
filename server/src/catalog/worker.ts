import 'reflect-metadata';
import { Logger, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { CatalogProcessModule } from './catalog-process.module';
import { CatalogWorkerService } from './catalog-worker.service';

const DEFAULT_WAIT_URL = 'http://localhost:3000/api/health';

async function main(): Promise<void> {
  const stop = new AbortController();
  const halt = (): void => {
    stop.abort();
  };
  process.on('SIGINT', halt);
  process.on('SIGTERM', halt);
  const logger = new Logger('CatalogWorker');
  const url = process.env.CATALOG_WAIT_URL?.trim() || DEFAULT_WAIT_URL;
  await waitForApi(url, stop.signal, logger);
  if (stop.signal.aborted) {
    return;
  }
  let app: INestApplicationContext | undefined;
  try {
    app = await NestFactory.createApplicationContext(CatalogProcessModule, {
      bufferLogs: false,
    });
    app.enableShutdownHooks();
    await app.get(CatalogWorkerService).loop(stop.signal);
  } catch (error) {
    logger.error(error instanceof Error ? error.message : 'catalog worker failed');
    process.exitCode = 1;
  } finally {
    await app?.close();
  }
}

async function waitForApi(url: string, stop: AbortSignal, logger: Logger): Promise<void> {
  let logged = false;
  while (!stop.aborted) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return;
      }
    } catch {
      // 서버가 아직 요청을 받지 않는다.
    }
    if (!logged) {
      logger.log('API 준비를 기다립니다');
      logged = true;
    }
    await sleep(2_000, stop);
  }
}

function sleep(ms: number, stop: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    stop.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

void main();
