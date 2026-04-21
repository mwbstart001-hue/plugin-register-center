import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_GUARD } from '@nestjs/core';
import { Role, Permission } from '../../core/entities';
import { PermissionGuard } from './permission.guard';
import { NamespaceModule } from '../namespace/namespace.module';

@Module({
  imports: [TypeOrmModule.forFeature([Role, Permission]), NamespaceModule],
  providers: [
    {
      provide: APP_GUARD,
      useClass: PermissionGuard,
    },
  ],
  exports: [TypeOrmModule],
})
export class PermissionModule {}
