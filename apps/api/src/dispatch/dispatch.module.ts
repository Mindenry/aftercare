import { Module } from '@nestjs/common';
import { AppointmentsController, DispatchController } from './dispatch.controller';
import { DispatchService } from './dispatch.service';
import { TechniciansModule } from '../technicians/technicians.module';

@Module({
  imports: [TechniciansModule],
  controllers: [AppointmentsController, DispatchController],
  providers: [DispatchService],
})
export class DispatchModule {}
