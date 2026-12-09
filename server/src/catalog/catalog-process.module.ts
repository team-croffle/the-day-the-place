import { Module } from '@nestjs/common';

import { appConfig } from '../app-config';
import { DatabaseModule } from '../database/database.module';
import { CatalogModule } from './catalog.module';

/**
 * 카탈로그 작업자와 일회성 채우기만 띄운다.
 * 로그인 모듈을 넣지 않는다. 운영 작업자에는 인증 키와 메일 키가 없다.
 */
@Module({
  imports: [appConfig, DatabaseModule, CatalogModule],
})
export class CatalogProcessModule {}
