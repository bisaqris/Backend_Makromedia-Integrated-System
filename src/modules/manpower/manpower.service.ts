import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { UpsertManpowerDto } from './dto/manpower.dto';
import { QueryManpowerDto } from './dto/query-manpower.dto';
import { getSkipTake, createPaginatedResponse } from '../../common/pagination/pagination.helper';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class ManpowerService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: QueryManpowerDto) {
    const where: Prisma.ManpowerWhereInput = {
      deletedAt: null,
      ...(query.employmentStatus && { employmentStatus: query.employmentStatus }),
      ...(query.positionId && { positionId: query.positionId }),
      ...(query.type && { type: query.type }),
      ...(query.skillId && {
        skills: {
          some: {
            skillId: query.skillId,
          },
        },
      }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { position: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
          { skill: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const total = await this.prisma.manpower.count({ where });
    const { skip, take } = getSkipTake(query);

    const allowedSortFields = ['name', 'position', 'employmentStatus', 'createdAt'];
    const sortField = allowedSortFields.includes(query.sort ?? '') ? query.sort! : 'name';
    const order = query.order ?? 'asc';

    const data = await this.prisma.manpower.findMany({
      where,
      orderBy: { [sortField]: order },
      skip,
      take,
      include: { positionRef: true, skills: { where: { skill: { isActive: true } }, include: { skill: true } } },
    });

    return createPaginatedResponse(data, total, query);
  }

  async findOne(id: string) {
    const manpower = await this.prisma.manpower.findFirst({
      where: { id, deletedAt: null },
      include: { positionRef: true, skills: { where: { skill: { isActive: true } }, include: { skill: true } } },
    });
    if (!manpower) throw new NotFoundException('Manpower tidak ditemukan.');
    return manpower;
  }

  async create(dto: UpsertManpowerDto) {
    await this.ensurePositionExists(dto.positionId);
    // Pisahkan field khusus pembuatan akun dari kolom Manpower.
    const { createAccount, password, ...manpowerData } = dto;

    if (!createAccount) {
      return this.prisma.manpower.create({ data: manpowerData, include: { positionRef: true } });
    }

    // Opsi A: sekalian buat akun login yang tertaut ke karyawan.
    if (!manpowerData.email) {
      throw new BadRequestException('Email wajib diisi untuk membuat akun login karyawan.');
    }
    if (!manpowerData.role) {
      throw new BadRequestException('Role wajib diisi untuk membuat akun login karyawan.');
    }
    const existing = await this.prisma.user.findUnique({
      where: { email: manpowerData.email },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Email sudah dipakai akun lain.');

    // Password: pakai yang diberikan, atau generate acak (dikembalikan sekali).
    const tempPassword = password ?? `Mkm-${crypto.randomBytes(6).toString('base64url')}!`;
    const passwordHash = await bcrypt.hash(tempPassword, BCRYPT_ROUNDS);

    const manpower = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: manpowerData.name,
          email: manpowerData.email!,
          role: manpowerData.role!,
          passwordHash,
          mustChangePassword: true, // wajib ganti password saat login pertama
        },
      });
      return tx.manpower.create({
        data: { ...manpowerData, userId: user.id },
        include: { positionRef: true, user: { select: { id: true, email: true, role: true } } },
      });
    });

    // generatedPassword hanya diisi bila BE yang membuat (bukan dari admin) - tampilkan sekali di FE.
    return { ...manpower, generatedPassword: password ? null : tempPassword };
  }

  async update(id: string, dto: UpsertManpowerDto) {
    await this.ensureExists(id);
    await this.ensurePositionExists(dto.positionId);
    // Field pembuatan akun tidak berlaku pada update manpower.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { createAccount, password, ...manpowerData } = dto;
    return this.prisma.manpower.update({ where: { id }, data: manpowerData, include: { positionRef: true } });
  }

  async remove(id: string) {
    await this.ensureExists(id);
    return this.prisma.manpower.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  private async ensureExists(id: string) {
    const f = await this.prisma.manpower.findFirst({ where: { id, deletedAt: null } });
    if (!f) throw new NotFoundException('Manpower tidak ditemukan.');
  }

  private async ensurePositionExists(positionId?: string) {
    if (!positionId) return;
    const position = await this.prisma.position.findUnique({
      where: { id: positionId },
      select: { id: true },
    });
    if (!position) throw new NotFoundException('Posisi/jabatan tidak ditemukan.');
  }
}
