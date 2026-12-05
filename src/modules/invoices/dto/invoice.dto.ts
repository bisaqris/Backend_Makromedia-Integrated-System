import { Type } from 'class-transformer';
import {
  IsArray, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, Min, ValidateNested,
} from 'class-validator';
import { StatusInvoice } from '@prisma/client';

export class InvoiceItemDto {
  @IsString() item: string;
  @IsOptional() @IsString() description?: string;
  @IsNumber() @Min(0) unitPrice: number;
  @IsInt() @Min(1) quantity: number;
  @IsOptional() @IsInt() @Min(1) frequency?: number;
  @IsOptional() @IsString() period?: string;
}

export class CreateInvoiceDto {
  @IsUUID() projectId: string;
  @IsOptional() @IsUUID() quotationId?: string;
  @IsString() invoiceNumber: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsString() paymentInstruction?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsNumber() @Min(0) downPayment?: number; // DP / pembayaran sebelumnya
  @IsOptional() @IsString() paymentTermLabel?: string; // label termin (mis. "Termin 1 / DP 50%")
  @IsOptional() @IsNumber() @Min(0) discountAmount?: number; // diskon nominal (Rp)
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxPercent?: number; // PPh persen
  @IsOptional() @IsNumber() @Min(0) taxAmount?: number; // PPh nominal (override; bila kosong dihitung dari taxPercent)
  @IsOptional() @IsArray() @IsString({ each: true }) termsOfCondition?: string[];
  @IsArray() @ValidateNested({ each: true }) @Type(() => InvoiceItemDto)
  items: InvoiceItemDto[];
}

export class UpdateInvoiceStatusDto {
  @IsEnum(StatusInvoice) status: StatusInvoice;
  @IsOptional() @IsString() note?: string;
}

export class UpdateInvoiceDto {
  @IsOptional() @IsString() invoiceNumber?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsString() paymentInstruction?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsNumber() @Min(0) downPayment?: number;
  @IsOptional() @IsString() paymentTermLabel?: string;
  @IsOptional() @IsNumber() @Min(0) discountAmount?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) taxPercent?: number;
  @IsOptional() @IsNumber() @Min(0) taxAmount?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) termsOfCondition?: string[];
  // Jika items dikirim, seluruh item diganti (full replace) & amount dihitung ulang.
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => InvoiceItemDto)
  items?: InvoiceItemDto[];
}
