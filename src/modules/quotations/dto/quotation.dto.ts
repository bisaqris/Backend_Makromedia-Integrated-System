import { Type } from 'class-transformer';
import {
  IsArray, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUUID, Min, ValidateNested,
} from 'class-validator';
import { StatusQuotation } from '@prisma/client';

export class QuotationItemDto {
  @IsString() item: string;
  @IsOptional() @IsString() description?: string;
  @IsNumber() @Min(0) unitPrice: number;
  @IsInt() @Min(1) quantity: number;
  @IsOptional() @IsInt() @Min(1) frequency?: number;
  @IsOptional() @IsString() period?: string;
}

export class CreateQuotationDto {
  @IsUUID() projectId: string;
  @IsString() quotationNumber: string;
  @IsOptional() @IsNumber() @Min(0) discountPercent?: number;
  @IsOptional() @IsNumber() @Min(0) discountAmount?: number; // diskon nominal (Rp)
  @IsOptional() @IsNumber() @Min(0) taxAmount?: number;
  @IsOptional() @IsString() notes?: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => QuotationItemDto)
  items: QuotationItemDto[];
}

export class UpdateQuotationDto {
  @IsOptional() @IsString() quotationNumber?: string;
  @IsOptional() @IsNumber() @Min(0) discountPercent?: number;
  @IsOptional() @IsNumber() @Min(0) discountAmount?: number;
  @IsOptional() @IsNumber() @Min(0) taxAmount?: number;
  @IsOptional() @IsString() notes?: string;
  // Jika items dikirim, seluruh item diganti (full replace) & total dihitung ulang.
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => QuotationItemDto)
  items?: QuotationItemDto[];
}

export class UpdateQuotationStatusDto {
  @IsEnum(StatusQuotation) status: StatusQuotation;
  @IsOptional() @IsString() note?: string;
}
