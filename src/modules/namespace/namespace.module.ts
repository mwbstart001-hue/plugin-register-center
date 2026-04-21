import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Namespace, User, Role, UserNamespace } from '../../core/entities';
import { NamespaceService } from './namespace.service';
import { NamespaceController } from './namespace.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Namespace, User, Role, UserNamespace])],
  controllers: [NamespaceController],
  providers: [NamespaceService],
  exports: [NamespaceService, TypeOrmModule],
})
export class NamespaceModule {}
