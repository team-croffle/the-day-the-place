import { PLACE_SOURCES, type CheckInPayload, type PlaceSource } from '@nest-vue/shared';
import { Type } from 'class-transformer';
import { IsIn, IsNumber, IsString, Length, Max, Min } from 'class-validator';

export class CheckInDto implements CheckInPayload {
  @IsIn(PLACE_SOURCES)
  source!: PlaceSource;

  @IsString()
  @Length(1, 64)
  placeId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng!: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  accuracy!: number;
}
