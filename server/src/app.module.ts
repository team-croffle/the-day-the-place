import { Module } from '@nestjs/common';

import { AdminModule } from './admin/admin.module';
import { appConfig } from './app-config';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { CollectorModule } from './collector/collector.module';
import { DatabaseModule } from './database/database.module';
import { ExhibitionsModule } from './exhibitions/exhibitions.module';
import { FavoritesModule } from './favorites/favorites.module';
import { HealthModule } from './health/health.module';
import { PlacesModule } from './places/places.module';
import { PlansModule } from './plans/plans.module';
import { ReviewsModule } from './reviews/reviews.module';
import { UsersModule } from './users/users.module';
import { VisitsModule } from './visits/visits.module';

@Module({
  imports: [
    appConfig,
    DatabaseModule,
    CatalogModule,
    AuthModule,
    AdminModule,
    HealthModule,
    PlacesModule,
    ExhibitionsModule,
    FavoritesModule,
    PlansModule,
    VisitsModule,
    ReviewsModule,
    CollectorModule,
    UsersModule,
  ],
})
export class AppModule {}
