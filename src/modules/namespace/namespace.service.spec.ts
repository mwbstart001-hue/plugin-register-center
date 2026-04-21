import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { NamespaceService } from './namespace.service';
import { Namespace, User, Role, UserNamespace } from '../../core/entities';
import { CreateNamespaceDto, UpdateNamespaceDto, AssignUserDto } from './dto/namespace.dto';

describe('NamespaceService', () => {
  let service: NamespaceService;
  let namespaceRepository: jest.Mocked<Repository<Namespace>>;
  let userRepository: jest.Mocked<Repository<User>>;
  let roleRepository: jest.Mocked<Repository<Role>>;
  let userNamespaceRepository: jest.Mocked<Repository<UserNamespace>>;

  const mockNamespace: Namespace = {
    id: 'ns-1',
    name: 'Test Namespace',
    code: 'test',
    description: 'Test description',
    isActive: true,
    isDefault: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    configs: [],
    userNamespaces: [],
  };

  const mockDefaultNamespace: Namespace = {
    id: 'ns-default',
    name: 'Default Namespace',
    code: 'default',
    description: 'Default namespace',
    isActive: true,
    isDefault: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    configs: [],
    userNamespaces: [],
  };

  const mockUser: User = {
    id: 'user-1',
    username: 'testuser',
    email: 'test@example.com',
    password: 'hashed',
    name: 'Test User',
    phone: '1234567890',
    avatar: 'avatar.jpg',
    isActive: true,
    isVerified: true,
    lastLoginAt: new Date(),
    lastLoginIp: '127.0.0.1',
    createdAt: new Date(),
    updatedAt: new Date(),
    userNamespaces: [],
  };

  const mockRole: Role = {
    id: 'role-1',
    name: 'Test Role',
    code: 'test_role',
    description: 'Test role',
    isSystem: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    permissions: [],
    userNamespaces: [],
  };

  const mockUserNamespace: UserNamespace = {
    id: 'un-1',
    userId: 'user-1',
    namespaceId: 'ns-1',
    roleId: 'role-1',
    isOwner: false,
    isActive: true,
    user: mockUser,
    namespace: mockNamespace,
    role: mockRole,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NamespaceService,
        {
          provide: getRepositoryToken(Namespace),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
            remove: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Role),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(UserNamespace),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
            remove: jest.fn(),
            count: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<NamespaceService>(NamespaceService);
    namespaceRepository = module.get(getRepositoryToken(Namespace)) as jest.Mocked<Repository<Namespace>>;
    userRepository = module.get(getRepositoryToken(User)) as jest.Mocked<Repository<User>>;
    roleRepository = module.get(getRepositoryToken(Role)) as jest.Mocked<Repository<Role>>;
    userNamespaceRepository = module.get(getRepositoryToken(UserNamespace)) as jest.Mocked<Repository<UserNamespace>>;

    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a new namespace', async () => {
      const createNamespaceDto: CreateNamespaceDto = {
        name: 'New Namespace',
        code: 'new',
        description: 'New description',
        isDefault: false,
      };

      namespaceRepository.findOne.mockResolvedValue(null);
      namespaceRepository.create.mockReturnValue({ ...mockNamespace, ...createNamespaceDto } as any);
      namespaceRepository.save.mockResolvedValue({ ...mockNamespace, ...createNamespaceDto } as any);

      const result = await service.create(createNamespaceDto);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { code: createNamespaceDto.code },
      });
      expect(namespaceRepository.create).toHaveBeenCalledWith(createNamespaceDto);
      expect(result.name).toBe(createNamespaceDto.name);
      expect(result.code).toBe(createNamespaceDto.code);
    });

    it('should set other namespaces to non-default when creating a default namespace', async () => {
      const createNamespaceDto: CreateNamespaceDto = {
        name: 'New Default Namespace',
        code: 'new_default',
        isDefault: true,
      };

      namespaceRepository.findOne.mockResolvedValue(null);
      namespaceRepository.create.mockReturnValue({ ...mockNamespace, ...createNamespaceDto, isDefault: true } as any);
      namespaceRepository.save.mockResolvedValue({ ...mockNamespace, ...createNamespaceDto, isDefault: true } as any);

      await service.create(createNamespaceDto);

      expect(namespaceRepository.update).toHaveBeenCalledWith(
        { isDefault: true },
        { isDefault: false },
      );
    });

    it('should throw ConflictException when code already exists', async () => {
      const createNamespaceDto: CreateNamespaceDto = {
        name: 'Test',
        code: 'existing',
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);

      await expect(service.create(createNamespaceDto)).rejects.toThrow(ConflictException);
      await expect(service.create(createNamespaceDto)).rejects.toThrow(`Namespace with code "${createNamespaceDto.code}" already exists`);
    });
  });

  describe('findAll', () => {
    it('should return all namespaces ordered by isDefault and createdAt', async () => {
      const namespaces = [mockDefaultNamespace, mockNamespace];
      namespaceRepository.find.mockResolvedValue(namespaces);

      const result = await service.findAll();

      expect(namespaceRepository.find).toHaveBeenCalledWith({
        order: { isDefault: 'DESC', createdAt: 'DESC' },
      });
      expect(result).toEqual(namespaces);
    });

    it('should return empty array when no namespaces exist', async () => {
      namespaceRepository.find.mockResolvedValue([]);

      const result = await service.findAll();

      expect(result).toEqual([]);
    });
  });

  describe('findOne', () => {
    it('should return namespace by id', async () => {
      const namespaceId = 'ns-1';
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);

      const result = await service.findOne(namespaceId);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { id: namespaceId },
      });
      expect(result).toEqual(mockNamespace);
    });

    it('should throw NotFoundException when namespace not found', async () => {
      const namespaceId = 'non-existent-id';
      namespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne(namespaceId)).rejects.toThrow(NotFoundException);
      await expect(service.findOne(namespaceId)).rejects.toThrow(`Namespace with ID ${namespaceId} not found`);
    });
  });

  describe('findByCode', () => {
    it('should return namespace by code', async () => {
      const code = 'test';
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);

      const result = await service.findByCode(code);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { code },
      });
      expect(result).toEqual(mockNamespace);
    });

    it('should throw NotFoundException when code not found', async () => {
      const code = 'nonexistent';
      namespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.findByCode(code)).rejects.toThrow(NotFoundException);
      await expect(service.findByCode(code)).rejects.toThrow(`Namespace with code "${code}" not found`);
    });
  });

  describe('getDefaultNamespace', () => {
    it('should return default namespace when exists', async () => {
      namespaceRepository.findOne.mockResolvedValue(mockDefaultNamespace);

      const result = await service.getDefaultNamespace();

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { isDefault: true },
      });
      expect(result).toEqual(mockDefaultNamespace);
    });

    it('should return first namespace when no default exists', async () => {
      namespaceRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(mockNamespace);

      const result = await service.getDefaultNamespace();

      expect(namespaceRepository.findOne).toHaveBeenNthCalledWith(1, {
        where: { isDefault: true },
      });
      expect(namespaceRepository.findOne).toHaveBeenNthCalledWith(2, {
        order: { createdAt: 'ASC' },
      });
      expect(result).toEqual(mockNamespace);
    });

    it('should throw NotFoundException when no namespaces exist', async () => {
      namespaceRepository.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      await expect(service.getDefaultNamespace()).rejects.toThrow(NotFoundException);
      await expect(service.getDefaultNamespace()).rejects.toThrow('No namespaces found');
    });
  });

  describe('update', () => {
    it('should update namespace information', async () => {
      const namespaceId = 'ns-1';
      const updateNamespaceDto: UpdateNamespaceDto = {
        name: 'Updated Name',
        description: 'Updated description',
        isActive: false,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      namespaceRepository.save.mockResolvedValue({ ...mockNamespace, ...updateNamespaceDto } as any);

      const result = await service.update(namespaceId, updateNamespaceDto);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { id: namespaceId },
      });
      expect(namespaceRepository.save).toHaveBeenCalledWith(expect.objectContaining(updateNamespaceDto));
      expect(result.name).toBe(updateNamespaceDto.name);
      expect(result.isActive).toBe(updateNamespaceDto.isActive);
    });

    it('should throw NotFoundException when namespace not found', async () => {
      const namespaceId = 'non-existent-id';
      namespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.update(namespaceId, { name: 'Test' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should remove non-default namespace', async () => {
      const namespaceId = 'ns-1';
      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      namespaceRepository.remove.mockResolvedValue(mockNamespace);

      await service.remove(namespaceId);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { id: namespaceId },
      });
      expect(namespaceRepository.remove).toHaveBeenCalledWith(mockNamespace);
    });

    it('should throw BadRequestException when trying to delete default namespace', async () => {
      const namespaceId = 'ns-default';
      namespaceRepository.findOne.mockResolvedValue(mockDefaultNamespace);

      await expect(service.remove(namespaceId)).rejects.toThrow(BadRequestException);
      await expect(service.remove(namespaceId)).rejects.toThrow('Cannot delete default namespace');
    });

    it('should throw NotFoundException when namespace not found', async () => {
      const namespaceId = 'non-existent-id';
      namespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.remove(namespaceId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('assignUser', () => {
    it('should assign user to namespace with role', async () => {
      const namespaceId = 'ns-1';
      const assignUserDto: AssignUserDto = {
        userId: 'user-1',
        roleId: 'role-1',
        isOwner: true,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      userRepository.findOne.mockResolvedValue(mockUser);
      userNamespaceRepository.findOne.mockResolvedValue(null);
      roleRepository.findOne.mockResolvedValue(mockRole);
      userNamespaceRepository.create.mockReturnValue(mockUserNamespace as any);
      userNamespaceRepository.save.mockResolvedValue(mockUserNamespace);

      const result = await service.assignUser(namespaceId, assignUserDto);

      expect(namespaceRepository.findOne).toHaveBeenCalledWith({
        where: { id: namespaceId },
      });
      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { id: assignUserDto.userId },
      });
      expect(userNamespaceRepository.findOne).toHaveBeenCalledWith({
        where: { userId: assignUserDto.userId, namespaceId },
      });
      expect(roleRepository.findOne).toHaveBeenCalledWith({
        where: { id: assignUserDto.roleId },
      });
      expect(result).toEqual(mockUserNamespace);
    });

    it('should assign user to namespace without role', async () => {
      const namespaceId = 'ns-1';
      const assignUserDto: AssignUserDto = {
        userId: 'user-1',
        isOwner: false,
      };

      const expectedUserNamespace = {
        ...mockUserNamespace,
        roleId: null,
        role: null,
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      userRepository.findOne.mockResolvedValue(mockUser);
      userNamespaceRepository.findOne.mockResolvedValue(null);
      userNamespaceRepository.create.mockReturnValue(expectedUserNamespace as any);
      userNamespaceRepository.save.mockResolvedValue(expectedUserNamespace as any);

      const result = await service.assignUser(namespaceId, assignUserDto);

      expect(roleRepository.findOne).not.toHaveBeenCalled();
      expect(result.roleId).toBeNull();
    });

    it('should throw NotFoundException when namespace not found', async () => {
      const namespaceId = 'non-existent-id';
      const assignUserDto: AssignUserDto = {
        userId: 'user-1',
      };

      namespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.assignUser(namespaceId, assignUserDto)).rejects.toThrow(NotFoundException);
    });

    it('should throw NotFoundException when user not found', async () => {
      const namespaceId = 'ns-1';
      const assignUserDto: AssignUserDto = {
        userId: 'non-existent-user',
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      userRepository.findOne.mockResolvedValue(null);

      await expect(service.assignUser(namespaceId, assignUserDto)).rejects.toThrow(NotFoundException);
      await expect(service.assignUser(namespaceId, assignUserDto)).rejects.toThrow(`User with ID ${assignUserDto.userId} not found`);
    });

    it('should throw NotFoundException when role not found', async () => {
      const namespaceId = 'ns-1';
      const assignUserDto: AssignUserDto = {
        userId: 'user-1',
        roleId: 'non-existent-role',
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      userRepository.findOne.mockResolvedValue(mockUser);
      userNamespaceRepository.findOne.mockResolvedValue(null);
      roleRepository.findOne.mockResolvedValue(null);

      await expect(service.assignUser(namespaceId, assignUserDto)).rejects.toThrow(NotFoundException);
      await expect(service.assignUser(namespaceId, assignUserDto)).rejects.toThrow(`Role with ID ${assignUserDto.roleId} not found`);
    });

    it('should throw ConflictException when user is already assigned', async () => {
      const namespaceId = 'ns-1';
      const assignUserDto: AssignUserDto = {
        userId: 'user-1',
      };

      namespaceRepository.findOne.mockResolvedValue(mockNamespace);
      userRepository.findOne.mockResolvedValue(mockUser);
      userNamespaceRepository.findOne.mockResolvedValue(mockUserNamespace);

      await expect(service.assignUser(namespaceId, assignUserDto)).rejects.toThrow(ConflictException);
      await expect(service.assignUser(namespaceId, assignUserDto)).rejects.toThrow('User is already assigned to this namespace');
    });
  });

  describe('removeUserAssignment', () => {
    it('should remove user assignment', async () => {
      const namespaceId = 'ns-1';
      const userId = 'user-1';

      userNamespaceRepository.findOne.mockResolvedValue(mockUserNamespace);
      userNamespaceRepository.remove.mockResolvedValue(mockUserNamespace);

      await service.removeUserAssignment(namespaceId, userId);

      expect(userNamespaceRepository.findOne).toHaveBeenCalledWith({
        where: { userId, namespaceId },
      });
      expect(userNamespaceRepository.remove).toHaveBeenCalledWith(mockUserNamespace);
    });

    it('should throw NotFoundException when assignment not found', async () => {
      const namespaceId = 'ns-1';
      const userId = 'non-existent-user';

      userNamespaceRepository.findOne.mockResolvedValue(null);

      await expect(service.removeUserAssignment(namespaceId, userId)).rejects.toThrow(NotFoundException);
      await expect(service.removeUserAssignment(namespaceId, userId)).rejects.toThrow('User assignment not found');
    });

    it('should throw BadRequestException when removing the last owner', async () => {
      const namespaceId = 'ns-1';
      const userId = 'user-1';

      const ownerUserNamespace = {
        ...mockUserNamespace,
        isOwner: true,
      };

      userNamespaceRepository.findOne.mockResolvedValue(ownerUserNamespace);
      userNamespaceRepository.count.mockResolvedValue(1);

      await expect(service.removeUserAssignment(namespaceId, userId)).rejects.toThrow(BadRequestException);
      await expect(service.removeUserAssignment(namespaceId, userId)).rejects.toThrow('Cannot remove the last owner of the namespace');
    });

    it('should allow removing owner when there are other owners', async () => {
      const namespaceId = 'ns-1';
      const userId = 'user-1';

      const ownerUserNamespace = {
        ...mockUserNamespace,
        isOwner: true,
      };

      userNamespaceRepository.findOne.mockResolvedValue(ownerUserNamespace);
      userNamespaceRepository.count.mockResolvedValue(2);
      userNamespaceRepository.remove.mockResolvedValue(ownerUserNamespace);

      await service.removeUserAssignment(namespaceId, userId);

      expect(userNamespaceRepository.remove).toHaveBeenCalled();
    });
  });

  describe('getUserNamespaces', () => {
    it('should return namespaces for a user', async () => {
      const userId = 'user-1';

      const userNamespaces = [
        { ...mockUserNamespace, namespace: mockNamespace } as any,
        { ...mockUserNamespace, namespace: mockDefaultNamespace, id: 'un-2' } as any,
      ];

      userNamespaceRepository.find.mockResolvedValue(userNamespaces);

      const result = await service.getUserNamespaces(userId);

      expect(userNamespaceRepository.find).toHaveBeenCalledWith({
        where: { userId, isActive: true },
        relations: ['namespace', 'role'],
      });
      expect(result).toEqual([mockNamespace, mockDefaultNamespace]);
    });

    it('should return empty array when user has no namespaces', async () => {
      const userId = 'user-without-namespaces';
      userNamespaceRepository.find.mockResolvedValue([]);

      const result = await service.getUserNamespaces(userId);

      expect(result).toEqual([]);
    });
  });

  describe('getNamespaceUsers', () => {
    it('should return users for a namespace', async () => {
      const namespaceId = 'ns-1';

      const userNamespaces = [
        { ...mockUserNamespace, user: mockUser, role: mockRole } as any,
      ];

      userNamespaceRepository.find.mockResolvedValue(userNamespaces);

      const result = await service.getNamespaceUsers(namespaceId);

      expect(userNamespaceRepository.find).toHaveBeenCalledWith({
        where: { namespaceId },
        relations: ['user', 'role'],
      });
      expect(result).toEqual(userNamespaces);
    });
  });

  describe('getUserNamespaceRole', () => {
    it('should return user namespace role with permissions', async () => {
      const userId = 'user-1';
      const namespaceId = 'ns-1';

      userNamespaceRepository.findOne.mockResolvedValue(mockUserNamespace);

      const result = await service.getUserNamespaceRole(userId, namespaceId);

      expect(userNamespaceRepository.findOne).toHaveBeenCalledWith({
        where: { userId, namespaceId },
        relations: ['role', 'role.permissions'],
      });
      expect(result).toEqual(mockUserNamespace);
    });

    it('should return null when user namespace not found', async () => {
      const userId = 'user-1';
      const namespaceId = 'ns-non-existent';

      userNamespaceRepository.findOne.mockResolvedValue(null);

      const result = await service.getUserNamespaceRole(userId, namespaceId);

      expect(result).toBeNull();
    });
  });
});
