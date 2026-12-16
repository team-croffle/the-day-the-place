import type { ApiResponse, PlanCard, PlanDetail } from '@nest-vue/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  OptionalSessionGuard,
  type SessionRequest,
  SessionUserGuard,
} from '../auth/session-user.guard';
import { ReplacePlanStopsDto, SavePlanDto } from './dto/plan.dto';
import { PlansService } from './plans.service';

const SHARE_TOKEN = /^[a-f0-9]{32}$/;

@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get('mine')
  @UseGuards(SessionUserGuard)
  async mine(@Req() request: SessionRequest): Promise<ApiResponse<PlanCard[]>> {
    return { data: await this.plans.listMine(request.sessionUserId ?? '') };
  }

  @Get('shared')
  async shared(): Promise<ApiResponse<PlanCard[]>> {
    return { data: await this.plans.listShared() };
  }

  @Get('link/:token')
  @UseGuards(OptionalSessionGuard)
  async byToken(
    @Req() request: SessionRequest,
    @Param('token') token: string,
  ): Promise<ApiResponse<PlanDetail>> {
    if (!SHARE_TOKEN.test(token)) throw new NotFoundException('Plan not found');
    return { data: await this.plans.readByToken(token, request.sessionUserId ?? null) };
  }

  @Get(':id')
  @UseGuards(OptionalSessionGuard)
  async read(
    @Req() request: SessionRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiResponse<PlanDetail>> {
    return { data: await this.plans.read(id, request.sessionUserId ?? null) };
  }

  @Post()
  @UseGuards(SessionUserGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() request: SessionRequest,
    @Body() dto: SavePlanDto,
  ): Promise<ApiResponse<PlanDetail>> {
    return { data: await this.plans.create(request.sessionUserId ?? '', dto) };
  }

  @Patch(':id')
  @UseGuards(SessionUserGuard)
  async update(
    @Req() request: SessionRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SavePlanDto,
  ): Promise<ApiResponse<PlanDetail>> {
    return { data: await this.plans.update(request.sessionUserId ?? '', id, dto) };
  }

  @Put(':id/stops')
  @UseGuards(SessionUserGuard)
  async replaceStops(
    @Req() request: SessionRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplacePlanStopsDto,
  ): Promise<ApiResponse<PlanDetail>> {
    return { data: await this.plans.replaceStops(request.sessionUserId ?? '', id, dto.stops) };
  }

  @Delete(':id')
  @UseGuards(SessionUserGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Req() request: SessionRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.plans.remove(request.sessionUserId ?? '', id);
  }
}
