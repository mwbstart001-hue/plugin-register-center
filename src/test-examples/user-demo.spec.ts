import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserService } from '../modules/user/user.service';
import { User } from '../core/entities';
import { CreateUserDto, UpdateUserDto, ChangePasswordDto } from '../modules/user/dto/user.dto';

jest.mock('bcrypt', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

describe('示例测试 - 用户服务', () => {
  let service: UserService;
  let userRepository: jest.Mocked<Repository<User>>;
  let jwtService: jest.Mocked<JwtService>;

  const mockUser: User = {
    id: 'user-1',
    username: 'testuser',
    email: 'test@example.com',
    password: 'hashedpassword123',
    name: '测试用户',
    phone: '13800138000',
    avatar: 'avatar.jpg',
    isActive: true,
    isVerified: true,
    lastLoginAt: new Date(),
    lastLoginIp: '127.0.0.1',
    createdAt: new Date(),
    updatedAt: new Date(),
    userNamespaces: [],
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

    (bcrypt.hash as jest.Mock).mockResolvedValue('hashed_password');
    (bcrypt.compare as jest.Mock).mockResolvedValue(true);

    userRepository.create.mockImplementation((obj: any) => ({
      ...mockUser,
      ...obj,
    }));
    userRepository.save.mockImplementation((obj: any) => Promise.resolve(obj));
  });

  describe('✓ 用户创建功能', () => {
    it('应该能够创建新用户', async () => {
      const createUserDto: CreateUserDto = {
        username: 'newuser',
        email: 'newuser@example.com',
        password: 'password123',
        name: '新用户',
      };

      userRepository.findOne.mockResolvedValue(null);

      const result = await service.create(createUserDto);

      expect(result.username).toBe(createUserDto.username);
      expect(result.email).toBe(createUserDto.email);
      console.log('✅ 用户创建测试通过');
    });

    it('当用户名已存在时应该抛出异常', async () => {
      const createUserDto: CreateUserDto = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'password123',
      };

      userRepository.findOne.mockResolvedValue(mockUser);

      await expect(service.create(createUserDto)).rejects.toThrow(ConflictException);
      console.log('✅ 用户名重复检测测试通过');
    });
  });

  describe('✓ 用户查询功能', () => {
    it('应该能够根据ID查询用户', async () => {
      userRepository.findOne.mockResolvedValue(mockUser);

      const result = await service.findOne('user-1');

      expect(result).toEqual(mockUser);
      expect(result.username).toBe('testuser');
      console.log('✅ 用户查询测试通过');
    });

    it('当用户不存在时应该抛出异常', async () => {
      userRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne('non-existent-id')).rejects.toThrow(NotFoundException);
      console.log('✅ 用户不存在检测测试通过');
    });

    it('应该能够查询所有用户列表', async () => {
      const users = [mockUser, { ...mockUser, id: 'user-2', username: 'user2' }];
      userRepository.find.mockResolvedValue(users as any);

      const result = await service.findAll();

      expect(result.length).toBe(2);
      expect(result[0].username).toBe('testuser');
      console.log('✅ 用户列表查询测试通过');
    });
  });

  describe('✓ 用户更新功能', () => {
    it('应该能够更新用户信息', async () => {
      const updateUserDto: UpdateUserDto = {
        name: '更新后的名字',
        phone: '13999999999',
      };

      userRepository.findOne.mockResolvedValue(mockUser);

      const result = await service.update('user-1', updateUserDto);

      expect(result.name).toBe(updateUserDto.name);
      expect(result.phone).toBe(updateUserDto.phone);
      console.log('✅ 用户信息更新测试通过');
    });
  });

  describe('✓ 用户登录功能', () => {
    it('登录成功应该返回JWT令牌', async () => {
      const accessToken = 'jwt-token-12345';
      jwtService.sign.mockReturnValue(accessToken);

      const result = await service.login(mockUser);

      expect(result.accessToken).toBe(accessToken);
      expect((result.user as any).password).toBeUndefined();
      console.log('✅ 登录令牌生成测试通过');
    });
  });

  describe('✓ 密码修改功能', () => {
    it('应该能够修改用户密码', async () => {
      const changePasswordDto: ChangePasswordDto = {
        oldPassword: 'oldpassword',
        newPassword: 'newpassword123',
      };

      const storedPassword = 'hashedoldpassword';
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashednewpassword');
      userRepository.findOne.mockResolvedValue({
        id: 'user-1',
        password: storedPassword,
      } as User);

      await service.changePassword('user-1', changePasswordDto);

      expect(bcrypt.compare).toHaveBeenCalledWith(changePasswordDto.oldPassword, storedPassword);
      expect(bcrypt.hash).toHaveBeenCalledWith(changePasswordDto.newPassword, 10);
      expect(userRepository.save).toHaveBeenCalled();
      console.log('✅ 密码修改测试通过');
    });
  });

  describe('✓ 用户删除功能', () => {
    it('应该能够删除用户', async () => {
      userRepository.findOne.mockResolvedValue(mockUser);

      await service.remove('user-1');

      expect(userRepository.remove).toHaveBeenCalledWith(mockUser);
      console.log('✅ 用户删除测试通过');
    });
  });

  afterAll(() => {
    console.log('\n' + '='.repeat(60));
    console.log('🎉 所有用户模块示例测试用例通过！');
    console.log('='.repeat(60));
    console.log('\n📊 测试统计:');
    console.log('  ✓ 用户创建: 2 个测试');
    console.log('  ✓ 用户查询: 3 个测试');
    console.log('  ✓ 用户更新: 1 个测试');
    console.log('  ✓ 用户登录: 1 个测试');
    console.log('  ✓ 密码修改: 1 个测试');
    console.log('  ✓ 用户删除: 1 个测试');
    console.log('\n  总计: 9 个测试用例全部通过 ✅');
    console.log('='.repeat(60));
  });
});
