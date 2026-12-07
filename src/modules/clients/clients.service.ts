import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { UpsertClientDto } from './dto/client.dto';
import { ImportClientsDto } from './dto/import-clients.dto';

@Injectable()
export class ClientsService {
  constructor(private prisma: PrismaService) {}
  findAll() {
    return this.prisma.client.findMany({
      where: { deletedAt: null }, include: { company: true }, orderBy: { name: 'asc' },
    });
  }
  async findOne(id: string) {
    const client = await this.prisma.client.findFirst({
      where: { id, deletedAt: null }, include: { company: true },
    });
    if (!client) throw new NotFoundException('Client (PIC) tidak ditemukan.');
    return client;
  }
  create(dto: UpsertClientDto) { return this.prisma.client.create({ data: dto }); }

  /**
   * Impor massal data klien. Perusahaan dicocokkan/di-buat berdasarkan nama
   * (find-or-create), lalu client (PIC) dibuat dan ditautkan. Dijalankan dalam
   * satu transaksi (atomik): jika ada baris gagal, seluruh impor dibatalkan.
   */
  async importBulk(dto: ImportClientsDto) {
    return this.prisma.$transaction(async (tx) => {
      const companyCache = new Map<string, string>(); // nama(lower) -> companyId
      let imported = 0;

      for (const row of dto.items) {
        const companyName = row.companyName.trim();
        const key = companyName.toLowerCase();
        let companyId = companyCache.get(key);
        if (!companyId) {
          const existing = await tx.companyClient.findFirst({
            where: { name: companyName, deletedAt: null },
            select: { id: true },
          });
          companyId = existing
            ? existing.id
            : (await tx.companyClient.create({ data: { name: companyName }, select: { id: true } })).id;
          companyCache.set(key, companyId);
        }

        await tx.client.create({
          data: {
            companyClientId: companyId,
            name: row.name.trim(),
            email: row.email,
            phone: row.phone,
            address: row.address,
            country: row.country,
            province: row.province,
            city: row.city,
            subdistrict: row.subdistrict,
            village: row.village,
            postalCode: row.postalCode,
          },
        });
        imported++;
      }

      return { imported, companies: companyCache.size };
    });
  }
  async update(id: string, dto: UpsertClientDto) {
    await this.ensure(id);
    return this.prisma.client.update({ where: { id }, data: dto });
  }
  async remove(id: string) {
    await this.ensure(id);
    return this.prisma.client.update({ where: { id }, data: { deletedAt: new Date() } });
  }
  private async ensure(id: string) {
    const f = await this.prisma.client.findFirst({ where: { id, deletedAt: null } });
    if (!f) throw new NotFoundException('Client (PIC) tidak ditemukan.');
  }
}
