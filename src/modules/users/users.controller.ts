import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  BadRequestResponse,
  ForbiddenResponse,
  NotFoundResponse,
  UnauthorizedResponse,
} from '../../common/swagger/api-response.schema';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
@Roles('DIREKTUR')
export class UsersController {
  constructor(private users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Ambil daftar semua pengguna (DIREKTUR only)' })
  @ApiOkResponse({ description: 'Daftar pengguna berhasil diambil.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  findAll() { return this.users.findAll(); }

  @Get('project-managers')
  @Roles('DIREKTUR', 'FINANCE', 'SALES', 'PROJECT_MANAGER')
  @ApiOperation({ summary: 'Ambil daftar Project Manager aktif untuk dropdown/filter proyek' })
  @ApiOkResponse({ description: 'Daftar Project Manager berhasil diambil.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  findProjectManagers() { return this.users.findProjectManagers(); }

  @Get('production-team')
  @Roles('DIREKTUR', 'FINANCE', 'SALES', 'PROJECT_MANAGER')
  @ApiOperation({ summary: 'Ambil daftar tim Produksi aktif untuk assign task & anggota proyek' })
  @ApiOkResponse({ description: 'Daftar tim Produksi berhasil diambil.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  findProductionTeam() { return this.users.findProductionTeam(); }

  @Post()
  @Roles('DIREKTUR', 'FINANCE', 'SALES')
  @ApiOperation({ summary: 'Buat akun login pengguna baru (DIREKTUR/FINANCE/SALES)' })
  @ApiCreatedResponse({ description: 'Pengguna berhasil dibuat.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiBadRequestResponse(BadRequestResponse)
  create(@Body() dto: CreateUserDto) { return this.users.create(dto); }

  @Patch(':id')
  @Roles('DIREKTUR', 'FINANCE', 'SALES')
  @ApiOperation({ summary: 'Update akun pengguna (mis. role dari form edit karyawan)' })
  @ApiOkResponse({ description: 'Pengguna berhasil diperbarui.' })
  @ApiUnauthorizedResponse(UnauthorizedResponse)
  @ApiForbiddenResponse(ForbiddenResponse)
  @ApiNotFoundResponse(NotFoundResponse)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto) {
    return this.users.update(id, dto);
  }
}
