import {
  PLACE_KINDS,
  PLACE_SOURCES,
  type PlaceKind,
  type PlaceSource,
  type SaveReviewPayload,
  type UpdateReviewPayload,
} from '@nest-vue/shared';
import { IsIn, IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class SaveReviewDto implements SaveReviewPayload {
  @IsIn(PLACE_SOURCES)
  source!: PlaceSource;

  @IsString()
  @Length(1, 64)
  placeId!: string;

  @IsString()
  @Length(1, 120)
  name!: string;

  @IsIn(PLACE_KINDS)
  kind!: PlaceKind;

  @IsString()
  @Length(1, 1000)
  body!: string;

  @IsOptional()
  @IsUUID()
  visitId?: string | null;
}

export class UpdateReviewDto implements UpdateReviewPayload {
  @IsString()
  @Length(1, 1000)
  body!: string;
}

export class ReviewListQuery {
  @IsIn(PLACE_SOURCES)
  source!: PlaceSource;

  @IsString()
  @Length(1, 64)
  placeId!: string;
}
