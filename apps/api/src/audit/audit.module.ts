import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';
import { AuditAdminService } from './audit-admin.service';
import { AuditController } from './audit.controller';

@Global()
@Module({
  controllers: [AuditController],
  providers: [AuditService, AuditAdminService],
  exports: [AuditService],
})
export class AuditModule {}
