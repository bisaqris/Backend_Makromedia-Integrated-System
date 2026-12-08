import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RoleUser, StatusProyek, StatusTask } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { QueryProjectDto } from './dto/query-project.dto';
import { getSkipTake, createPaginatedResponse } from '../../common/pagination/pagination.helper';

@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: QueryProjectDto, user: AuthUser) {
    // Filter per bulan/tahun terhadap field tanggal pilihan (default eventDate).
    const dateField = query.dateField === 'startDate' ? 'startDate' : 'eventDate';
    const monthRange = this.buildMonthRange(query.year, query.month);

    const where: Prisma.ProjectWhereInput = {
      ...(query.search && { name: { contains: query.search, mode: 'insensitive' } }),
      ...(query.category && { category: query.category }),
      ...(query.status && { status: query.status }),
      ...(monthRange && { [dateField]: monthRange }),
      ...((query.startFrom || query.startTo) && {
        startDate: {
          ...(query.startFrom && { gte: new Date(query.startFrom) }),
          ...(query.startTo && { lte: new Date(query.startTo) }),
        },
      }),
      // RBAC scoping: PM hanya lihat proyek yang ia kelola; Produksi hanya
      // proyek tempat ia menjadi member. Role lain melihat semua.
      ...(user.role === RoleUser.PROJECT_MANAGER && { projectManagerId: user.id }),
      ...(user.role === RoleUser.PRODUKSI && { members: { some: { userId: user.id } } }),
    };

    const total = await this.prisma.project.count({ where });
    const { skip, take } = getSkipTake(query);

    const allowedSortFields = ['createdAt', 'name', 'status', 'eventDate', 'startDate', 'endDate'];
    const sortField = allowedSortFields.includes(query.sort ?? '') ? query.sort! : 'createdAt';
    const order = query.order ?? 'desc';

    const data = await this.prisma.project.findMany({
      where,
      include: {
        client: { include: { company: true } },
        projectManager: { select: { id: true, name: true } },
      },
      orderBy: { [sortField]: order },
      skip,
      take,
    });

    // Sembunyikan nilai kontrak dari PM & Produksi (data finansial).
    if (this.hideContractValue(user)) {
      data.forEach((p) => { delete (p as Partial<typeof p>).contractValue; });
    }

    return createPaginatedResponse(data, total, query);
  }

  /** Rentang [gte, lt) bulan/tahun; hanya tahun -> seluruh tahun. Null bila tak diisi. */
  private buildMonthRange(year?: number, month?: number): Prisma.DateTimeFilter | undefined {
    if (!year) return undefined;
    if (month) {
      return { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) };
    }
    return { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) };
  }

  private hideContractValue(user: AuthUser): boolean {
    return user.role === RoleUser.PROJECT_MANAGER || user.role === RoleUser.PRODUKSI;
  }

  async findOne(id: string, user: AuthUser) {
    // Data finansial (quotation/invoice/payment) hanya untuk Sales/Finance/Direktur.
    const financialVisible =
      user.role === RoleUser.SALES ||
      user.role === RoleUser.FINANCE ||
      user.role === RoleUser.DIREKTUR;

    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        client: { include: { company: true } },
        projectManager: { select: { id: true, name: true } },
        members: { include: { user: { select: { id: true, name: true, role: true } } } },
        links: true,
        progress: {
          orderBy: { createdAt: 'desc' },
          include: { createdBy: { select: { id: true, name: true, role: true } } },
        },
        tasks: true,
        // Lampiran dokumen - metadata saja (tanpa kolom biner `data`), `size` dalam byte.
        attachments: {
          select: {
            id: true, fileName: true, mimeType: true, size: true,
            uploadedById: true, createdAt: true,
            uploadedBy: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        ...(financialVisible && {
          quotations: { include: { items: true } },
          invoices: { include: { items: true } },
          payments: true,
        }),
        // Production cost terlihat oleh PM juga; hanya disembunyikan dari Produksi.
        ...(user.role !== RoleUser.PRODUKSI && { productionCosts: true }),
      },
    });
    if (!project) throw new NotFoundException('Proyek tidak ditemukan.');

    // Scoping akses (IDOR): PM hanya proyek yang ia kelola, Produksi hanya proyek anggota.
    if (user.role === RoleUser.PROJECT_MANAGER && project.projectManagerId !== user.id) {
      throw new ForbiddenException('Anda bukan Project Manager proyek ini.');
    }
    if (user.role === RoleUser.PRODUKSI && !project.members.some((m) => m.userId === user.id)) {
      throw new ForbiddenException('Anda bukan anggota proyek ini.');
    }

    // Sembunyikan nilai kontrak dari PM & Produksi (selain quotation/invoice/payment
    // yang memang sudah tidak di-include untuk role tersebut).
    if (this.hideContractValue(user)) {
      delete (project as Partial<typeof project>).contractValue;
    }
    return project;
  }

  create(dto: CreateProjectDto, user: AuthUser) {
    const eventDate = dto.eventDate ? new Date(dto.eventDate) : undefined;
    const startDate = dto.startDate ? new Date(dto.startDate) : undefined;
    const endDate = dto.endDate ? new Date(dto.endDate) : undefined;
    this.validateDateOrder(eventDate, startDate, endDate);
    return this.prisma.project.create({
      data: {
        name: dto.name,
        description: dto.description,
        category: dto.category,
        clientId: dto.clientId,
        createdById: user.id,
        projectManagerId: dto.projectManagerId,
        clientType: dto.clientType,
        partnershipModel: dto.partnershipModel,
        venue: dto.venue,
        contractValue: dto.contractValue ?? 0,
        eventDate,
        startDate,
        endDate,
      },
    });
  }

  async update(id: string, dto: UpdateProjectDto) {
    const existing = await this.prisma.project.findUnique({
      where: { id },
      select: { id: true, status: true, eventDate: true, startDate: true, endDate: true },
    });
    if (!existing) throw new NotFoundException('Proyek tidak ditemukan.');

    // Proyek final (COMPLETED/CANCELLED) terkunci: hanya boleh mengubah status
    // (mis. membuka kembali ke ACTIVE). Edit field lain ditolak.
    if (
      (existing.status === StatusProyek.COMPLETED || existing.status === StatusProyek.CANCELLED) &&
      Object.keys(dto).some((k) => k !== 'status')
    ) {
      throw new BadRequestException(
        `Proyek berstatus ${existing.status} terkunci. Ubah status proyek kembali ke ACTIVE lebih dahulu untuk mengedit field lain.`,
      );
    }

    // Validasi memakai nilai efektif (gabungan payload baru + data tersimpan),
    // agar update parsial tetap menjaga urutan tanggal yang konsisten.
    const eventDate = dto.eventDate ? new Date(dto.eventDate) : (existing.eventDate ?? undefined);
    const startDate = dto.startDate ? new Date(dto.startDate) : (existing.startDate ?? undefined);
    const endDate = dto.endDate ? new Date(dto.endDate) : (existing.endDate ?? undefined);
    this.validateDateOrder(eventDate, startDate, endDate);

    return this.prisma.project.update({
      where: { id },
      data: {
        ...dto,
        eventDate: dto.eventDate ? new Date(dto.eventDate) : undefined,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      },
    });
  }

  /**
   * Validasi urutan tanggal proyek:
   *   Project Date Starts <= Project Deadlines <= Event Date
   * Field yang tidak terisi diabaikan (opsional).
   */
  private validateDateOrder(eventDate?: Date, startDate?: Date, endDate?: Date) {
    if (startDate && eventDate && startDate > eventDate) {
      throw new BadRequestException('Tanggal mulai proyek tidak boleh melewati tanggal event.');
    }
    if (startDate && endDate && startDate > endDate) {
      throw new BadRequestException('Tanggal mulai proyek tidak boleh melewati deadline proyek.');
    }
    if (endDate && eventDate && endDate > eventDate) {
      throw new BadRequestException('Deadline proyek tidak boleh melewati tanggal event.');
    }
  }

  /**
   * Tandai proyek selesai (COMPLETED). Aturan: seluruh task harus sudah DONE.
   * Dipanggil manual lewat endpoint, dan otomatis saat task terakhir selesai.
   * Proyek CANCELLED tidak dapat diselesaikan.
   */
  async markCompleted(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (!project) throw new NotFoundException('Proyek tidak ditemukan.');
    if (project.status === StatusProyek.COMPLETED) {
      return this.prisma.project.findUnique({ where: { id } });
    }
    if (project.status === StatusProyek.CANCELLED) {
      throw new BadRequestException('Proyek yang dibatalkan tidak dapat diselesaikan.');
    }

    const unfinished = await this.prisma.task.count({
      where: { projectId: id, status: { not: StatusTask.DONE } },
    });
    if (unfinished > 0) {
      throw new BadRequestException(
        `Masih ada ${unfinished} task yang belum selesai. Selesaikan seluruh task sebelum menandai proyek Completed.`,
      );
    }

    return this.prisma.project.update({ where: { id }, data: { status: StatusProyek.COMPLETED } });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.project.delete({ where: { id } });
  }

  private async ensureExists(id: string) {
    const found = await this.prisma.project.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException('Proyek tidak ditemukan.');
  }
}
