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
import { SlaService } from './sla.service';
import {
  CalendarDto,
  CalendarQueryDto,
  EscalationDto,
  HolidayDto,
  InstanceQueryDto,
  PauseInstanceDto,
  PolicyDto,
  PolicyQueryDto,
  RecalculateInstanceDto,
  UpdateCalendarDto,
  UpdateEscalationDto,
  UpdatePolicyDto,
} from './dto/sla.dto';

@ApiTags('sla')
@Controller('sla')
export class SlaController {
  constructor(private readonly sla: SlaService) {}

  @Get('calendars')
  @Permissions(PERMISSIONS.SLA_READ)
  listCalendars(@CurrentUser() user: SessionUser, @Query() query: CalendarQueryDto) {
    return this.sla.listCalendars(user, query);
  }

  @Post('calendars')
  @Permissions(PERMISSIONS.SLA_WRITE)
  createCalendar(@CurrentUser() user: SessionUser, @Body() dto: CalendarDto) {
    return this.sla.createCalendar(user, dto);
  }

  @Get('calendars/:id/holidays')
  @Permissions(PERMISSIONS.SLA_READ)
  listHolidays(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Query('year') year?: string,
  ) {
    return this.sla.listHolidays(user, id, year);
  }

  @Post('calendars/:id/holidays')
  @Permissions(PERMISSIONS.SLA_WRITE)
  createHoliday(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: HolidayDto) {
    return this.sla.createHoliday(user, id, dto);
  }

  @Delete('calendars/:id/holidays/:holidayId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.SLA_WRITE)
  async removeHoliday(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Param('holidayId') holidayId: string,
  ) {
    await this.sla.removeHoliday(user, id, holidayId);
  }

  @Get('calendars/:id')
  @Permissions(PERMISSIONS.SLA_READ)
  getCalendar(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.sla.getCalendar(user, id, include);
  }

  @Patch('calendars/:id')
  @Permissions(PERMISSIONS.SLA_WRITE)
  updateCalendar(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateCalendarDto) {
    return this.sla.updateCalendar(user, id, dto);
  }

  @Delete('calendars/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.SLA_WRITE)
  async removeCalendar(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.sla.removeCalendar(user, id);
  }

  @Get('policies')
  @Permissions(PERMISSIONS.SLA_READ)
  listPolicies(@CurrentUser() user: SessionUser, @Query() query: PolicyQueryDto) {
    return this.sla.listPolicies(user, query);
  }

  @Post('policies')
  @Permissions(PERMISSIONS.SLA_WRITE)
  createPolicy(@CurrentUser() user: SessionUser, @Body() dto: PolicyDto) {
    return this.sla.createPolicy(user, dto);
  }

  @Get('policies/:id/escalations')
  @Permissions(PERMISSIONS.SLA_READ)
  listEscalations(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.sla.listEscalations(user, id);
  }

  @Post('policies/:id/escalations')
  @Permissions(PERMISSIONS.SLA_WRITE)
  createEscalation(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: EscalationDto) {
    return this.sla.createEscalation(user, id, dto);
  }

  @Patch('escalations/:ruleId')
  @Permissions(PERMISSIONS.SLA_WRITE)
  updateEscalation(@CurrentUser() user: SessionUser, @Param('ruleId') ruleId: string, @Body() dto: UpdateEscalationDto) {
    return this.sla.updateEscalation(user, ruleId, dto);
  }

  @Delete('escalations/:ruleId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.SLA_WRITE)
  async removeEscalation(@CurrentUser() user: SessionUser, @Param('ruleId') ruleId: string) {
    await this.sla.removeEscalation(user, ruleId);
  }

  @Get('policies/:id')
  @Permissions(PERMISSIONS.SLA_READ)
  getPolicy(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.sla.getPolicy(user, id, include);
  }

  @Patch('policies/:id')
  @Permissions(PERMISSIONS.SLA_WRITE)
  updatePolicy(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdatePolicyDto) {
    return this.sla.updatePolicy(user, id, dto);
  }

  @Delete('policies/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.SLA_WRITE)
  async removePolicy(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.sla.removePolicy(user, id);
  }

  @Get('instances')
  @Permissions(PERMISSIONS.SLA_READ)
  listInstances(@CurrentUser() user: SessionUser, @Query() query: InstanceQueryDto) {
    return this.sla.listInstances(user, query);
  }

  @Post('sweep')
  @Permissions(PERMISSIONS.SLA_WRITE)
  sweep(@CurrentUser() user: SessionUser) {
    return this.sla.sweepForUser(user);
  }

  @Get('instances/:id')
  @Permissions(PERMISSIONS.SLA_READ)
  getInstance(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.sla.getInstance(user, id);
  }

  @Post('instances/:id/pause')
  @Permissions(PERMISSIONS.SLA_WRITE)
  pauseInstance(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: PauseInstanceDto) {
    return this.sla.pauseInstance(user, id, dto.reason);
  }

  @Post('instances/:id/resume')
  @Permissions(PERMISSIONS.SLA_WRITE)
  resumeInstance(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.sla.resumeInstance(user, id);
  }

  @Post('instances/:id/recalculate')
  @Permissions(PERMISSIONS.SLA_WRITE)
  recalculateInstance(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: RecalculateInstanceDto) {
    return this.sla.recalculateInstance(user, id, dto.reason);
  }
}
