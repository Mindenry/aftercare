import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { WarrantyService } from './warranty.service';
import {
  ClaimQueryDto,
  CreateClaimDto,
  CreatePolicyDto,
  CreateWarrantyRegistrationDto,
  DecideClaimDto,
  EligibilityDto,
  ListWarrantyQueryDto,
  UpdatePolicyDto,
  UpdateWarrantyRegistrationDto,
  VoidWarrantyDto,
} from './dto/warranty.dto';

@ApiTags('warranty')
@Controller('warranty')
export class WarrantyController {
  constructor(private readonly warranty: WarrantyService) {}

  @Get('policies')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  listPolicies(@CurrentUser() user: SessionUser, @Query() query: ListWarrantyQueryDto) {
    return this.warranty.listPolicies(user, query);
  }

  @Post('policies')
  @Permissions(PERMISSIONS.WARRANTY_WRITE)
  createPolicy(@CurrentUser() user: SessionUser, @Body() dto: CreatePolicyDto) {
    return this.warranty.createPolicy(user, dto);
  }

  @Get('policies/:id')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  getPolicy(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.warranty.getPolicy(user, id);
  }

  @Patch('policies/:id')
  @Permissions(PERMISSIONS.WARRANTY_WRITE)
  updatePolicy(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdatePolicyDto) {
    return this.warranty.updatePolicy(user, id, dto);
  }

  @Delete('policies/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.WARRANTY_WRITE)
  async removePolicy(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.warranty.removePolicy(user, id);
  }

  @Get('registrations')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  listRegistrations(@CurrentUser() user: SessionUser, @Query() query: ListWarrantyQueryDto) {
    return this.warranty.listRegistrations(user, query);
  }

  @Post('registrations')
  @Permissions(PERMISSIONS.WARRANTY_WRITE)
  createRegistration(@CurrentUser() user: SessionUser, @Body() dto: CreateWarrantyRegistrationDto) {
    return this.warranty.createRegistration(user, dto);
  }

  @Get('registrations/:id/eligibility')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  eligibilityForRegistration(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Query('claimDate') claimDate?: string,
    @Query('category') category?: string,
  ) {
    return this.warranty.eligibilityForRegistration(user, id, claimDate, category ?? 'REPAIR');
  }

  @Get('registrations/:id')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  getRegistration(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.warranty.getRegistration(user, id);
  }

  @Patch('registrations/:id')
  @Permissions(PERMISSIONS.WARRANTY_WRITE)
  updateRegistration(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: UpdateWarrantyRegistrationDto,
  ) {
    return this.warranty.updateRegistration(user, id, dto);
  }

  @Post('registrations/:id/void')
  @Permissions(PERMISSIONS.WARRANTY_WRITE)
  voidRegistration(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: VoidWarrantyDto,
  ) {
    return this.warranty.voidRegistration(user, id, dto.reason);
  }

  @Post('eligibility')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  eligibility(@CurrentUser() user: SessionUser, @Body() dto: EligibilityDto) {
    return this.warranty.eligibility(user, dto);
  }

  @Get('claims')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  listClaims(@CurrentUser() user: SessionUser, @Query() query: ClaimQueryDto) {
    return this.warranty.listClaims(user, query);
  }

  @Post('claims')
  @Permissions(PERMISSIONS.WARRANTY_WRITE)
  createClaim(@CurrentUser() user: SessionUser, @Body() dto: CreateClaimDto) {
    return this.warranty.createClaim(user, dto);
  }

  @Get('claims/:id/decisions')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  decisions(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.warranty.decisions(user, id);
  }

  @Get('claims/:id')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  getClaim(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.warranty.getClaim(user, id);
  }

  @Post('claims/:id/decide')
  @Permissions(PERMISSIONS.WARRANTY_DECIDE)
  decide(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: DecideClaimDto) {
    return this.warranty.decide(user, id, dto);
  }

  @Get('decisions/:id')
  @Permissions(PERMISSIONS.WARRANTY_READ)
  getDecision(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.warranty.getDecision(user, id);
  }
}
