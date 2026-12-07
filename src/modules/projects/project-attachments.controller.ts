import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import {
  ForbiddenResponse,
  NotFoundResponse,
  UnauthorizedResponse,
} from '../../common/swagger/api-response.schema';
import { ProjectAttachmentsService } from './project-attachments.service';

// Tipe dokumen non-gambar yang diizinkan.
const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/csv',
  'text/plain',
]);

@ApiTags('project-attachments')
@ApiBearerAuth()
@Controller('projects/:projectId/attachments')
export class ProjectAttachmentsController {
  constructor(private svc: ProjectAttachmentsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar lampiran dokumen proyek (metadata)' })
  @ApiOkResponse({ description: 'Daftar lampiran berhasil diambil.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  list(@Param('projectId', ParseUUIDPipe) projectId: string, @CurrentUser() user: AuthUser) {
    return this.svc.list(projectId, user);
  }

  @Post()
  @Roles('SALES', 'FINANCE', 'DIREKTUR', 'PROJECT_MANAGER')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 }, // maks 10 MB
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIME.has(file.mimetype)) {
          cb(new BadRequestException('Tipe file tidak didukung (PDF/Excel/Word/CSV/TXT).'), false);
          return;
        }
        cb(null, true);
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Unggah lampiran dokumen non-gambar ke proyek (field: file)' })
  @ApiCreatedResponse({ description: 'Lampiran berhasil diunggah.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  upload(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.svc.upload(projectId, user, file);
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Unduh isi lampiran proyek' })
  @ApiOkResponse({ description: 'Berkas lampiran.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  async download(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.svc.download(projectId, id, user);
    const safeName = encodeURIComponent(file.fileName);
    res.set({
      'Content-Type': file.mimeType,
      'Content-Disposition': `attachment; filename="${safeName}"`,
    });
    return new StreamableFile(Buffer.from(file.data));
  }

  @Delete(':id')
  @Roles('SALES', 'FINANCE', 'DIREKTUR', 'PROJECT_MANAGER')
  @ApiOperation({ summary: 'Hapus lampiran proyek' })
  @ApiOkResponse({ description: 'Lampiran berhasil dihapus.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  remove(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.remove(projectId, id, user);
  }
}
