import { Test, TestingModule } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { PermissionGuard, PERMISSIONS_KEY, RequirePermissions } from './permission.guard';
import { NamespaceService } from '../namespace/namespace.service';
import { Role, Permission } from '../../core/entities';

describe('PermissionGuard', () => {
  let guard: PermissionGuard;
  let reflector: Reflector;
  let namespaceService: NamespaceService;

  const mockReflector = {
    getAllAndOverride: jest.fn(),
  };

  const mockNamespaceService = {
    getUserNamespaceRole: jest.fn(),
  };

  const createMockExecutionContext = (
    user?: any,
    params?: any,
    query?: any,
    body?: any,
    headers?: any,
  ): ExecutionContext => {
    const request = {
      user,
      params: params || {},
      query: query || {},
      body: body || {},
      headers: headers || {},
    };

    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  };

  const createMockPermission = (code: string): Permission => ({
    id: `perm-${code}`,
    name: code,
    code,
    resource: code.split(':')[0],
    action: code.split(':')[1],
    description: '',
    parentId: null,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    roles: [],
  });

  const createMockRole = (codes: string[]): Role => ({
    id: 'role-1',
    name: 'Test Role',
    code: 'test_role',
    description: '',
    isSystem: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    permissions: codes.map(createMockPermission),
    userNamespaces: [],
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PermissionGuard,
        { provide: Reflector, useValue: mockReflector },
        { provide: NamespaceService, useValue: mockNamespaceService },
      ],
    }).compile();

    guard = module.get<PermissionGuard>(PermissionGuard);
    reflector = module.get<Reflector>(Reflector);
    namespaceService = module.get<NamespaceService>(NamespaceService);

    jest.clearAllMocks();
  });

  describe('RequirePermissions decorator', () => {
    it('should return a function', () => {
      const permissions = ['user:read', 'user:create'];
      const decorator = RequirePermissions(...permissions);

      expect(typeof decorator).toBe('function');
    });

    it('should define PERMISSIONS_KEY constant correctly', () => {
      expect(PERMISSIONS_KEY).toBe('permissions');
    });
  });

  describe('canActivate', () => {
    describe('when no permissions are required', () => {
      it('should return true if no permissions metadata', async () => {
        mockReflector.getAllAndOverride.mockReturnValue(undefined);
        const context = createMockExecutionContext();

        const result = await guard.canActivate(context);

        expect(result).toBe(true);
        expect(mockReflector.getAllAndOverride).toHaveBeenCalledWith(PERMISSIONS_KEY, [
          context.getHandler(),
          context.getClass(),
        ]);
      });

      it('should return true if permissions array is empty', async () => {
        mockReflector.getAllAndOverride.mockReturnValue([]);
        const context = createMockExecutionContext();

        const result = await guard.canActivate(context);

        expect(result).toBe(true);
      });
    });

    describe('when user is not authenticated', () => {
      it('should throw ForbiddenException', async () => {
        mockReflector.getAllAndOverride.mockReturnValue(['user:read']);
        const context = createMockExecutionContext(undefined);

        await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
        await expect(guard.canActivate(context)).rejects.toThrow('User not authenticated');
      });
    });

    describe('global permissions check', () => {
      it('should return true for "authenticated" permission', async () => {
        mockReflector.getAllAndOverride.mockReturnValue(['authenticated']);
        const context = createMockExecutionContext({ id: 'user-1', username: 'test' });

        const result = await guard.canActivate(context);

        expect(result).toBe(true);
        expect(mockNamespaceService.getUserNamespaceRole).not.toHaveBeenCalled();
      });

      it('should throw ForbiddenException for unrecognized global permission', async () => {
        mockReflector.getAllAndOverride.mockReturnValue(['some:global:permission']);
        const context = createMockExecutionContext({ id: 'user-1', username: 'test' });

        await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
        await expect(guard.canActivate(context)).rejects.toThrow('Insufficient global permissions');
      });
    });

    describe('namespace-level permissions', () => {
      const mockUser = { id: 'user-1', username: 'test' };

      describe('extracting namespaceId', () => {
        it('should extract namespaceId from params', async () => {
          mockReflector.getAllAndOverride.mockReturnValue(['config:read']);
          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(null);

          const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

          await expect(guard.canActivate(context)).rejects.toThrow('User does not have access to this namespace');
          expect(mockNamespaceService.getUserNamespaceRole).toHaveBeenCalledWith('user-1', 'ns-1');
        });

        it('should extract namespaceId from query', async () => {
          mockReflector.getAllAndOverride.mockReturnValue(['config:read']);
          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(null);

          const context = createMockExecutionContext(mockUser, {}, { namespaceId: 'ns-2' });

          await expect(guard.canActivate(context)).rejects.toThrow('User does not have access to this namespace');
          expect(mockNamespaceService.getUserNamespaceRole).toHaveBeenCalledWith('user-1', 'ns-2');
        });

        it('should extract namespaceId from body', async () => {
          mockReflector.getAllAndOverride.mockReturnValue(['config:read']);
          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(null);

          const context = createMockExecutionContext(mockUser, {}, {}, { namespaceId: 'ns-3' });

          await expect(guard.canActivate(context)).rejects.toThrow('User does not have access to this namespace');
          expect(mockNamespaceService.getUserNamespaceRole).toHaveBeenCalledWith('user-1', 'ns-3');
        });

        it('should extract namespaceId from headers', async () => {
          mockReflector.getAllAndOverride.mockReturnValue(['config:read']);
          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(null);

          const context = createMockExecutionContext(mockUser, {}, {}, {}, { 'x-namespace-id': 'ns-4' });

          await expect(guard.canActivate(context)).rejects.toThrow('User does not have access to this namespace');
          expect(mockNamespaceService.getUserNamespaceRole).toHaveBeenCalledWith('user-1', 'ns-4');
        });
      });

      describe('when user has no access to namespace', () => {
        it('should throw ForbiddenException', async () => {
          mockReflector.getAllAndOverride.mockReturnValue(['config:read']);
          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(null);

          const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

          await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
          await expect(guard.canActivate(context)).rejects.toThrow('User does not have access to this namespace');
        });
      });

      describe('when user has required permissions', () => {
        it('should return true when user has all required permissions', async () => {
          const requiredPermissions = ['config:read', 'config:create'];
          mockReflector.getAllAndOverride.mockReturnValue(requiredPermissions);

          const mockUserNamespace = {
            id: 'un-1',
            userId: 'user-1',
            namespaceId: 'ns-1',
            roleId: 'role-1',
            isOwner: false,
            isActive: true,
            role: createMockRole(['config:read', 'config:create', 'config:update']),
            namespace: {} as any,
            user: {} as any,
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(mockUserNamespace);

          const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

          const result = await guard.canActivate(context);

          expect(result).toBe(true);
        });

        it('should return true when user has exactly the required permissions', async () => {
          const requiredPermissions = ['user:read'];
          mockReflector.getAllAndOverride.mockReturnValue(requiredPermissions);

          const mockUserNamespace = {
            id: 'un-1',
            userId: 'user-1',
            namespaceId: 'ns-1',
            roleId: 'role-1',
            isOwner: false,
            isActive: true,
            role: createMockRole(['user:read']),
            namespace: {} as any,
            user: {} as any,
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(mockUserNamespace);

          const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

          const result = await guard.canActivate(context);

          expect(result).toBe(true);
        });
      });

      describe('when user lacks required permissions', () => {
        it('should throw ForbiddenException with missing permissions', async () => {
          const requiredPermissions = ['config:read', 'config:delete'];
          mockReflector.getAllAndOverride.mockReturnValue(requiredPermissions);

          const mockUserNamespace = {
            id: 'un-1',
            userId: 'user-1',
            namespaceId: 'ns-1',
            roleId: 'role-1',
            isOwner: false,
            isActive: true,
            role: createMockRole(['config:read', 'config:create']),
            namespace: {} as any,
            user: {} as any,
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(mockUserNamespace);

          const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

          await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
          await expect(guard.canActivate(context)).rejects.toThrow('Insufficient permissions');
        });

        it('should throw when role has no permissions', async () => {
          const requiredPermissions = ['config:read'];
          mockReflector.getAllAndOverride.mockReturnValue(requiredPermissions);

          const mockUserNamespace = {
            id: 'un-1',
            userId: 'user-1',
            namespaceId: 'ns-1',
            roleId: 'role-1',
            isOwner: false,
            isActive: true,
            role: {
              id: 'role-1',
              name: 'Test Role',
              code: 'test_role',
              description: '',
              isSystem: false,
              createdAt: new Date(),
              updatedAt: new Date(),
              permissions: [],
              userNamespaces: [],
            },
            namespace: {} as any,
            user: {} as any,
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(mockUserNamespace);

          const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

          await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
        });

        it('should throw when role is undefined', async () => {
          const requiredPermissions = ['config:read'];
          mockReflector.getAllAndOverride.mockReturnValue(requiredPermissions);

          const mockUserNamespace = {
            id: 'un-1',
            userId: 'user-1',
            namespaceId: 'ns-1',
            roleId: null,
            isOwner: false,
            isActive: true,
            role: undefined,
            namespace: {} as any,
            user: {} as any,
            createdAt: new Date(),
            updatedAt: new Date(),
          };

          mockNamespaceService.getUserNamespaceRole.mockResolvedValue(mockUserNamespace as any);

          const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

          await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
        });
      });
    });

    describe('multiple required permissions', () => {
      it('should require all permissions to be present (AND logic)', async () => {
        const mockUser = { id: 'user-1', username: 'test' };
        mockReflector.getAllAndOverride.mockReturnValue(['perm:a', 'perm:b', 'perm:c']);

        const mockUserNamespace = {
          id: 'un-1',
          userId: 'user-1',
          namespaceId: 'ns-1',
          roleId: 'role-1',
          isOwner: false,
          isActive: true,
          role: createMockRole(['perm:a', 'perm:b']),
          namespace: {} as any,
          user: {} as any,
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        mockNamespaceService.getUserNamespaceRole.mockResolvedValue(mockUserNamespace);

        const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

        await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
      });
    });
  });

  describe('edge cases', () => {
    it('should handle role permissions correctly when permissions array is undefined', async () => {
      const mockUser = { id: 'user-1', username: 'test' };
      mockReflector.getAllAndOverride.mockReturnValue(['config:read']);

      const mockUserNamespace = {
        id: 'un-1',
        userId: 'user-1',
        namespaceId: 'ns-1',
        roleId: 'role-1',
        isOwner: false,
        isActive: true,
        role: {
          id: 'role-1',
          name: 'Test Role',
          code: 'test_role',
          permissions: undefined,
        } as any,
        namespace: {} as any,
        user: {} as any,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockNamespaceService.getUserNamespaceRole.mockResolvedValue(mockUserNamespace as any);

      const context = createMockExecutionContext(mockUser, { namespaceId: 'ns-1' });

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });
  });
});
