import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS, type SessionUser } from '@aftercare/shared';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PermissionsAny } from '../common/decorators/permissions.decorator';
import { FilesService } from './files.service';
import { CompleteFileDto, PresignFileDto } from './dto/file.dto';

/**
 * B-04/F-06: every file route carries an explicit permission gate. The OR set
 * matches the purposes a caller can legitimately own; entity and owner checks
 * are enforced again inside the service.
 */
@ApiTags('files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('presign')
  @PermissionsAny(
    PERMISSIONS.CASE_WRITE,
    PERMISSIONS.CASE_CREATE,
    PERMISSIONS.WORK_ORDER_WRITE,
    PERMISSIONS.WORK_ORDER_EXECUTE,
    PERMISSIONS.PRODUCT_WRITE,
    PERMISSIONS.KNOWLEDGE_WRITE,
    PERMISSIONS.TECHNICIAN_WRITE,
    PERMISSIONS.ORG_UPDATE,
    PERMISSIONS.REPORT_READ,
  )
  presign(@CurrentUser() user: SessionUser, @Body() dto: PresignFileDto) {
    return this.files.presign(user, dto);
  }

  @Post('complete')
  @PermissionsAny(
    PERMISSIONS.CASE_WRITE,
    PERMISSIONS.CASE_CREATE,
    PERMISSIONS.WORK_ORDER_WRITE,
    PERMISSIONS.WORK_ORDER_EXECUTE,
    PERMISSIONS.PRODUCT_WRITE,
    PERMISSIONS.KNOWLEDGE_WRITE,
    PERMISSIONS.TECHNICIAN_WRITE,
    PERMISSIONS.ORG_UPDATE,
    PERMISSIONS.REPORT_READ,
  )
  complete(@CurrentUser() user: SessionUser, @Body() dto: CompleteFileDto) {
    return this.files.complete(user, dto.fileId);
  }

  @Get(':id')
  @PermissionsAny(
    PERMISSIONS.CASE_READ,
    PERMISSIONS.PRODUCT_READ,
    PERMISSIONS.KNOWLEDGE_READ,
    PERMISSIONS.TECHNICIAN_READ,
    PERMISSIONS.ORG_READ,
    PERMISSIONS.REPORT_READ,
  )
  get(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.files.get(user, id);
  }

  @Get(':id/download-url')
  @PermissionsAny(
    PERMISSIONS.CASE_READ,
    PERMISSIONS.PRODUCT_READ,
    PERMISSIONS.KNOWLEDGE_READ,
    PERMISSIONS.TECHNICIAN_READ,
    PERMISSIONS.ORG_READ,
    PERMISSIONS.REPORT_READ,
  )
  downloadUrl(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.files.downloadUrl(user, id);
  }

  @Delete(':id')
  @HttpCode(204)
  @PermissionsAny(
    PERMISSIONS.CASE_WRITE,
    PERMISSIONS.PRODUCT_WRITE,
    PERMISSIONS.KNOWLEDGE_WRITE,
    PERMISSIONS.TECHNICIAN_WRITE,
    PERMISSIONS.ORG_UPDATE,
  )
  async remove(@CurrentUser() user: SessionUser, @Param('id') id: string): Promise<void> {
    await this.files.remove(user, id);
  }
}
