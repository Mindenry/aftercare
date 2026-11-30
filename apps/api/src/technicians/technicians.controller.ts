import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { TechniciansService } from './technicians.service';
import {
  AssignmentDto,
  CertificationDto,
  CreateTechnicianDto,
  ListTechniciansQueryDto,
  SetAvailabilityDto,
  SetSkillsDto,
  SetTerritoriesDto,
  SkillDto,
  TerritoryDto,
  TimeOffDto,
  UpdateSkillDto,
  UpdateTechnicianDto,
  UpdateTerritoryDto,
  UpdateTimeOffDto,
} from './dto/technician.dto';

@ApiTags('technicians')
@Controller('technicians')
export class TechniciansController {
  constructor(private readonly technicians: TechniciansService) {}

  @Get()
  @Permissions(PERMISSIONS.TECHNICIAN_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListTechniciansQueryDto) {
    return this.technicians.list(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateTechnicianDto) {
    return this.technicians.create(user, dto);
  }

  @Get('me/today')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  today(@CurrentUser() user: SessionUser, @Query('date') date?: string) {
    return this.technicians.today(user, date);
  }

  @Get('me')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  me(@CurrentUser() user: SessionUser) {
    return this.technicians.me(user);
  }

  @Patch('me')
  updateMe(
    @CurrentUser() user: SessionUser,
    @Body() dto: { phone?: string; currentLat?: number; currentLng?: number },
  ) {
    return this.technicians.updateMe(user, dto);
  }

  @Get(':id/availability')
  @Permissions(PERMISSIONS.TECHNICIAN_READ)
  availability(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.technicians.availability(user, id);
  }

  @Put(':id/availability')
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  setAvailability(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: SetAvailabilityDto) {
    return this.technicians.setAvailability(user, id, dto.days);
  }

  @Get(':id/time-off')
  @Permissions(PERMISSIONS.TECHNICIAN_READ)
  listTimeOff(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('status') status?: string,
  ) {
    return this.technicians.listTimeOff(user, id, { from, to, status });
  }

  @Post(':id/time-off')
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  addTimeOff(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: TimeOffDto) {
    return this.technicians.addTimeOff(user, id, dto);
  }

  @Patch(':id/time-off/:timeOffId')
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  updateTimeOff(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Param('timeOffId') timeOffId: string,
    @Body() dto: UpdateTimeOffDto,
  ) {
    return this.technicians.updateTimeOff(user, id, timeOffId, dto.status as 'PENDING' | 'APPROVED' | 'REJECTED');
  }

  @Delete(':id/time-off/:timeOffId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  async removeTimeOff(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('timeOffId') timeOffId: string) {
    await this.technicians.removeTimeOff(user, id, timeOffId);
  }

  @Get(':id/certifications')
  @Permissions(PERMISSIONS.TECHNICIAN_READ)
  listCertifications(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.technicians.listCertifications(user, id);
  }

  @Post(':id/certifications')
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  addCertification(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: CertificationDto) {
    return this.technicians.addCertification(user, id, dto);
  }

  @Delete(':id/certifications/:certificationId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  async removeCertification(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Param('certificationId') certificationId: string,
  ) {
    await this.technicians.removeCertification(user, id, certificationId);
  }

  @Put(':id/skills')
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  setSkills(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: SetSkillsDto) {
    return this.technicians.setSkills(user, id, dto);
  }

  @Delete(':id/skills/:skillId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  async removeSkill(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('skillId') skillId: string) {
    await this.technicians.removeTechnicianSkill(user, id, skillId);
  }

  @Put(':id/territories')
  @Permissions(PERMISSIONS.DISPATCH_WRITE)
  setTerritories(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: SetTerritoriesDto) {
    return this.technicians.setTerritories(user, id, dto.territoryIds);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.TECHNICIAN_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.technicians.get(user, id, include);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  update(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateTechnicianDto) {
    return this.technicians.update(user, id, dto);
  }
}

@ApiTags('skills')
@Controller('skills')
export class SkillsController {
  constructor(private readonly technicians: TechniciansService) {}

  @Get()
  @Permissions(PERMISSIONS.TECHNICIAN_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: { category?: string; search?: string; page?: number; pageSize?: number }) {
    return this.technicians.listSkills(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  create(@CurrentUser() user: SessionUser, @Body() dto: SkillDto) {
    return this.technicians.createSkill(user, dto);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  update(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateSkillDto) {
    return this.technicians.updateSkill(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.TECHNICIAN_WRITE)
  async remove(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.technicians.removeSkill(user, id);
  }
}

@ApiTags('territories')
@Controller('territories')
export class TerritoriesController {
  constructor(private readonly technicians: TechniciansService) {}

  @Get()
  @Permissions(PERMISSIONS.DISPATCH_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: { search?: string; page?: number; pageSize?: number }) {
    return this.technicians.listTerritories(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.DISPATCH_WRITE)
  create(@CurrentUser() user: SessionUser, @Body() dto: TerritoryDto) {
    return this.technicians.createTerritory(user, dto);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.DISPATCH_WRITE)
  update(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateTerritoryDto) {
    return this.technicians.updateTerritory(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.DISPATCH_WRITE)
  async remove(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.technicians.removeTerritory(user, id);
  }
}

@ApiTags('dispatch')
@Controller('work-orders')
export class AssignmentsController {
  constructor(private readonly technicians: TechniciansService) {}

  @Get(':id/assignments')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  list(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('status') status?: string) {
    return this.technicians.listAssignments(user, id, status);
  }

  @Post(':id/assignments')
  @Permissions(PERMISSIONS.WORK_ORDER_ASSIGN)
  assign(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: AssignmentDto,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.technicians.assign(user, id, dto.technicianId, dto.method, dto.note, ifMatch);
  }

  @Delete(':id/assignments/:assignmentId')
  @Permissions(PERMISSIONS.WORK_ORDER_ASSIGN)
  cancel(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: { reason: string },
  ) {
    return this.technicians.cancelAssignment(user, id, assignmentId, dto.reason);
  }
}
