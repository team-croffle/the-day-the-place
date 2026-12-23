import {
  PLACE_SOURCES,
  PLAN_TRANSPORTS,
  PLAN_VISIBILITIES,
  type PlaceSource,
  type PlanTransport,
  type PlanVisibility,
  type SavePlanPayload,
  type SavePlanStopPayload,
} from '@nest-vue/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsString,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SavePlanDto implements SavePlanPayload {
  @IsString()
  @Length(1, 80)
  title!: string;

  @Matches(DATE)
  startsOn!: string;

  @Matches(DATE)
  endsOn!: string;

  @IsIn(PLAN_VISIBILITIES)
  visibility!: PlanVisibility;

  @IsIn(PLAN_TRANSPORTS)
  transport!: PlanTransport;
}

export class PlanStopInputDto implements SavePlanStopPayload {
  @Matches(DATE)
  date!: string;

  @IsIn(PLACE_SOURCES)
  source!: PlaceSource;

  @IsString()
  @Length(1, 64)
  placeId!: string;
}

export class ReplacePlanStopsDto {
  @IsArray()
  @ArrayMaxSize(14 * 12)
  @ValidateNested({ each: true })
  @Type(() => PlanStopInputDto)
  stops!: PlanStopInputDto[];
}
