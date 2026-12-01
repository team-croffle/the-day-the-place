import type { ApiResponse, VisitItem } from '@nest-vue/shared';
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';

import { type SessionRequest, SessionUserGuard } from '../auth/session-user.guard';
import { CheckInDto } from './dto/check-in.dto';
import { VisitsService } from './visits.service';

@Controller('visits')
@UseGuards(SessionUserGuard)
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Get()
  async mine(@Req() request: SessionRequest): Promise<ApiResponse<VisitItem[]>> {
    return { data: await this.visits.listMine(request.sessionUserId ?? '') };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async checkIn(
    @Req() request: SessionRequest,
    @Body() dto: CheckInDto,
  ): Promise<ApiResponse<VisitItem>> {
    return { data: await this.visits.checkIn(request.sessionUserId ?? '', dto) };
  }
}
