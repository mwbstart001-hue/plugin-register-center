import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import {
  Namespace,
  Config,
  Role,
  Permission,
  User,
  UserNamespace,
  ConfigDataType,
} from '../core/entities';

export interface SeedOptions {
  adminUsername?: string;
  adminEmail?: string;
  adminPassword?: string;
}

export const DEFAULT_ADMIN = {
  username: 'admin',
  email: 'admin@example.com',
  password: 'admin123456',
};

export const DEFAULT_NAMESPACES = [
  {
    name: '系统默认命名空间',
    code: 'system',
    description: '系统默认命名空间，用于存储全局配置',
    isDefault: true,
    isActive: true,
  },
  {
    name: '测试命名空间',
    code: 'test',
    description: '用于测试的命名空间',
    isDefault: false,
    isActive: true,
  },
];

export const DEFAULT_PERMISSIONS = [
  {
    name: '读取用户',
    code: 'user:read',
    resource: 'user',
    action: 'read',
    description: '读取用户信息的权限',
  },
  {
    name: '创建用户',
    code: 'user:create',
    resource: 'user',
    action: 'create',
    description: '创建用户的权限',
  },
  {
    name: '更新用户',
    code: 'user:update',
    resource: 'user',
    action: 'update',
    description: '更新用户信息的权限',
  },
  {
    name: '删除用户',
    code: 'user:delete',
    resource: 'user',
    action: 'delete',
    description: '删除用户的权限',
  },
  {
    name: '读取命名空间',
    code: 'namespace:read',
    resource: 'namespace',
    action: 'read',
    description: '读取命名空间的权限',
  },
  {
    name: '创建命名空间',
    code: 'namespace:create',
    resource: 'namespace',
    action: 'create',
    description: '创建命名空间的权限',
  },
  {
    name: '更新命名空间',
    code: 'namespace:update',
    resource: 'namespace',
    action: 'update',
    description: '更新命名空间的权限',
  },
  {
    name: '删除命名空间',
    code: 'namespace:delete',
    resource: 'namespace',
    action: 'delete',
    description: '删除命名空间的权限',
  },
  {
    name: '读取配置',
    code: 'config:read',
    resource: 'config',
    action: 'read',
    description: '读取配置的权限',
  },
  {
    name: '创建配置',
    code: 'config:create',
    resource: 'config',
    action: 'create',
    description: '创建配置的权限',
  },
  {
    name: '更新配置',
    code: 'config:update',
    resource: 'config',
    action: 'update',
    description: '更新配置的权限',
  },
  {
    name: '删除配置',
    code: 'config:delete',
    resource: 'config',
    action: 'delete',
    description: '删除配置的权限',
  },
  {
    name: '读取角色',
    code: 'role:read',
    resource: 'role',
    action: 'read',
    description: '读取角色的权限',
  },
  {
    name: '管理权限',
    code: 'permission:manage',
    resource: 'permission',
    action: 'manage',
    description: '管理权限的权限',
  },
  {
    name: '读取插件',
    code: 'plugin:read',
    resource: 'plugin',
    action: 'read',
    description: '读取插件信息的权限',
  },
  {
    name: '创建插件',
    code: 'plugin:create',
    resource: 'plugin',
    action: 'create',
    description: '创建插件的权限',
  },
  {
    name: '更新插件',
    code: 'plugin:update',
    resource: 'plugin',
    action: 'update',
    description: '更新插件配置的权限',
  },
  {
    name: '删除插件',
    code: 'plugin:delete',
    resource: 'plugin',
    action: 'delete',
    description: '删除插件的权限',
  },
  {
    name: '发布插件版本',
    code: 'plugin_version:publish',
    resource: 'plugin_version',
    action: 'publish',
    description: '发布插件新版本的权限',
  },
  {
    name: '读取插件版本',
    code: 'plugin_version:read',
    resource: 'plugin_version',
    action: 'read',
    description: '读取插件版本历史的权限',
  },
  {
    name: '切换插件版本',
    code: 'plugin_version:switch',
    resource: 'plugin_version',
    action: 'switch',
    description: '切换插件版本的权限',
  },
];

export const DEFAULT_ROLES = [
  {
    name: '超级管理员',
    code: 'super_admin',
    description: '拥有系统所有权限的超级管理员',
    isSystem: true,
  },
  {
    name: '命名空间管理员',
    code: 'namespace_admin',
    description: '拥有命名空间管理权限的管理员',
    isSystem: true,
  },
  {
    name: '普通用户',
    code: 'regular_user',
    description: '普通用户角色，拥有基本读取权限',
    isSystem: false,
  },
];

export const DEFAULT_CONFIGS = [
  {
    key: 'system.version',
    dataType: ConfigDataType.STRING,
    stringValue: '1.0.0',
    description: '系统版本号',
  },
  {
    key: 'system.name',
    dataType: ConfigDataType.STRING,
    stringValue: '插件注册中心',
    description: '系统名称',
  },
  {
    key: 'system.enableRegistration',
    dataType: ConfigDataType.BOOLEAN,
    booleanValue: true,
    description: '是否开放用户注册',
  },
  {
    key: 'system.sessionTimeout',
    dataType: ConfigDataType.NUMBER,
    numberValue: 86400,
    description: '会话超时时间（秒）',
  },
  {
    key: 'system.allowedOrigins',
    dataType: ConfigDataType.ARRAY,
    jsonValue: ['http://localhost:3000', 'http://localhost:3001'],
    description: '允许的跨域来源',
  },
  {
    key: 'system.features',
    dataType: ConfigDataType.JSON,
    jsonValue: {
      enablePlugins: true,
      enableAuditLog: false,
      maxUploadSize: 100,
    },
    description: '系统功能开关配置',
  },
];

