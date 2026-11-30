import { Module } from '@nestjs/common';
import { PortalController } from './portal.controller';
import { PortalService } from './portal.service';
import { CasesModule } from '../cases/cases.module';
import { ReportsModule } from '../reports/reports.module';

@Module({
  imports: [CasesModule, ReportsModule],
  controllers: [PortalController],
  providers: [PortalService],
})
export class PortalModule {}
