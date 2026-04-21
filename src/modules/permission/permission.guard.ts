import {
  Injectable,
  CanActivate,
  ExecutionContext,
  SetMetadata,
  ForbiddenException,
  Inject,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { NamespaceService } from '../../modules/namespace/namespace.service';

export const PERMISSIONS_KEY = 'permissions';

export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private namespaceService: NamespaceService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    const namespaceId = this.extractNamespaceId(context);

    if (!namespaceId) {
      return this.checkGlobalPermissions(user, requiredPermissions);
    }

    const userNamespace = await this.namespaceService.getUserNamespaceRole(
      user.id,
      namespaceId,
    );

    if (!userNamespace) {
      throw new ForbiddenException('User does not have access to this namespace');
    }

    const userPermissions = this.extractPermissionsFromRole(userNamespace.role);

    const hasPermission = requiredPermissions.every((permission) =>
      userPermissions.includes(permission),
    );

    if (!hasPermission) {
      throw new ForbiddenException(
        `Insufficient permissions. Required: ${requiredPermissions.join(', ')}`,
      );
    }

    return true;
  }

  private extractNamespaceId(context: ExecutionContext): string | null {
    const request = context.switchToHttp().getRequest();

    if (request.params && request.params.namespaceId) {
      return request.params.namespaceId;
    }

    if (request.query && request.query.namespaceId) {
      return request.query.namespaceId;
    }

    if (request.body && request.body.namespaceId) {
      return request.body.namespaceId;
    }

    return request.headers['x-namespace-id'] || null;
  }

  private extractPermissionsFromRole(role: any): string[] {
    if (!role || !role.permissions) {
      return [];
    }

    return role.permissions.map((p: any) => p.code);
  }

  private checkGlobalPermissions(user: any, requiredPermissions: string[]): boolean {
    if (requiredPermissions.includes('authenticated')) {
      return true;
    }

    throw new ForbiddenException('Insufficient global permissions');
  }
}