export async function runSeed(dataSource: DataSource, options: SeedOptions = {}): Promise<{
  namespaces: Namespace[];
  permissions: Permission[];
  roles: Role[];
  users: User[];
  configs: Config[];
}> {
  const queryRunner = dataSource.createQueryRunner();

  await queryRunner.startTransaction();

  try {
    const namespaceRepo = queryRunner.manager.getRepository(Namespace);
    const permissionRepo = queryRunner.manager.getRepository(Permission);
    const roleRepo = queryRunner.manager.getRepository(Role);
    const userRepo = queryRunner.manager.getRepository(User);
    const userNamespaceRepo = queryRunner.manager.getRepository(UserNamespace);
    const configRepo = queryRunner.manager.getRepository(Config);

    const existingNamespaces = await namespaceRepo.find();
    if (existingNamespaces.length > 0) {
      console.log('[Seed] Namespaces already exist, skipping seed...');
      await queryRunner.commitTransaction();
      return {
        namespaces: existingNamespaces,
        permissions: await permissionRepo.find(),
        roles: await roleRepo.find(),
        users: await userRepo.find(),
        configs: await configRepo.find(),
      };
    }

    console.log('[Seed] Creating namespaces...');
    const createdNamespaces: Namespace[] = [];
    for (const nsData of DEFAULT_NAMESPACES) {
      const ns = namespaceRepo.create(nsData);
      createdNamespaces.push(await namespaceRepo.save(ns));
      console.log(`  Created namespace: ${nsData.code}`);
    }

    const defaultNamespace = createdNamespaces.find((n) => n.isDefault) || createdNamespaces[0];

    console.log('[Seed] Creating permissions...');
    const createdPermissions: Permission[] = [];
    for (const permData of DEFAULT_PERMISSIONS) {
      const perm = permissionRepo.create(permData);
      createdPermissions.push(await permissionRepo.save(perm));
      console.log(`  Created permission: ${permData.code}`);
    }

    console.log('[Seed] Creating roles...');
    const createdRoles: Role[] = [];
    for (const roleData of DEFAULT_ROLES) {
      const role = roleRepo.create(roleData);

      if (roleData.code === 'super_admin') {
        role.permissions = createdPermissions;
      } else if (roleData.code === 'namespace_admin') {
        role.permissions = createdPermissions.filter((p) =>
          ['namespace:read', 'namespace:create', 'namespace:update', 'config:read', 'config:create', 'config:update'].includes(p.code),
        );
      } else if (roleData.code === 'regular_user') {
        role.permissions = createdPermissions.filter((p) =>
          ['user:read', 'namespace:read', 'config:read'].includes(p.code),
        );
      }

      createdRoles.push(await roleRepo.save(role));
      console.log(`  Created role: ${roleData.code} with ${role.permissions.length} permissions`);
    }

    console.log('[Seed] Creating admin user...');
    const adminUsername = options.adminUsername ?? DEFAULT_ADMIN.username;
    const adminEmail = options.adminEmail ?? DEFAULT_ADMIN.email;
    const adminPassword = options.adminPassword ?? DEFAULT_ADMIN.password;

    const hashedPassword = await bcrypt.hash(adminPassword, 10);

    const adminUser = userRepo.create({
      username: adminUsername,
      email: adminEmail,
      password: hashedPassword,
      name: '系统管理员',
      isActive: true,
      isVerified: true,
    });

    const createdAdmin = await userRepo.save(adminUser);
    console.log(`  Created admin user: ${adminUsername}`);

    console.log('[Seed] Assigning admin to default namespace...');
    const superAdminRole = createdRoles.find((r) => r.code === 'super_admin');

    const userNamespace = userNamespaceRepo.create({
      userId: createdAdmin.id,
      namespaceId: defaultNamespace.id,
      roleId: superAdminRole?.id,
      isOwner: true,
      isActive: true,
      user: createdAdmin,
      namespace: defaultNamespace,
      role: superAdminRole,
    });

    await userNamespaceRepo.save(userNamespace);
    console.log(`  Assigned admin to namespace: ${defaultNamespace.code} with role: super_admin`);

    console.log('[Seed] Creating default configs...');
    const createdConfigs: Config[] = [];
    for (const configData of DEFAULT_CONFIGS) {
      const config = configRepo.create({
        ...configData,
        namespaceId: defaultNamespace.id,
        namespace: defaultNamespace,
      });
      createdConfigs.push(await configRepo.save(config));
      console.log(`  Created config: ${configData.key}`);
    }

    await queryRunner.commitTransaction();

    console.log('\n' + '='.repeat(60));
    console.log('Seed completed successfully!');
    console.log('='.repeat(60));
    console.log('\nCreated:');
    console.log(`  - ${createdNamespaces.length} namespaces`);
    console.log(`  - ${createdPermissions.length} permissions`);
    console.log(`  - ${createdRoles.length} roles`);
    console.log(`  - 1 admin user`);
    console.log(`  - ${createdConfigs.length} configs`);
    console.log('\nDefault Admin Credentials:');
    console.log(`  Username: ${adminUsername}`);
    console.log(`  Email: ${adminEmail}`);
    console.log(`  Password: ${adminPassword}`);
    console.log('\n' + '='.repeat(60) + '\n');

    return {
      namespaces: createdNamespaces,
      permissions: createdPermissions,
      roles: createdRoles,
      users: [createdAdmin],
      configs: createdConfigs,
    };
  } catch (error) {
    await queryRunner.rollbackTransaction();
    console.error('[Seed] Seed failed:', error);
    throw error;
  } finally {
    await queryRunner.release();
  }
}
