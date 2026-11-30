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
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { Permissions } from '../common/decorators/permissions.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { WorkOrdersService } from './work-orders.service';
import {
  AddPartDto,
  CompleteTaskDto,
  ConfirmationDto,
  ConsumePartDto,
  CreateWorkOrderDto,
  DiagnosisDto,
  InspectionDto,
  ListWorkOrdersQueryDto,
  PublishReportDto,
  ReportDto,
  ResultDto,
  ReturnPartDto,
  TaskDto,
  TransitionWorkOrderDto,
  UpdateReportDto,
  UpdateTaskDto,
  UpdateWorkOrderDto,
} from './dto/work-order.dto';

@ApiTags('work-orders')
@Controller('work-orders')
export class WorkOrdersController {
  constructor(private readonly workOrders: WorkOrdersService) {}

  @Get()
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  list(@CurrentUser() user: SessionUser, @Query() query: ListWorkOrdersQueryDto) {
    return this.workOrders.list(user, query);
  }

  @Post()
  @Permissions(PERMISSIONS.WORK_ORDER_WRITE)
  create(
    @CurrentUser() user: SessionUser,
    @Body() dto: CreateWorkOrderDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.workOrders.create(user, dto, key);
  }

  @Get(':id/tasks')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  listTasks(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.workOrders.listTasks(user, id);
  }

  @Post(':id/tasks')
  @Permissions(PERMISSIONS.WORK_ORDER_WRITE)
  addTask(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: TaskDto) {
    return this.workOrders.addTask(user, id, dto);
  }

  @Patch(':id/tasks/:taskId')
  @Permissions(PERMISSIONS.WORK_ORDER_WRITE)
  updateTask(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('taskId') taskId: string, @Body() dto: UpdateTaskDto) {
    return this.workOrders.updateTask(user, id, taskId, dto);
  }

  @Delete(':id/tasks/:taskId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.WORK_ORDER_WRITE)
  async removeTask(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('taskId') taskId: string) {
    await this.workOrders.removeTask(user, id, taskId);
  }

  @Post(':id/tasks/:taskId/complete')
  @Permissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  completeTask(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('taskId') taskId: string, @Body() dto: CompleteTaskDto) {
    return this.workOrders.completeTask(user, id, taskId, dto.isDone);
  }

  @Get(':id/diagnoses')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  listDiagnoses(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.workOrders.listDiagnoses(user, id);
  }

  @Post(':id/diagnoses')
  @Permissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  addDiagnosis(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: DiagnosisDto) {
    return this.workOrders.addDiagnosis(user, id, dto);
  }

  @Get(':id/results')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  listResults(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.workOrders.listResults(user, id);
  }

  @Post(':id/results')
  @Permissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  addResult(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: ResultDto) {
    return this.workOrders.addResult(user, id, dto);
  }

  @Patch(':id/results/:resultId')
  @Permissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  updateResult(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('resultId') resultId: string, @Body() dto: ResultDto) {
    return this.workOrders.updateResult(user, id, resultId, dto);
  }

  @Get(':id/parts')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  listParts(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.workOrders.listParts(user, id);
  }

  @Post(':id/parts')
  @Permissions(PERMISSIONS.WORK_ORDER_WRITE, PERMISSIONS.INVENTORY_RESERVE)
  addPart(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: AddPartDto) {
    return this.workOrders.addPart(user, id, dto);
  }

  @Delete(':id/parts/:lineId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.WORK_ORDER_WRITE)
  async removePart(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('lineId') lineId: string) {
    await this.workOrders.removePart(user, id, lineId);
  }

  @Post(':id/parts/:lineId/consume')
  @Permissions(PERMISSIONS.INVENTORY_CONSUME)
  consumePart(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('lineId') lineId: string, @Body() dto: ConsumePartDto) {
    return this.workOrders.consumePart(user, id, lineId, dto.quantity);
  }

  @Post(':id/parts/:lineId/return')
  @Permissions(PERMISSIONS.INVENTORY_CONSUME)
  returnPart(@CurrentUser() user: SessionUser, @Param('id') id: string, @Param('lineId') lineId: string, @Body() dto: ReturnPartDto) {
    return this.workOrders.returnPart(user, id, lineId, dto.quantity);
  }

  @Get(':id/report')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  getReport(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.workOrders.getReport(user, id);
  }

  @Post(':id/report')
  @Permissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  createReport(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: ReportDto) {
    return this.workOrders.createReport(user, id, dto);
  }

  @Patch(':id/report')
  @Permissions(PERMISSIONS.WORK_ORDER_EXECUTE)
  updateReport(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateReportDto) {
    return this.workOrders.updateReport(user, id, dto);
  }

  @Post(':id/report/publish')
  @Permissions(PERMISSIONS.WORK_ORDER_INSPECT)
  publishReport(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: PublishReportDto,
    @Headers('idempotency-key') key?: string,
  ) {
    return this.workOrders.publishReport(user, id, dto.signatureFileId, key);
  }

  @Get(':id/report/pdf-url')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  reportPdfUrl(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.workOrders.reportPdfUrl(user, id);
  }

  @Post(':id/inspection')
  @Permissions(PERMISSIONS.WORK_ORDER_INSPECT)
  inspect(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: InspectionDto) {
    return this.workOrders.inspect(user, id, dto.result, dto.notes, dto.version);
  }

  @Post(':id/confirmation')
  confirmation(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: ConfirmationDto) {
    return this.workOrders.confirmation(user, id, dto);
  }

  @Get(':id/history')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  history(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('page') page?: number, @Query('pageSize') pageSize?: number) {
    return this.workOrders.history(user, id, page, pageSize);
  }

  @Post(':id/transition')
  @Permissions(PERMISSIONS.WORK_ORDER_WRITE)
  transition(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: TransitionWorkOrderDto,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.workOrders.transition(user, id, dto, ifMatch);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.WORK_ORDER_WRITE)
  update(
    @CurrentUser() user: SessionUser,
    @Param('id') id: string,
    @Body() dto: UpdateWorkOrderDto,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.workOrders.update(user, id, dto, ifMatch);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.WORK_ORDER_READ)
  get(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query('include') include?: string) {
    return this.workOrders.get(user, id, include);
  }
}
