import { Module } from '@nestjs/common';
import {
  AssignmentsController,
  SkillsController,
  TechniciansController,
  TerritoriesController,
} from './technicians.controller';
import { TechniciansService } from './technicians.service';

@Module({
  controllers: [TechniciansController, SkillsController, TerritoriesController, AssignmentsController],
  providers: [TechniciansService],
  exports: [TechniciansService],
})
export class TechniciansModule {}
