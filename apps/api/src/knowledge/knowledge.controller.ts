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
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { KnowledgeService } from './knowledge.service';
import {
  ArchiveArticleDto,
  ArticleQueryDto,
  DocumentVersionDto,
  KnowledgeArticleDto,
  KnowledgeCategoryDto,
  KnowledgeDocumentDto,
  KnowledgeListQueryDto,
  LinkCaseDto,
  PublicKnowledgeQueryDto,
  UpdateKnowledgeArticleDto,
  UpdateKnowledgeCategoryDto,
} from './dto/knowledge.dto';

@ApiTags('knowledge')
@Controller()
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeService) {}

  @Get('knowledge/categories')
  @Permissions(PERMISSIONS.KNOWLEDGE_READ)
  listCategories(
    @CurrentUser() user: SessionUser,
    @Query('parentId') parentId?: string,
  ) {
    return this.knowledge.listCategories(user, parentId);
  }

  @Post('knowledge/categories')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  createCategory(@CurrentUser() user: SessionUser, @Body() dto: KnowledgeCategoryDto) {
    return this.knowledge.createCategory(user, dto);
  }

  @Patch('knowledge/categories/:id')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  updateCategory(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateKnowledgeCategoryDto) {
    return this.knowledge.updateCategory(user, id, dto);
  }

  @Delete('knowledge/categories/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  async removeCategory(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.knowledge.removeCategory(user, id);
  }

  @Get('knowledge/articles')
  @Permissions(PERMISSIONS.KNOWLEDGE_READ)
  listArticles(@CurrentUser() user: SessionUser, @Query() query: ArticleQueryDto) {
    return this.knowledge.listArticles(user, query);
  }

  @Post('knowledge/articles')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  createArticle(@CurrentUser() user: SessionUser, @Body() dto: KnowledgeArticleDto) {
    return this.knowledge.createArticle(user, dto);
  }

  @Post('knowledge/articles/:id/publish')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  publishArticle(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.knowledge.publishArticle(user, id);
  }

  @Post('knowledge/articles/:id/archive')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  archiveArticle(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: ArchiveArticleDto) {
    return this.knowledge.archiveArticle(user, id, dto.reason);
  }

  @Post('knowledge/articles/:id/link-case')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  linkCase(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: LinkCaseDto) {
    return this.knowledge.linkCase(user, id, dto.caseId);
  }

  @Get('knowledge/articles/:id/documents')
  @Permissions(PERMISSIONS.KNOWLEDGE_READ)
  listDocuments(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.knowledge.listDocuments(user, id);
  }

  @Post('knowledge/articles/:id/documents')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  createDocument(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: KnowledgeDocumentDto) {
    return this.knowledge.createDocument(user, id, dto);
  }

  @Get('knowledge/documents/:documentId/versions')
  @Permissions(PERMISSIONS.KNOWLEDGE_READ)
  listVersions(@CurrentUser() user: SessionUser, @Param('documentId') documentId: string) {
    return this.knowledge.listVersions(user, documentId);
  }

  @Post('knowledge/documents/:documentId/versions')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  createVersion(@CurrentUser() user: SessionUser, @Param('documentId') documentId: string, @Body() dto: DocumentVersionDto) {
    return this.knowledge.createVersion(user, documentId, dto);
  }

  @Delete('knowledge/documents/:documentId')
  @HttpCode(204)
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  async removeDocument(@CurrentUser() user: SessionUser, @Param('documentId') documentId: string) {
    await this.knowledge.removeDocument(user, documentId);
  }

  @Get('knowledge/articles/:id')
  @Permissions(PERMISSIONS.KNOWLEDGE_READ)
  getArticle(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    return this.knowledge.getArticle(user, id);
  }

  @Patch('knowledge/articles/:id')
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  updateArticle(@CurrentUser() user: SessionUser, @Param('id') id: string, @Body() dto: UpdateKnowledgeArticleDto) {
    return this.knowledge.updateArticle(user, id, dto);
  }

  @Delete('knowledge/articles/:id')
  @HttpCode(204)
  @Permissions(PERMISSIONS.KNOWLEDGE_WRITE)
  async removeArticle(@CurrentUser() user: SessionUser, @Param('id') id: string) {
    await this.knowledge.removeArticle(user, id);
  }

  @Public()
  @Get('public/knowledge')
  publicList(@Query() query: PublicKnowledgeQueryDto) {
    return this.knowledge.publicList(query);
  }

  @Public()
  @Get('public/knowledge/:slug')
  publicArticle(@Param('slug') slug: string, @Query('organization') organization: string) {
    return this.knowledge.publicArticle(organization, slug);
  }
}
