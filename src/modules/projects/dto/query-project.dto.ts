import { IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { KategoriProyek, StatusProyek } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

export class QueryProjectDto extends PaginationQueryDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsEnum(KategoriProyek) category?: KategoriProyek;
  @IsOptional() @IsEnum(StatusProyek) status?: StatusProyek;

  // Filter per bulan/tahun - dihitung terhadap `dateField` (default eventDate).
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
  @IsOptional() @IsIn(['eventDate', 'startDate']) dateField?: 'eventDate' | 'startDate';

  // Alternatif: rentang tanggal mulai proyek (startDate).
  @IsOptional() @IsDateString() startFrom?: string;
  @IsOptional() @IsDateString() startTo?: string;
}
