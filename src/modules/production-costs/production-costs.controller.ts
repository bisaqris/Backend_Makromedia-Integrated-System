import {
  Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { StatusBiaya } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import {
  ForbiddenResponse,
  NotFoundResponse,
  UnauthorizedResponse,
} from '../../common/swagger/api-response.schema';
import { ProductionCostsService } from './production-costs.service';
import { CostReviewService } from './cost-review.service';
import { ReviewAuditService } from './review-audit.service';
import {
  CreateProductionCostDto, UpdateProductionCostDto, RejectCostDto, CostStatusNoteDto,
} from './dto/production-cost.dto';

@ApiTags('production-costs')
@ApiBearerAuth()
@Controller('production-costs')
export class ProductionCostsController {
  constructor(
    private costs: ProductionCostsService,
    private reviews: CostReviewService,
    private audit: ReviewAuditService,
  ) {}

  // Daftar pengajuan untuk Approval Cost (Direktur) - SDD UC09
  @Get('applications')
  @Roles('DIREKTUR')
  @ApiOperation({ summary: 'Daftar pengajuan biaya produksi menunggu approval (DIREKTUR)' })
  @ApiQuery({ name: 'status', enum: StatusBiaya, required: false })
  @ApiQuery({ name: 'search', required: false, description: 'Cari kategori, deskripsi, pelaksana, atau nama proyek' })
  @ApiOkResponse({ description: 'Daftar pengajuan berhasil diambil.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  applications(@Query('status') status?: StatusBiaya, @Query('search') search?: string) {
    return this.costs.findApplications(status, search);
  }

  // Analisis pendukung keputusan; tidak mengubah status pengajuan.
  @Get(':id/review')
  @Roles('DIREKTUR')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({ summary: 'Analisis risiko + ringkasan AI untuk satu pengajuan (DIREKTUR)' })
  @ApiOkResponse({ description: 'Analisis berhasil dibuat.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  review(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.reviews.review(id, user.id);
  }

  @Get('project/:projectId')
  @Roles('SALES', 'FINANCE', 'PROJECT_MANAGER', 'DIREKTUR')
  @ApiOperation({ summary: 'Ambil daftar biaya produksi berdasarkan proyek' })
  @ApiOkResponse({ description: 'Daftar biaya produksi berhasil diambil.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  byProject(@Param('projectId', ParseUUIDPipe) projectId: string, @CurrentUser() user: AuthUser) {
    return this.costs.findByProject(projectId, user);
  }

  @Post()
  @Roles('PROJECT_MANAGER', 'FINANCE', 'DIREKTUR')
  @ApiOperation({ summary: 'Ajukan biaya produksi baru' })
  @ApiCreatedResponse({ description: 'Biaya produksi berhasil diajukan.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  create(@Body() dto: CreateProductionCostDto, @CurrentUser() user: AuthUser) {
    return this.costs.create(dto, user);
  }

  @Patch(':id')
  @Roles('PROJECT_MANAGER', 'FINANCE', 'DIREKTUR')
  @ApiOperation({ summary: 'Update data biaya produksi' })
  @ApiOkResponse({ description: 'Biaya produksi berhasil diperbarui.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductionCostDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.costs.update(id, dto, user);
  }

  @Patch(':id/submit')
  @Roles('PROJECT_MANAGER')
  @ApiOperation({ summary: 'Submit biaya produksi untuk approval (PROJECT_MANAGER)' })
  @ApiOkResponse({ description: 'Biaya produksi berhasil disubmit.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CostStatusNoteDto,
  ) {
    return this.costs.submit(id, user, dto.note);
  }

  @Patch(':id/approve')
  @Roles('DIREKTUR')
  @ApiOperation({ summary: 'Approve pengajuan biaya produksi (DIREKTUR)' })
  @ApiOkResponse({ description: 'Biaya produksi berhasil disetujui.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CostStatusNoteDto,
  ) {
    const result = await this.costs.approve(id, user, dto.note);
    await this.audit.recordDecision(id, user.id, 'APPROVED', dto.note);
    return result;
  }

  @Patch(':id/reject')
  @Roles('DIREKTUR')
  @ApiOperation({ summary: 'Tolak pengajuan biaya produksi (DIREKTUR)' })
  @ApiOkResponse({ description: 'Biaya produksi berhasil ditolak.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectCostDto,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.costs.reject(id, dto, user);
    await this.audit.recordDecision(id, user.id, 'REJECTED', dto.rejectionNote);
    return result;
  }

  @Delete(':id')
  @Roles('PROJECT_MANAGER', 'FINANCE', 'DIREKTUR')
  @ApiOperation({ summary: 'Hapus biaya produksi' })
  @ApiOkResponse({ description: 'Biaya produksi berhasil dihapus.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.costs.remove(id, user);
  }
}

