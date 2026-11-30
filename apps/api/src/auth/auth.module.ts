import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { IdentityCatalogService } from '../identity/identity-catalog.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, SessionService, IdentityCatalogService],
  exports: [AuthService, SessionService, IdentityCatalogService],
})
export class AuthModule {}
