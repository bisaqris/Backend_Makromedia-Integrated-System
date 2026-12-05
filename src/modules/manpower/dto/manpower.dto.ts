import {
  IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsNumber, IsOptional, IsString, IsUUID, Min, MinLength,
} from 'class-validator';
import { Gender, ManpowerType, RoleUser } from '@prisma/client';

// Peran karyawan tidak boleh DIREKTUR (sesuai aturan data karyawan).
const MANPOWER_ROLES: RoleUser[] = [
  RoleUser.SALES, RoleUser.FINANCE, RoleUser.PROJECT_MANAGER, RoleUser.PRODUKSI,
];

export class UpsertManpowerDto {
  @IsString()
  name: string;

  @IsOptional() @IsString() position?: string;
  @IsOptional() @IsUUID() positionId?: string;
  @IsOptional() @IsIn(MANPOWER_ROLES) role?: RoleUser;
  @IsOptional() @IsEnum(ManpowerType) type?: ManpowerType;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() skill?: string;
  @IsOptional() @IsString() employmentStatus?: string;
  @IsOptional() @IsEnum(Gender) gender?: Gender;
  @IsOptional() @IsDateString() dateOfBirth?: string;
  @IsOptional() @IsDateString() joinDate?: string;
  @IsOptional() @IsString() province?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() subdistrict?: string;
  @IsOptional() @IsString() village?: string;
  @IsOptional() @IsString() detailAddress?: string;
  @IsOptional() @IsString() bankName?: string;
  @IsOptional() @IsString() bankAccountNo?: string;
  @IsOptional() @IsString() accountHolder?: string;
  @IsOptional() @IsNumber() @Min(0) standardRate?: number;

  // --- Opsi A: sekalian buat akun login saat tambah karyawan ---
  // Jika true, BE membuat User tertaut (butuh email + role). Password opsional;
  // bila kosong, BE generate acak dan dikembalikan sekali di response.
  @IsOptional() @IsBoolean() createAccount?: boolean;
  @IsOptional() @IsString() @MinLength(8) password?: string;
}
