import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { UserService } from './user.service';
import { User } from '../../core/entities';
import { CreateUserDto, UpdateUserDto, LoginUserDto, ChangePasswordDto } from './dto/user.dto';

jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

describe('UserService', () => {
  let service: UserService;
  let userRepository: jest.Mocked<Repository<User>>;
  let jwtService: jest.Mocked<JwtService>;

  const mockUser: User = {
    id: 'user-1',
    username: 'testuser',
    email: 'test@example.com',
    password: 'hashedpassword123',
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

  const mockUserWithRelations: User = {
    ...mockUser,
    userNamespaces: [
      {
        id: 'un-1',
        userId: 'user-1',
        namespaceId: 'ns-1',
        roleId: 'role-1',
        isOwner: true,
        isActive: true,
        user: mockUser as any,
        namespace: {} as any,
        role: {} as any,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getRepositoryToken(User),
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
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    userRepository = module.get(getRepositoryToken(User)) as jest.Mocked<Repository<User>>;
    jwtService = module.get<JwtService>(JwtService) as jest.Mocked<JwtService>;

    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a new user with hashed password', async () => {
      const createUserDto: CreateUserDto = {
        username: 'newuser',
        email: 'newuser@example.com',
        password: 'password123',
        name: 'New User',
      };

      const hashedPassword = 'hashed_new_password';
      (bcrypt.hash as jest.Mock).mockResolvedValue(hashedPassword);
      userRepository.findOne.mockResolvedValue(null);
      userRepository.create.mockReturnValue({ ...mockUser, ...createUserDto, password: hashedPassword } as any);
      userRepository.save.mockResolvedValue({ ...mockUser, ...createUserDto, password: hashedPassword } as any);

      const result = await service.create(createUserDto);

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: [{ username: createUserDto.username }, { email: createUserDto.email }],
      });
      expect(bcrypt.hash).toHaveBeenCalledWith(createUserDto.password, 10);
      expect(userRepository.create).toHaveBeenCalledWith({
        ...createUserDto,
        password: hashedPassword,
      });
      expect(result.password).toBe(hashedPassword);
    });

    it('should throw ConflictException when username already exists', async () => {
      const createUserDto: CreateUserDto = {
        username: 'testuser',
        email: 'different@example.com',
        password: 'password123',
      };

      userRepository.findOne.mockResolvedValue(mockUser);

      await expect(service.create(createUserDto)).rejects.toThrow(ConflictException);
      await expect(service.create(createUserDto)).rejects.toThrow('Username or email already exists');
    });

    it('should throw ConflictException when email already exists', async () => {
      const createUserDto: CreateUserDto = {
        username: 'differentuser',
        email: 'test@example.com',
        password: 'password123',
      };

      userRepository.findOne.mockResolvedValue(mockUser);

      await expect(service.create(createUserDto)).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('should return all users with relations', async () => {
      const users = [mockUserWithRelations];
      userRepository.find.mockResolvedValue(users);

      const result = await service.findAll();

      expect(userRepository.find).toHaveBeenCalledWith({
        relations: ['userNamespaces', 'userNamespaces.namespace', 'userNamespaces.role'],
      });
      expect(result).toEqual(users);
    });

    it('should return empty array when no users exist', async () => {
      userRepository.find.mockResolvedValue([]);

      const result = await service.findAll();

      expect(result).toEqual([]);
    });
  });

  describe('findOne', () => {
    it('should return user by id with relations', async () => {
      const userId = 'user-1';
      userRepository.findOne.mockResolvedValue(mockUserWithRelations);

      const result = await service.findOne(userId);

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { id: userId },
        relations: ['userNamespaces', 'userNamespaces.namespace', 'userNamespaces.role'],
      });
      expect(result).toEqual(mockUserWithRelations);
    });

    it('should throw NotFoundException when user not found', async () => {
      const userId = 'non-existent-id';
      userRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne(userId)).rejects.toThrow(NotFoundException);
      await expect(service.findOne(userId)).rejects.toThrow(`User with ID ${userId} not found`);
    });
  });

  describe('findByUsername', () => {
    it('should return user by username with selected fields', async () => {
      const username = 'testuser';
      const userWithPassword = {
        id: 'user-1',
        username,
        email: 'test@example.com',
        password: 'hashedpassword123',
        name: 'Test User',
        isActive: true,
        isVerified: true,
      } as User;

      userRepository.findOne.mockResolvedValue(userWithPassword);

      const result = await service.findByUsername(username);

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { username },
        select: ['id', 'username', 'email', 'password', 'name', 'isActive', 'isVerified'],
      });
      expect(result).toEqual(userWithPassword);
    });

    it('should return null when user not found', async () => {
      const username = 'nonexistent';
      userRepository.findOne.mockResolvedValue(null);

      const result = await service.findByUsername(username);

      expect(result).toBeNull();
    });
  });

  describe('update', () => {
    it('should update user information', async () => {
      const userId = 'user-1';
      const updateUserDto: UpdateUserDto = {
        name: 'Updated Name',
        phone: '9876543210',
      };

      const originalUser = { ...mockUser };
      userRepository.findOne.mockResolvedValue(originalUser);

      const updatedUser = { ...originalUser, ...updateUserDto };
      userRepository.save.mockResolvedValue(updatedUser);

      const result = await service.update(userId, updateUserDto);

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { id: userId },
        relations: ['userNamespaces', 'userNamespaces.namespace', 'userNamespaces.role'],
      });
      expect(userRepository.save).toHaveBeenCalledWith(expect.objectContaining(updateUserDto));
      expect(result.name).toBe(updateUserDto.name);
      expect(result.phone).toBe(updateUserDto.phone);
    });

    it('should throw NotFoundException when user not found', async () => {
      const userId = 'non-existent-id';
      userRepository.findOne.mockResolvedValue(null);

      await expect(service.update(userId, { name: 'Test' })).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    it('should remove user by id', async () => {
      const userId = 'user-1';
      userRepository.findOne.mockResolvedValue(mockUser);
      userRepository.remove.mockResolvedValue(mockUser);

      await service.remove(userId);

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { id: userId },
        relations: ['userNamespaces', 'userNamespaces.namespace', 'userNamespaces.role'],
      });
      expect(userRepository.remove).toHaveBeenCalledWith(mockUser);
    });

    it('should throw NotFoundException when user not found', async () => {
      const userId = 'non-existent-id';
      userRepository.findOne.mockResolvedValue(null);

      await expect(service.remove(userId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('validateUser', () => {
    it('should validate user credentials successfully', async () => {
      const loginUserDto: LoginUserDto = {
        username: 'testuser',
        password: 'password123',
      };

      const userWithPassword = {
        ...mockUser,
        password: 'hashedpassword123',
      } as User;

      userRepository.findOne.mockResolvedValue(userWithPassword);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.validateUser(loginUserDto);

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { username: loginUserDto.username },
        select: ['id', 'username', 'email', 'password', 'name', 'isActive', 'isVerified'],
      });
      expect(bcrypt.compare).toHaveBeenCalledWith(loginUserDto.password, userWithPassword.password);
      expect(result).toEqual(userWithPassword);
    });

    it('should throw UnauthorizedException when username is invalid', async () => {
      const loginUserDto: LoginUserDto = {
        username: 'wronguser',
        password: 'password123',
      };

      userRepository.findOne.mockResolvedValue(null);

      await expect(service.validateUser(loginUserDto)).rejects.toThrow(UnauthorizedException);
      await expect(service.validateUser(loginUserDto)).rejects.toThrow('Invalid credentials');
    });

    it('should throw UnauthorizedException when password is invalid', async () => {
      const loginUserDto: LoginUserDto = {
        username: 'testuser',
        password: 'wrongpassword',
      };

      const userWithPassword = {
        ...mockUser,
        password: 'hashedpassword123',
      } as User;

      userRepository.findOne.mockResolvedValue(userWithPassword);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.validateUser(loginUserDto)).rejects.toThrow(UnauthorizedException);
      await expect(service.validateUser(loginUserDto)).rejects.toThrow('Invalid credentials');
    });

    it('should throw UnauthorizedException when user is inactive', async () => {
      const loginUserDto: LoginUserDto = {
        username: 'testuser',
        password: 'password123',
      };

      const inactiveUser = {
        ...mockUser,
        isActive: false,
        password: 'hashedpassword123',
      } as User;

      userRepository.findOne.mockResolvedValue(inactiveUser);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      await expect(service.validateUser(loginUserDto)).rejects.toThrow(UnauthorizedException);
      await expect(service.validateUser(loginUserDto)).rejects.toThrow('User account is disabled');
    });
  });

  describe('login', () => {
    it('should return access token and user info without password', async () => {
      const user = {
        ...mockUser,
        password: 'hashedpassword123',
      } as User;

      const accessToken = 'jwt-token-123';
      jwtService.sign.mockReturnValue(accessToken);

      const result = await service.login(user);

      expect(jwtService.sign).toHaveBeenCalledWith({
        username: user.username,
        sub: user.id,
      });
      expect(result.accessToken).toBe(accessToken);
      expect((result.user as any).password).toBeUndefined();
    });
  });

  describe('changePassword', () => {
    it('should change password successfully', async () => {
      const userId = 'user-1';
      const changePasswordDto: ChangePasswordDto = {
        oldPassword: 'oldpassword123',
        newPassword: 'newpassword456',
      };

      const originalHashedPassword = 'hashedoldpassword';
      const userWithPassword = {
        id: userId,
        password: originalHashedPassword,
      } as User;

      userRepository.findOne.mockResolvedValue(userWithPassword);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashednewpassword');

      await service.changePassword(userId, changePasswordDto);

      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { id: userId },
        select: ['id', 'password'],
      });
      expect(bcrypt.compare).toHaveBeenCalledWith(changePasswordDto.oldPassword, originalHashedPassword);
      expect(bcrypt.hash).toHaveBeenCalledWith(changePasswordDto.newPassword, 10);
      expect(userRepository.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException when user not found', async () => {
      const userId = 'non-existent-id';
      const changePasswordDto: ChangePasswordDto = {
        oldPassword: 'oldpassword123',
        newPassword: 'newpassword456',
      };

      userRepository.findOne.mockResolvedValue(null);

      await expect(service.changePassword(userId, changePasswordDto)).rejects.toThrow(NotFoundException);
      await expect(service.changePassword(userId, changePasswordDto)).rejects.toThrow('User not found');
    });

    it('should throw UnauthorizedException when old password is incorrect', async () => {
      const userId = 'user-1';
      const changePasswordDto: ChangePasswordDto = {
        oldPassword: 'wrongpassword',
        newPassword: 'newpassword456',
      };

      const userWithPassword = {
        id: userId,
        password: 'hashedoldpassword',
      } as User;

      userRepository.findOne.mockResolvedValue(userWithPassword);
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.changePassword(userId, changePasswordDto)).rejects.toThrow(UnauthorizedException);
      await expect(service.changePassword(userId, changePasswordDto)).rejects.toThrow('Current password is incorrect');
    });
  });

  describe('updateLastLogin', () => {
    it('should update last login information', async () => {
      const userId = 'user-1';
      const ip = '192.168.1.1';

      userRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.updateLastLogin(userId, ip);

      expect(userRepository.update).toHaveBeenCalledWith(
        { id: userId },
        {
          lastLoginAt: expect.any(Date),
          lastLoginIp: ip,
        },
      );
    });

    it('should update last login without IP when not provided', async () => {
      const userId = 'user-1';

      userRepository.update.mockResolvedValue({ affected: 1 } as any);

      await service.updateLastLogin(userId);

      expect(userRepository.update).toHaveBeenCalledWith(
        { id: userId },
        {
          lastLoginAt: expect.any(Date),
          lastLoginIp: undefined,
        },
      );
    });
  });
});
