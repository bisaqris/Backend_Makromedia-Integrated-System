import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsOptional, IsString, ValidateNested,
} from 'class-validator';

// Satu baris impor: perusahaan dicocokkan/di-buat berdasarkan nama.
export class ImportClientRowDto {
  @IsString() companyName: string; // nama perusahaan (find-or-create)
  @IsString() name: string; // nama PIC/client
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() province?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() subdistrict?: string;
  @IsOptional() @IsString() village?: string;
  @IsOptional() @IsString() postalCode?: string;
}

export class ImportClientsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000) // batasi agar transaksi impor tidak terlalu besar
  @ValidateNested({ each: true })
  @Type(() => ImportClientRowDto)
  items: ImportClientRowDto[];
}
