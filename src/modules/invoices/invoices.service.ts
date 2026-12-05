import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, StatusInvoice } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser } from '../../common/decorators/current-user.decorator';
import {
  CompanyConfig, buildBillTo, buildIssuer, buildProjectInfo, mapDocumentItems,
} from '../../common/documents/document-preview';
import { getSkipTake, createPaginatedResponse } from '../../common/pagination/pagination.helper';
import { assertProjectEditable } from '../../common/services/project-status.util';
import { periodFactor } from '../../common/documents/period.util';
import { CreateInvoiceDto, UpdateInvoiceDto } from './dto/invoice.dto';
import { QueryInvoiceDto } from './dto/query-invoice.dto';

@Injectable()
export class InvoicesService {
  constructor(private prisma: PrismaService, private config: ConfigService) {}

  /** Daftar seluruh invoice (lintas proyek) dengan filter & pagination. */
  async findAll(query: QueryInvoiceDto) {
    const where: Prisma.InvoiceWhereInput = {
      ...(query.status && { status: query.status }),
      ...(query.projectId && { projectId: query.projectId }),
      ...(query.search && {
        OR: [
          { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
          { project: { name: { contains: query.search, mode: 'insensitive' } } },
        ],
      }),
    };

    const total = await this.prisma.invoice.count({ where });
    const { skip, take } = getSkipTake(query);

    const allowedSortFields = ['createdAt', 'invoiceNumber', 'amount', 'status', 'dueDate'];
    const sortField = allowedSortFields.includes(query.sort ?? '') ? query.sort! : 'createdAt';
    const order = query.order ?? 'desc';

    const data = await this.prisma.invoice.findMany({
      where,
      include: {
        items: true,
        project: { select: { id: true, name: true } },
        quotation: { select: { id: true, quotationNumber: true } },
      },
      orderBy: { [sortField]: order },
      skip,
      take,
    });

    return createPaginatedResponse(data, total, query);
  }

  findByProject(projectId: string) {
    return this.prisma.invoice.findMany({
      where: { projectId }, include: { items: true }, orderBy: { createdAt: 'desc' },
    });
  }

  /** Detail satu invoice + items (untuk halaman detail/preview). */
  async findOne(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        items: true,
        quotation: { select: { id: true, quotationNumber: true } },
        // Sertakan data klien & perusahaan agar FE tak perlu hit endpoint project untuk preview.
        project: {
          select: {
            id: true, name: true, category: true, venue: true, eventDate: true,
            client: {
              select: {
                name: true, email: true, phone: true, address: true,
                company: { select: { name: true, email: true, phone: true, website: true, address: true } },
              },
            },
          },
        },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice tidak ditemukan.');
    return invoice;
  }

  /** Data JSON lengkap untuk preview dokumen invoice (dirender di FE). */
  async getPreview(id: string) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        items: true,
        quotation: { select: { id: true, quotationNumber: true } },
        createdBy: { select: { id: true, name: true, role: true } },
        project: {
          select: {
            id: true, name: true, category: true, venue: true, eventDate: true,
            client: {
              select: {
                name: true, email: true, phone: true, address: true,
                company: { select: { name: true, email: true, phone: true, website: true, address: true } },
              },
            },
          },
        },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice tidak ditemukan.');

    const company = this.config.get<CompanyConfig>('company')!;

    return {
      documentType: 'INVOICE' as const,
      number: invoice.invoiceNumber,
      status: invoice.status,
      date: invoice.createdAt,
      dueDate: invoice.dueDate,
      notes: invoice.notes,
      paymentInstruction: invoice.paymentInstruction,
      paymentTermLabel: invoice.paymentTermLabel,
      // T&C per-invoice bila ada; jika kosong, FE memakai pengaturan invoice global.
      termsOfCondition: invoice.termsOfCondition,
      quotationNumber: invoice.quotation?.quotationNumber ?? null,
      issuer: buildIssuer(company),
      billTo: buildBillTo(invoice.project.client),
      project: buildProjectInfo(invoice.project),
      preparedBy: invoice.createdBy,
      items: mapDocumentItems(invoice.items),
      summary: {
        subtotal: invoice.subtotal,
        discountAmount: invoice.discountAmount,
        taxPercent: invoice.taxPercent,
        taxAmount: invoice.taxAmount,
        amount: invoice.amount, // total = subtotal - diskon + PPh
        downPayment: invoice.downPayment,
        // Sisa tagihan termin = total - DP/pembayaran sebelumnya.
        totalDue: new Prisma.Decimal(invoice.amount).sub(invoice.downPayment),
      },
    };
  }

  /**
   * Hitung ringkasan nominal invoice:
   *   amount (total) = subtotal - diskon nominal + PPh.
   * PPh: pakai taxAmount bila diberikan; selain itu dihitung dari taxPercent atas
   * DPP (subtotal - diskon). Bila taxAmount=undefined dan percent=undefined, 0.
   */
  private computeTotals(
    subtotal: Prisma.Decimal,
    src: { discountAmount?: number; taxPercent?: number; taxAmount?: number },
  ) {
    const discountAmount = new Prisma.Decimal(src.discountAmount ?? 0);
    const taxPercent = new Prisma.Decimal(src.taxPercent ?? 0);
    const base = subtotal.sub(discountAmount);
    const taxAmount = src.taxAmount != null
      ? new Prisma.Decimal(src.taxAmount)
      : base.mul(taxPercent.div(100));
    const amount = base.add(taxAmount);
    return { discountAmount, taxPercent, taxAmount, amount };
  }

