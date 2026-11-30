import { Type } from 'class-transformer';
import { IsArray, IsEmail, IsOptional, IsString, ValidateNested } from 'class-validator';

export class CompanyBankAccountDto {
  @IsOptional() @IsString() id?: string;
  @IsString() bankName: string;
  @IsString() accountHolder: string;
  @IsString() accountNumber: string;
}

export class UpdateCompanySettingDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() website?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() npwp?: string;
  @IsOptional() @IsString() logoUrl?: string; // data URL base64 / URL logo
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => CompanyBankAccountDto)
  bankAccounts?: CompanyBankAccountDto[];
}
