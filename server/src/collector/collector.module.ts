import { Module } from '@nestjs/common';

import { PlacesModule } from '../places/places.module';
import { CollectorSecretGuard } from './collector-secret.guard';
import { CollectorController } from './collector.controller';
import { CollectorService } from './collector.service';

@Module({
  imports: [PlacesModule],
  controllers: [CollectorController],
  providers: [CollectorService, CollectorSecretGuard],
  exports: [CollectorService],
})
export class CollectorModule {}
