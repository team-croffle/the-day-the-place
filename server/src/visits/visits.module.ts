import { Module } from '@nestjs/common';

import { PlacesModule } from '../places/places.module';
import { VisitsController } from './visits.controller';
import { VisitsService } from './visits.service';

@Module({
  imports: [PlacesModule],
  controllers: [VisitsController],
  providers: [VisitsService],
})
export class VisitsModule {}
