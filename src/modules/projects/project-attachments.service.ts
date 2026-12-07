import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { ProjectAccessService } from '../../common/services/project-access.service';
import { assertProjectEditable } from '../../common/services/project-status.util';

// Metadata saja (tanpa kolom biner `data`) untuk list & response upload.
const metaSelect = {
  id: true,
  fileName: true,
  mimeType: true,
  size: true,
  uploadedById: true,
  createdAt: true,
  uploadedBy: { select: { id: true, name: true } },
};

@Injectable()
export class ProjectAttachmentsService {
  constructor(
    private prisma: PrismaService,
    private access: ProjectAccessService,
  ) {}

  async list(projectId: string, user: AuthUser) {
    await this.access.assertCanAccess(projectId, user);
    return this.prisma.projectAttachment.findMany({
      where: { projectId },
      select: metaSelect,
      orderBy: { createdAt: 'desc' },
    });
  }

  async upload(projectId: string, user: AuthUser, file?: Express.Multer.File) {
    await this.access.assertCanAccess(projectId, user);
    await assertProjectEditable(this.prisma, projectId);
    if (!file) throw new BadRequestException('File lampiran wajib diunggah (field: file).');
    return this.prisma.projectAttachment.create({
      data: {
        projectId,
        fileName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        data: new Uint8Array(file.buffer), // Prisma Bytes = Uint8Array
        uploadedById: user.id,
      },
      select: metaSelect,
    });
  }

  /** Ambil isi file untuk diunduh (termasuk kolom biner). */
  async download(projectId: string, id: string, user: AuthUser) {
    await this.access.assertCanAccess(projectId, user);
    const file = await this.prisma.projectAttachment.findFirst({
      where: { id, projectId },
      select: { fileName: true, mimeType: true, data: true },
    });
    if (!file) throw new NotFoundException('Lampiran tidak ditemukan.');
    return file;
  }

  async remove(projectId: string, id: string, user: AuthUser) {
    await this.access.assertCanAccess(projectId, user);
    await assertProjectEditable(this.prisma, projectId);
    const existing = await this.prisma.projectAttachment.findFirst({
      where: { id, projectId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Lampiran tidak ditemukan.');
    await this.prisma.projectAttachment.delete({ where: { id } });
    return { message: 'Lampiran berhasil dihapus.' };
  }
}
