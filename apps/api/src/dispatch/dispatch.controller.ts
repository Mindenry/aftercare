import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DispatchService } from './dispatch.service';
import {
  BoardQueryDto,
  CalendarQueryDto,
  CreateAppointmentDto,
  ListAppointmentsQueryDto,
  RecommendationsQueryDto,
  TransitionAppointmentDto,
  UpdateAppointmentDto,
} from './dto/dispatch.dto';

@ApiTags('dispatch')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly dispatch: DispatchService) {}

  @Get()
  @Permissions(PERMISSIONS.DISPATCH_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListAppointmentsQueryDto) {
    return this.dispatch.list(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.DISPATCH_WRITE)
  create(@CurrentUser() user: SessionUser, @Body() dto: CreateAppointmentDto) {
    return this.dispatch.create(user, dto);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.DISPATCH_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.dispatch.get(user, id);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.DISPATCH_WRITE)
  update(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateAppointmentDto) {
    return this.dispatch.update(user, id, dto);
  }

  @Post(':id/transition')
  @Permissions(PERMISSIONS.DISPATCH_WRITE)
  transition(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: TransitionAppointmentDto) {
    return this.dispatch.transition(user, id, dto.status, dto.reason);
  }
}

@ApiTags('dispatch')
@Controller('dispatch')
export class DispatchController {
  constructor(private readonly dispatch: DispatchService) {}

  @Get('board')
  @Permissions(PERMISSIONS.DISPATCH_READ)
  board(@CurrentUser() user: SessionUser, @Query() query: BoardQueryDto) {
    return this.dispatch.board(user, query.date, query.territoryId);
  }

  @Get('calendar')
  @Permissions(PERMISSIONS.DISPATCH_READ)
  calendar(@CurrentUser() user: SessionUser, @Query() query: CalendarQueryDto) {
    return this.dispatch.calendar(user, query.from, query.to, query.technicianId);
  }

  @Get('recommendations')
  @Permissions(PERMISSIONS.DISPATCH_READ)
  recommendations(@CurrentUser() user: SessionUser, @Query() query: RecommendationsQueryDto) {
    return this.dispatch.recommendations(user, query);
  }
}