  async create(dto: CreateInvoiceDto, user: AuthUser) {
    await assertProjectEditable(this.prisma, dto.projectId);
    const items = dto.items.map((i) => ({
      ...i, frequency: i.frequency ?? 1,
      subTotal: new Prisma.Decimal(i.unitPrice).mul(i.quantity).mul(i.frequency ?? 1).mul(periodFactor(i.period)),
    }));
    const subtotal = items.reduce((sum, i) => sum.add(i.subTotal), new Prisma.Decimal(0));
    const { discountAmount, taxPercent, taxAmount, amount } = this.computeTotals(subtotal, dto);
    return this.prisma.invoice.create({
      data: {
        projectId: dto.projectId, quotationId: dto.quotationId, createdById: user.id,
        invoiceNumber: dto.invoiceNumber,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        paymentInstruction: dto.paymentInstruction, notes: dto.notes,
        downPayment: dto.downPayment ?? 0,
        paymentTermLabel: dto.paymentTermLabel,
        termsOfCondition: dto.termsOfCondition ?? [],
        subtotal, discountAmount, taxPercent, taxAmount, amount,
        items: { create: items },
      },
      include: { items: true },
    });
  }

  /**
   * Perbarui invoice beserta item-nya. Hanya diperbolehkan selama masih DRAFT.
   * Jika `items` dikirim, seluruh item diganti dan amount dihitung ulang.
   */
  async update(id: string, dto: UpdateInvoiceDto) {
    const inv = await this.prisma.invoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice tidak ditemukan.');
    await assertProjectEditable(this.prisma, inv.projectId);
    if (inv.status !== StatusInvoice.DRAFT) {
      throw new BadRequestException('Hanya invoice berstatus DRAFT yang dapat diperbarui.');
    }

    const newItems = dto.items?.map((i) => ({
      item: i.item,
      description: i.description,
      unitPrice: new Prisma.Decimal(i.unitPrice),
      quantity: i.quantity,
      frequency: i.frequency ?? 1,
      period: i.period,
      subTotal: new Prisma.Decimal(i.unitPrice).mul(i.quantity).mul(i.frequency ?? 1).mul(periodFactor(i.period)),
    }));
    // Subtotal: dari item baru; jika tidak, pakai subtotal tersimpan (fallback ke
    // amount untuk invoice lama yang subtotal-nya belum terisi).
    const subtotal = newItems
      ? newItems.reduce((sum, i) => sum.add(i.subTotal), new Prisma.Decimal(0))
      : (Number(inv.subtotal) > 0 ? new Prisma.Decimal(inv.subtotal) : new Prisma.Decimal(inv.amount));

    // Nilai efektif diskon/pajak (payload baru atau nilai tersimpan).
    const { discountAmount, taxPercent, taxAmount, amount } = this.computeTotals(subtotal, {
      discountAmount: dto.discountAmount ?? Number(inv.discountAmount),
      taxPercent: dto.taxPercent ?? Number(inv.taxPercent),
      taxAmount: dto.taxAmount ?? (dto.taxPercent != null ? undefined : Number(inv.taxAmount)),
    });

    return this.prisma.$transaction(async (tx) => {
      if (newItems) {
        await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
        await tx.invoiceItem.createMany({ data: newItems.map((i) => ({ ...i, invoiceId: id })) });
      }
      return tx.invoice.update({
        where: { id },
        data: {
          ...(dto.invoiceNumber !== undefined && { invoiceNumber: dto.invoiceNumber }),
          ...(dto.dueDate !== undefined && { dueDate: dto.dueDate ? new Date(dto.dueDate) : null }),
          ...(dto.paymentInstruction !== undefined && { paymentInstruction: dto.paymentInstruction }),
          ...(dto.notes !== undefined && { notes: dto.notes }),
          ...(dto.downPayment !== undefined && { downPayment: dto.downPayment }),
          ...(dto.paymentTermLabel !== undefined && { paymentTermLabel: dto.paymentTermLabel }),
          ...(dto.termsOfCondition !== undefined && { termsOfCondition: dto.termsOfCondition }),
          subtotal, discountAmount, taxPercent, taxAmount, amount,
        },
        include: { items: true },
      });
    });
  }

  /**
   * BREAKING (v2): alur approval + pembayaran yang ditegakkan.
   *   DRAFT    -> APPROVED | REJECTED   (approval)
   *   APPROVED -> PAID | OVERDUE         (pembayaran)
   *   OVERDUE  -> PAID
   * Nilai SENT tidak lagi bisa diset. Transisi di luar graf ditolak.
   */
  async updateStatus(id: string, status: StatusInvoice, note?: string) {
    const inv = await this.prisma.invoice.findUnique({ where: { id } });
    if (!inv) throw new NotFoundException('Invoice tidak ditemukan.');
    await assertProjectEditable(this.prisma, inv.projectId);

    const transitions: Record<StatusInvoice, StatusInvoice[]> = {
      [StatusInvoice.DRAFT]: [StatusInvoice.APPROVED, StatusInvoice.REJECTED],
      [StatusInvoice.APPROVED]: [StatusInvoice.PAID, StatusInvoice.OVERDUE],
      [StatusInvoice.OVERDUE]: [StatusInvoice.PAID],
      // Data lama berstatus SENT tetap dapat diputuskan.
      [StatusInvoice.SENT]: [StatusInvoice.APPROVED, StatusInvoice.REJECTED],
      [StatusInvoice.PAID]: [],
      [StatusInvoice.REJECTED]: [],
    };

    if (!transitions[inv.status].includes(status)) {
      throw new BadRequestException(`Transisi status invoice ${inv.status} -> ${status} tidak valid.`);
    }

    return this.prisma.invoice.update({
      where: { id },
      data: { status, ...(note !== undefined && { statusNote: note }) },
    });
  }
}
