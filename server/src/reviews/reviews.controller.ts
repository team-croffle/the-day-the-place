import type { ApiResponse, ReviewItem, ReviewList } from '@nest-vue/shared';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  OptionalSessionGuard,
  type SessionRequest,
  SessionUserGuard,
} from '../auth/session-user.guard';
import { ReviewListQuery, SaveReviewDto, UpdateReviewDto } from './dto/review.dto';
import { ReviewsService } from './reviews.service';

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get('mine')
  @UseGuards(SessionUserGuard)
  async mine(@Req() request: SessionRequest): Promise<ApiResponse<ReviewItem[]>> {
    return { data: await this.reviews.listMine(request.sessionUserId ?? '') };
  }

  @Get()
  @UseGuards(OptionalSessionGuard)
  async list(
    @Req() request: SessionRequest,
    @Query() query: ReviewListQuery,
  ): Promise<ApiResponse<ReviewList>> {
    return {
      data: await this.reviews.listForPlace(
        request.sessionUserId ?? '',
        query.source,
        query.placeId,
        query.page,
      ),
    };
  }

  @Post()
  @UseGuards(SessionUserGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() request: SessionRequest,
    @Body() dto: SaveReviewDto,
  ): Promise<ApiResponse<ReviewItem>> {
    return { data: await this.reviews.create(request.sessionUserId ?? '', dto) };
  }

  @Patch(':id')
  @UseGuards(SessionUserGuard)
  async update(
    @Req() request: SessionRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReviewDto,
  ): Promise<ApiResponse<ReviewItem>> {
    return {
      data: await this.reviews.update(request.sessionUserId ?? '', id, {
        body: dto.body,
        rating: dto.rating,
      }),
    };
  }

  @Delete(':id')
  @UseGuards(SessionUserGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Req() request: SessionRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.reviews.remove(request.sessionUserId ?? '', id);
  }
}
