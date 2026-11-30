import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateCompanySettingDto } from './dto/company-setting.dto';

@Injectable()
export class CompanySettingsService {
  constructor(private prisma: PrismaService) {}

  /** Singleton: kembalikan satu-satunya record; buat kosong bila belum ada. */
  async get() {
    const existing = await this.prisma.companySetting.findFirst();
    if (existing) return existing;
    return this.prisma.companySetting.create({ data: { bankAccounts: [] } });
  }

  async update(dto: UpdateCompanySettingDto) {
    const current = await this.get();
    const data: Prisma.CompanySettingUpdateInput = {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.email !== undefined && { email: dto.email }),
      ...(dto.phone !== undefined && { phone: dto.phone }),
      ...(dto.website !== undefined && { website: dto.website }),
      ...(dto.address !== undefined && { address: dto.address }),
      ...(dto.npwp !== undefined && { npwp: dto.npwp }),
      ...(dto.logoUrl !== undefined && { logoUrl: dto.logoUrl }),
      ...(dto.bankAccounts !== undefined && {
        bankAccounts: dto.bankAccounts as unknown as Prisma.InputJsonValue,
      }),
    };
    return this.prisma.companySetting.update({ where: { id: current.id }, data });
  }
}
