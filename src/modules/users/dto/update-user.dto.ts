import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { RoleUser } from '@prisma/client';

export class UpdateUserDto {
  /** Nama pengguna */
  @IsOptional() @IsString() name?: string;

  /** Role akun (dipakai dropdown Role pada form edit karyawan) */
  @IsOptional() @IsEnum(RoleUser) role?: RoleUser;

  /** Status aktif akun */
  @IsOptional() @IsBoolean() isActive?: boolean;
}
