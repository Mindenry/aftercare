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
import { AiService } from './ai.service';
import {
  AiListQueryDto,
  ChatDto,
  FeedbackDto,
  ModelDto,
  ModelQueryDto,
  ProviderDto,
  ProviderQueryDto,
  UpdateModelDto,
  UpdateProviderDto,
  UsageQueryDto,
} from './dto/ai.dto';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('providers')
  @Permissions(PERMISSIONS.AI_ADMIN)
  listProviders(@CurrentUser() user: SessionUser, @Query() query: ProviderQueryDto) {
    return this.ai.listProviders(user, query);
  }

  @Post('providers')
  @Permissions(PERMISSIONS.AI_ADMIN)
  createProvider(@CurrentUser() user: SessionUser, @Body() dto: ProviderDto) {
    return this.ai.createProvider(user, dto);
  }

  @Patch('providers/:id')
  @Permissions(PERMISSIONS.AI_ADMIN)
  updateProvider(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateProviderDto) {
    return this.ai.updateProvider(user, id, dto);
  }

  @Delete('providers/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.AI_ADMIN)
  async removeProvider(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.ai.removeProvider(user, id);
  }

  @Get('models')
  @Permissions(PERMISSIONS.AI_ADMIN)
  listModels(@CurrentUser() user: SessionUser, @Query() query: ModelQueryDto) {
    return this.ai.listModels(user, query);
  }

  @Post('models')
  @Permissions(PERMISSIONS.AI_ADMIN)
  createModel(@CurrentUser() user: SessionUser, @Body() dto: ModelDto) {
    return this.ai.createModel(user, dto);
  }

  @Patch('models/:id')
  @Permissions(PERMISSIONS.AI_ADMIN)
  updateModel(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateModelDto) {
    return this.ai.updateModel(user, id, dto);
  }

  @Delete('models/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.AI_ADMIN)
  async removeModel(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.ai.removeModel(user, id);
  }

  @Get('tools')
  @Permissions(PERMISSIONS.AI_USE)
  tools() {
    return this.ai.tools();
  }

  @Post('chat')
  @Permissions(PERMISSIONS.AI_USE)
  chat(@CurrentUser() user: SessionUser, @Body() dto: ChatDto) {
    return this.ai.chat(user, dto);
  }

  @Get('sessions')
  @Permissions(PERMISSIONS.AI_USE)
  listSessions(@CurrentUser() user: SessionUser, @Query() query: AiListQueryDto) {
    return this.ai.listSessions(user, query);
  }

  @Get('sessions/:id/executions')
  @Permissions(PERMISSIONS.AI_USE)
  executions(@CurrentUser() user: SessionUser, @Param('id') id: string, @Query() query: AiListQueryDto) {
    return this.ai.executions(user, id, query);
  }

  @Get('sessions/:id')
  @Permissions(PERMISSIONS.AI_USE)
  getSession(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.ai.getSession(user, id);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.AI_USE)
  async removeSession(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.ai.removeSession(user, id);
  }

  @Post('executions/:id/feedback')
  @Permissions(PERMISSIONS.AI_USE)
  feedback(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: FeedbackDto) {
    return this.ai.executionFeedback(user, id, dto);
  }

  @Get('usage')
  @Permissions(PERMISSIONS.AI_ADMIN)
  usage(@CurrentUser() user: SessionUser, @Query() query: UsageQueryDto) {
    return this.ai.usage(user, query);
  }

  @Get('readiness')
  @Permissions(PERMISSIONS.AI_USE)
  readiness(@CurrentUser() user: SessionUser) {
    return this.ai.readiness(user);
  }
}
