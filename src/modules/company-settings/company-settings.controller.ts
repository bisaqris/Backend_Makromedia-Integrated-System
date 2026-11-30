import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { ForbiddenResponse, UnauthorizedResponse } from '../../common/swagger/api-response.schema';
import { CompanySettingsService } from './company-settings.service';
import { UpdateCompanySettingDto } from './dto/company-setting.dto';

@ApiTags('company-settings')
@ApiBearerAuth()
@Controller('company-settings')
export class CompanySettingsController {
  constructor(private svc: CompanySettingsService) {}

  @Get()
  @Roles('SALES', 'FINANCE', 'DIREKTUR')
  @ApiOperation({ summary: 'Ambil profil perusahaan & daftar rekening bank' })
  @ApiOkResponse({ description: 'Profil perusahaan berhasil diambil.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  get() {
    return this.svc.get();
  }

  @Patch()
  @Roles('DIREKTUR')
  @ApiOperation({ summary: 'Perbarui profil perusahaan & rekening bank (DIREKTUR)' })
  @ApiOkResponse({ description: 'Profil perusahaan berhasil diperbarui.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  update(@Body() dto: UpdateCompanySettingDto) {
    return this.svc.update(dto);
  }
}
