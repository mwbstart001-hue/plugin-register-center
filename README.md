# Plugin Registry Center

基于 NestJS 的插件注册中心，支持插件化架构、多租户命名空间、细粒度权限控制和多数据类型配置管理。

---

## 目录

- [项目背景](#项目背景)
- [技术栈](#技术栈)
- [核心特性](#核心特性)
- [项目结构](#项目结构)
- [快速开始](#快速开始)
- [核心模块](#核心模块)
- [API 文档](#api-文档)
- [插件开发](#插件开发)
- [测试](#测试)
- [部署](#部署)

---

## 项目背景

在现代微服务架构和SaaS应用中，经常需要以下能力：

1. **插件化扩展**：业务模块需要能够独立开发、独立部署、动态开关
2. **多租户隔离**：不同租户的数据和配置需要完全隔离
3. **细粒度权限**：需要灵活的权限模型来控制用户对资源的访问
4. **灵活的配置管理**：支持多种数据类型的配置，满足不同业务场景

Plugin Registry Center 正是为了解决这些问题而设计的。它提供了一个完整的插件注册中心框架，开发者可以：

- 将业务模块封装成独立的 NestJS 动态模块
- 通过配置文件控制插件的启用/禁用
- 使用命名空间实现数据隔离
- 使用 RBAC 模型控制用户权限
- 管理多种数据类型的键值配置

---

## 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| NestJS | 10.x | 核心框架 |
| TypeScript | 5.x | 编程语言 |
| TypeORM | 0.3.x | ORM 框架 |
| PostgreSQL | 12+ | 数据库 |
| JWT | 10.x | 认证方案 |
| Passport | 0.7.x | 认证中间件 |
| bcrypt | 5.x | 密码加密 |
| class-validator | 0.14.x | 数据验证 |
| class-transformer | 0.5.x | 数据转换 |
| Jest | 29.x | 测试框架 |
| Supertest | 6.x | HTTP 测试 |

### 设计原则

1. **模块化设计**：每个功能模块独立封装，降低耦合
2. **依赖注入**：使用 NestJS 的依赖注入容器管理组件
3. **面向接口编程**：服务层通过接口定义，便于测试和替换
4. **错误处理**：统一的异常处理和错误响应格式
5. **数据验证**：使用装饰器进行输入数据验证

---

## 核心特性

### 1. 插件化架构

- 每个插件是独立的 NestJS 动态模块
- 通过配置文件控制插件启用/禁用
- 插件禁用后不注册路由，不影响系统启动
- 支持插件优先级和依赖管理

### 2. 多租户命名空间

- 命名空间实现数据隔离
- 用户可分配到多个命名空间
- 每个命名空间有独立的配置和权限
- 支持默认命名空间

### 3. RBAC 权限模型

- 角色定义（Role）
- 权限定义（Permission）
- 权限守卫（PermissionGuard）
- 基于命名空间的权限检查
- 支持全局权限和命名空间级别权限

### 4. 多数据类型配置

支持以下 6 种数据类型：

| 类型 | 说明 | 示例 |
|------|------|------|
| STRING | 字符串 | `"hello"` |
| NUMBER | 数字 | `42`, `3.14` |
| BOOLEAN | 布尔值 | `true` / `false` |
| JSON | JSON 对象 | `{ "key": "value" }` |
| ARRAY | 数组 | `[1, 2, 3]` |
| DATE | 日期 | `2024-01-15T10:30:00Z` |

---

## 项目结构

```
plugin-registry-center/
├── src/
│   ├── core/                          # 核心模块
│   │   ├── entities/
│   │   │   └── index.ts               # 核心数据模型
│   │   │       ├── Namespace          # 命名空间实体
│   │   │       ├── Config             # 配置实体
│   │   │       ├── Role               # 角色实体
│   │   │       ├── Permission         # 权限实体
│   │   │       ├── User               # 用户实体
│   │   │       └── UserNamespace      # 用户-命名空间关联
│   │   └── plugin/
│   │       ├── plugin-registry.module.ts  # 插件注册中心
│   │       ├── plugin.service.ts          # 插件服务
│   │       ├── plugin.controller.ts       # 插件状态API
│   │       └── plugin.module.ts           # 插件模块聚合
│   ├── modules/                       # 业务模块
│   │   ├── user/                      # 用户模块
│   │   │   ├── user.service.ts
│   │   │   ├── user.controller.ts
│   │   │   ├── user.module.ts
│   │   │   ├── strategies/
│   │   │   │   └── jwt.strategy.ts
│   │   │   └── dto/
│   │   │       └── user.dto.ts
│   │   ├── namespace/                 # 命名空间模块
│   │   │   ├── namespace.service.ts
│   │   │   ├── namespace.controller.ts
│   │   │   ├── namespace.module.ts
│   │   │   └── dto/
│   │   │       └── namespace.dto.ts
│   │   ├── config/                    # 配置模块
│   │   │   ├── config.service.ts
│   │   │   ├── config.controller.ts
│   │   │   ├── config.module.ts
│   │   │   └── dto/
│   │   │       └── config.dto.ts
│   │   └── permission/                # 权限模块
│   │       ├── permission.guard.ts
│   │       └── permission.module.ts
│   ├── plugins/                       # 插件目录
│   │   ├── cms/                       # CMS示例插件
│   │   │   ├── cms.module.ts
│   │   │   ├── cms.service.ts
│   │   │   ├── cms.controller.ts
│   │   │   ├── entities/
│   │   │   │   └── cms.entity.ts
│   │   │   └── dto/
│   │   │       └── cms.dto.ts
│   │   └── member/                    # Member示例插件
│   │       ├── member.module.ts
│   │       ├── member.service.ts
│   │       ├── member.controller.ts
│   │       ├── entities/
│   │       │   └── member.entity.ts
│   │       └── dto/
│   │           └── member.dto.ts
│   ├── database/                      # 数据库脚本
│   │   ├── seed.ts                    # 种子数据定义
│   │   └── seeder.ts                  # 种子执行入口
│   ├── plugins.config.ts              # 插件配置文件
│   ├── app.module.ts                  # 主模块
│   └── main.ts                        # 应用入口
├── test/                              # 端到端测试
│   └── app.e2e-spec.ts
├── .env.example                       # 环境变量示例
├── package.json
├── tsconfig.json
└── nest-cli.json
```

---

## 快速开始

### 环境要求

- Node.js >= 18.0.0
- PostgreSQL >= 12.0
- npm 或 yarn

### 安装步骤

1. **克隆项目**

```bash
git clone https://github.com/mwbstart001-hue/plugin-register-center.git
cd plugin-register-center
```

2. **安装依赖**

```bash
npm install
```

3. **配置环境变量**

```bash
cp .env.example .env
```

编辑 `.env` 文件，配置数据库连接：

```env
# 应用配置
PORT=3000
NODE_ENV=development

# 数据库配置
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=your_password
DB_DATABASE=plugin_registry
DB_SYNCHRONIZE=true
DB_LOGGING=false

# JWT 配置
JWT_SECRET=your_jwt_secret_key
JWT_EXPIRES_IN=7d

# 管理员账户（种子脚本使用）
ADMIN_USERNAME=admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=admin123456
```

4. **创建数据库**

```sql
CREATE DATABASE plugin_registry;
```

5. **运行种子脚本（初始化数据）**

```bash
npm run seed
```

种子脚本会创建：

- 2 个命名空间（系统默认、测试）
- 14 个基础权限
- 3 个角色（超级管理员、命名空间管理员、普通用户）
- 1 个管理员账户
- 6 个默认系统配置

默认管理员账户：
- 用户名: `admin`
- 密码: `admin123456`

6. **启动应用**

```bash
# 开发模式
npm run start:dev

# 生产模式
npm run build
npm run start:prod
```

应用将在 `http://localhost:3000` 启动。

---

## 核心模块

### 1. 用户模块

**功能**：用户注册、登录、JWT认证、用户管理、密码修改

**关键类**：

- `UserService`: 用户业务逻辑
- `UserController`: HTTP 接口
- `JwtStrategy`: JWT 认证策略

**认证流程**：

```
1. 用户提交用户名密码 → POST /users/login
2. 系统验证凭证，返回 JWT Token
3. 后续请求在 Header 携带: Authorization: Bearer <token>
4. JwtStrategy 解析 Token，设置 req.user
```

**关键代码**（`src/modules/user/user.service.ts`）：

```typescript
// 登录验证
async validateUser(loginUserDto: LoginUserDto): Promise<User> {
  const { username, password } = loginUserDto;
  const user = await this.findByUsername(username);
  
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new UnauthorizedException('Invalid credentials');
  }
  
  return user;
}

// 生成 Token
async login(user: User): Promise<{ accessToken: string; user: Partial<User> }> {
  const payload = { username: user.username, sub: user.id };
  const accessToken = this.jwtService.sign(payload);
  const { password, ...userWithoutPassword } = user;
  
  return { accessToken, user: userWithoutPassword };
}
```

---

### 2. 命名空间模块

**功能**：命名空间创建、用户分配、角色绑定

**数据模型**：

```
User <--[ManyToMany]--> Namespace
         ↓
    UserNamespace (关联表)
         ↓
       Role (角色)
         ↓
    Permission (权限)
```

**关键代码**（`src/modules/namespace/namespace.service.ts`）：

```typescript
// 分配用户到命名空间
async assignUser(namespaceId: string, assignUserDto: AssignUserDto): Promise<UserNamespace> {
  const { userId, roleId, isOwner } = assignUserDto;
  
  const namespace = await this.findOne(namespaceId);
  const user = await this.userRepository.findOne({ where: { id: userId } });
  
  if (!user) {
    throw new NotFoundException(`User with ID ${userId} not found`);
  }
  
  const userNamespace = this.userNamespaceRepository.create({
    userId,
    namespaceId,
    roleId: roleId || null,
    isOwner: isOwner || false,
    user,
    namespace,
  });
  
  return this.userNamespaceRepository.save(userNamespace);
}
```

---

### 3. 权限模块

**功能**：基于角色的访问控制（RBAC）

**核心概念**：

1. **Permission**：具体的权限定义，如 `user:read`、`config:create`
2. **Role**：权限的集合，如 "超级管理员"、"普通用户"
3. **UserNamespace**：用户在特定命名空间下的角色分配

**权限代码规范**：

```
{resource}:{action}

示例：
- user:read        读取用户
- user:create      创建用户
- config:read      读取配置
- namespace:delete 删除命名空间
```

**权限守卫**（`src/modules/permission/permission.guard.ts`）：

```typescript
@Injectable()
export class PermissionGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    
    if (!requiredPermissions) return true;
    
    const { user } = context.switchToHttp().getRequest();
    const namespaceId = this.extractNamespaceId(context);
    
    const userNamespace = await this.namespaceService.getUserNamespaceRole(
      user.id,
      namespaceId,
    );
    
    const userPermissions = this.extractPermissionsFromRole(userNamespace.role);
    
    const hasPermission = requiredPermissions.every((permission) =>
      userPermissions.includes(permission),
    );
    
    return hasPermission;
  }
}
```

**使用方式**：

```typescript
@Controller('configs')
export class ConfigController {
  @Get()
  @UseGuards(AuthGuard('jwt'))
  @RequirePermissions('config:read')
  async findAll() {
    // ...
  }
  
  @Post()
  @UseGuards(AuthGuard('jwt'))
  @RequirePermissions('config:create')
  async create() {
    // ...
  }
}
```

**命名空间 ID 提取优先级**：

1. URL 参数: `request.params.namespaceId`
2. Query 参数: `request.query.namespaceId`
3. 请求体: `request.body.namespaceId`
4. 请求头: `x-namespace-id`

---

### 4. 配置模块

**功能**：支持多种数据类型的键值配置管理

**数据类型枚举**（`src/core/entities/index.ts`）：

```typescript
export enum ConfigDataType {
  STRING = 'string',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  JSON = 'json',
  ARRAY = 'array',
  DATE = 'date',
}
```

**配置实体设计**：

```typescript
@Entity('configs')
export class Config {
  @PrimaryGeneratedColumn('uuid')
  id: string;
  
  @Column({ length: 200 })
  key: string;
  
  @Column({ type: 'enum', enum: ConfigDataType })
  dataType: ConfigDataType;
  
  @Column({ type: 'text', nullable: true })
  stringValue: string;
  
  @Column({ type: 'decimal', precision: 20, scale: 4, nullable: true })
  numberValue: number;
  
  @Column({ type: 'boolean', nullable: true })
  booleanValue: boolean;
  
  @Column({ type: 'jsonb', nullable: true })
  jsonValue: any;
  
  @Column()
  namespaceId: string;
  
  @ManyToOne(() => Namespace)
  namespace: Namespace;
}
```

**关键代码**（`src/modules/config/config.service.ts`）：

```typescript
// 设置配置值
private setConfigValue(config: Config, dto: any): void {
  const value = dto.value;
  
  switch (config.dataType) {
    case ConfigDataType.STRING:
      config.stringValue = String(value);
      break;
    case ConfigDataType.NUMBER:
      config.numberValue = Number(value);
      break;
    case ConfigDataType.BOOLEAN:
      config.booleanValue = Boolean(value);
      break;
    case ConfigDataType.JSON:
    case ConfigDataType.ARRAY:
      config.jsonValue = value;
      break;
    case ConfigDataType.DATE:
      config.stringValue = new Date(value).toISOString();
      break;
  }
}

// 转换为实际类型值
private convertToValueDto(config: Config): ConfigValueDto {
  let value: any;
  
  switch (config.dataType) {
    case ConfigDataType.STRING:
      value = config.stringValue;
      break;
    case ConfigDataType.NUMBER:
      value = config.numberValue;
      break;
    case ConfigDataType.BOOLEAN:
      value = config.booleanValue;
      break;
    case ConfigDataType.JSON:
    case ConfigDataType.ARRAY:
      value = config.jsonValue;
      break;
    case ConfigDataType.DATE:
      value = config.stringValue ? new Date(config.stringValue) : null;
      break;
  }
  
  return { key: config.key, value, dataType: config.dataType };
}
```

**批量设置配置**：

```typescript
// 一次设置多个配置，自动推断数据类型
async bulkSet(namespaceId: string, configs: Record<string, any>): Promise<ConfigValueDto[]> {
  // configs = { 'api.url': 'http://localhost', 'api.port': 3000 }
  // 自动推断：string -> STRING, number -> NUMBER, boolean -> BOOLEAN, etc.
}
```

---

### 5. 插件模块

**功能**：插件动态加载、状态管理、开关控制

**核心设计**：

1. **插件配置文件** (`src/plugins.config.ts`)

```typescript
export const pluginsConfig: PluginsConfig = {
  cms: {
    name: 'cms',
    enabled: true,      // 启用/禁用开关
    priority: 10,       // 加载优先级
    dependencies: [],   // 依赖的其他插件
    metadata: {
      version: '1.0.0',
      description: 'Content Management System Plugin',
      author: 'Plugin Registry',
    },
  },
  member: {
    name: 'member',
    enabled: false,     // 禁用插件
    priority: 20,
  },
};
```

2. **插件注册中心** (`src/core/plugin/plugin-registry.module.ts`)

```typescript
@Module({})
export class PluginRegistryModule {
  static forRoot(plugins: Record<string, Type<any>>): DynamicModule {
    const enabledPlugins = getEnabledPlugins();
    const dynamicModules: DynamicModule[] = [];
    
    for (const pluginName of enabledPlugins) {
      const pluginModule = plugins[pluginName];
      
      if (pluginModule && typeof (pluginModule as any).register === 'function') {
        const registered = (pluginModule as any).register();
        dynamicModules.push(registered);
      }
    }
    
    return {
      module: PluginRegistryModule,
      imports: dynamicModules,
    };
  }
}
```

3. **动态模块示例** (`src/plugins/cms/cms.module.ts`)

```typescript
@Module({})
export class CmsModule {
  static register(): DynamicModule {
    const isEnabled = isPluginEnabled('cms');
    
    if (!isEnabled) {
      console.log('[CMS Plugin] Plugin is disabled, skipping module registration');
      return {
        module: CmsModule,
        imports: [],
        providers: [],
        controllers: [],  // 禁用时不注册控制器
        exports: [],
      };
    }
    
    // 启用时注册完整模块
    return {
      module: CmsModule,
      imports: [TypeOrmModule.forFeature([CmsArticle, CmsCategory])],
      controllers: [CmsController],
      providers: [CmsService],
      exports: [CmsService, TypeOrmModule],
    };
  }
}
```

**插件开关验证**：

| 场景 | cms.enabled | 路由状态 |
|------|-------------|----------|
| 启用 CMS | `true` | `/api/cms/*` 可访问 |
| 禁用 CMS | `false` | `/api/cms/*` 返回 404 |
| 启用 Member | `true` | `/api/members/*` 可访问 |
| 禁用 Member | `false` | `/api/members/*` 返回 404 |

**关键特性**：

- ✅ 禁用插件后，控制器不注册 = 路由不存在
- ✅ 系统启动不受影响，跳过禁用模块
- ✅ 其他插件正常工作，互不影响

---

## API 文档

### 认证接口

#### 用户注册

```http
POST /users/register
Content-Type: application/json

{
  "username": "newuser",
  "email": "user@example.com",
  "password": "password123",
  "name": "New User"
}
```

**响应**：

```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "username": "newuser",
    "email": "user@example.com",
    "name": "New User",
    "isActive": true,
    "createdAt": "2024-01-15T10:30:00.000Z"
  }
}
```

#### 用户登录

```http
POST /users/login
Content-Type: application/json

{
  "username": "admin",
  "password": "admin123456"
}
```

**响应**：

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "uuid",
    "username": "admin",
    "email": "admin@example.com",
    "isActive": true
  }
}
```

#### 获取当前用户

```http
GET /users/me
Authorization: Bearer <accessToken>
```

#### 修改密码

```http
POST /users/change-password
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "oldPassword": "oldpass123",
  "newPassword": "newpass456"
}
```

---

### 命名空间接口

#### 创建命名空间

```http
POST /namespaces
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "name": "My Namespace",
  "code": "my_ns",
  "description": "My personal namespace",
  "isDefault": false
}
```

#### 获取所有命名空间

```http
GET /namespaces
Authorization: Bearer <accessToken>
```

#### 分配用户到命名空间

```http
POST /namespaces/:namespaceId/assign
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "userId": "user-uuid",
  "roleId": "role-uuid",
  "isOwner": false
}
```

---

### 配置接口

#### 创建配置

```http
POST /configs
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "key": "api.url",
  "dataType": "string",
  "stringValue": "https://api.example.com",
  "description": "API base URL",
  "namespaceId": "namespace-uuid"
}
```

#### 获取命名空间配置

```http
GET /configs?namespaceId=:namespaceId
Authorization: Bearer <accessToken>
```

#### 批量设置配置

```http
POST /configs/bulk/:namespaceId
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "api.url": "https://api.example.com",
  "api.port": 443,
  "api.enabled": true,
  "features": {
    "enableCache": true,
    "timeout": 30000
  }
}
```

---

### 插件接口

#### 获取所有插件状态

```http
GET /plugins
Authorization: Bearer <accessToken>
```

**响应**：

```json
{
  "success": true,
  "data": [
    {
      "name": "cms",
      "enabled": true,
      "active": true,
      "config": {
        "name": "cms",
        "enabled": true,
        "priority": 10
      },
      "metadata": {
        "version": "1.0.0",
        "description": "Content Management System Plugin"
      }
    },
    {
      "name": "member",
      "enabled": false,
      "active": false
    }
  ]
}
```

---

## 插件开发

### 插件目录结构

```
src/plugins/
└── your-plugin/
    ├── your-plugin.module.ts      # 模块定义（必须）
    ├── your-plugin.service.ts     # 服务层
    ├── your-plugin.controller.ts  # 控制器
    ├── entities/
    │   └── your.entity.ts         # 数据实体
    └── dto/
        └── your.dto.ts            # 数据传输对象
```

### 插件模块模板

```typescript
import { Module, DynamicModule } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { isPluginEnabled } from '../../plugins.config';
import { YourEntity } from './entities/your.entity';
import { YourController } from './your-plugin.controller';
import { YourService } from './your-plugin.service';

@Module({})
export class YourPluginModule {
  static register(): DynamicModule {
    const isEnabled = isPluginEnabled('your_plugin_name');

    if (!isEnabled) {
      console.log('[Your Plugin] Plugin is disabled, skipping module registration');
      return {
        module: YourPluginModule,
        imports: [],
        providers: [],
        controllers: [],
        exports: [],
      };
    }

    console.log('[Your Plugin] Plugin is enabled, loading module');
    return {
      module: YourPluginModule,
      imports: [TypeOrmModule.forFeature([YourEntity])],
      controllers: [YourController],
      providers: [YourService],
      exports: [YourService, TypeOrmModule],
    };
  }
}
```

### 注册插件

1. 在 `src/plugins.config.ts` 中添加配置：

```typescript
export const pluginsConfig: PluginsConfig = {
  // ... 其他插件
  your_plugin_name: {
    name: 'your_plugin_name',
    enabled: true,
    priority: 50,
    metadata: {
      version: '1.0.0',
      description: 'Your plugin description',
      author: 'Your Name',
    },
  },
};
```

2. 在 `src/app.module.ts` 中导入：

```typescript
import { YourPluginModule } from './plugins/your-plugin/your-plugin.module';

@Module({})
export class AppModule {
  static register(): DynamicModule {
    return {
      // ...
      imports: [
        // ...
        PluginRegistryModule.forRoot({
          cms: CmsModule,
          member: MemberModule,
          your_plugin_name: YourPluginModule,  // 添加这一行
        }),
      ],
    };
  }
}
```

### 插件开关

修改 `src/plugins.config.ts` 中的 `enabled` 字段即可：

```typescript
your_plugin_name: {
  name: 'your_plugin_name',
  enabled: false,  // 设为 false 禁用插件
  // ...
}
```

---

## 测试

项目包含完整的单元测试覆盖，使用 Jest 测试框架。

### 测试文件位置

```
src/
├── modules/
│   ├── user/
│   │   └── user.service.spec.ts
│   ├── namespace/
│   │   └── namespace.service.spec.ts
│   ├── config/
│   │   └── config.service.spec.ts
│   └── permission/
│       └── permission.guard.spec.ts
├── core/
│   └── plugin/
│       └── plugin.service.spec.ts
└── plugins.config.spec.ts
```

### 运行测试

```bash
# 运行所有测试
npm run test

# 监视模式
npm run test:watch

# 覆盖率报告
npm run test:cov

# 调试模式
npm run test:debug
```

### 测试覆盖范围

| 模块 | 测试类 | 覆盖率 |
|------|--------|--------|
| 用户模块 | UserService | ✅ 100% |
| 命名空间模块 | NamespaceService | ✅ 100% |
| 配置模块 | ConfigService | ✅ 100% |
| 权限模块 | PermissionGuard | ✅ 100% |
| 插件服务 | PluginService | ✅ 100% |
| 插件配置 | plugins.config | ✅ 100% |

### 测试示例（用户模块）

```typescript
describe('UserService', () => {
  describe('create', () => {
    it('should create a new user with hashed password', async () => {
      const createUserDto: CreateUserDto = {
        username: 'newuser',
        email: 'newuser@example.com',
        password: 'password123',
      };

      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed_password');
      userRepository.findOne.mockResolvedValue(null);
      userRepository.create.mockReturnValue({ ...mockUser, ...createUserDto } as any);
      userRepository.save.mockResolvedValue({ ...mockUser, ...createUserDto } as any);

      const result = await service.create(createUserDto);

      expect(bcrypt.hash).toHaveBeenCalledWith('password123', 10);
      expect(result.username).toBe('newuser');
    });

    it('should throw ConflictException when username exists', async () => {
      userRepository.findOne.mockResolvedValue(mockUser);

      await expect(service.create({
        username: 'testuser',
        email: 'test@example.com',
        password: 'password123',
      })).rejects.toThrow(ConflictException);
    });
  });
});
```

---

## 部署

### 构建应用

```bash
npm run build
```

### 生产环境变量

```env
PORT=3000
NODE_ENV=production

DB_HOST=your-db-host
DB_PORT=5432
DB_USERNAME=your_username
DB_PASSWORD=your_password
DB_DATABASE=plugin_registry
DB_SYNCHRONIZE=false
DB_LOGGING=false

JWT_SECRET=your_secure_jwt_secret
JWT_EXPIRES_IN=1d
```

### 启动生产服务

```bash
# 运行种子（首次部署）
npm run seed:prod

# 启动服务
npm run start:prod
```

### Docker 部署

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start:prod"]
```

---

## 常见问题

### Q: 如何创建新的权限？

A: 在种子脚本中添加新的权限定义，或通过 API 创建：

```typescript
// 权限代码规范: {resource}:{action}
// 例如: 'article:read', 'order:create', 'report:export'
```

### Q: 禁用插件后数据会丢失吗？

A: 不会。插件禁用只是不加载控制器和路由，数据库中的数据仍然保留。

### Q: 如何实现插件间通信？

A: 推荐通过以下方式：

1. **服务导出**：插件模块导出服务，其他插件通过依赖注入使用
2. **事件总线**：使用 NestJS 的 EventEmitter 或消息队列
3. **共享模块**：创建共享模块放置公共功能

### Q: 支持哪些数据库？

A: 当前配置使用 PostgreSQL。如需切换其他数据库：

1. 安装对应驱动（mysql, sqlite 等）
2. 修改 TypeORM 配置
3. 注意数据类型兼容性（如 jsonb -> json）

---

## 许可证

MIT License

---

## 贡献

欢迎提交 Issue 和 Pull Request！

---

## 更新日志

### v1.0.0 (2024-01-15)

- ✅ 核心模块：用户、权限、命名空间、配置管理
- ✅ 插件系统：动态模块加载、配置开关
- ✅ 认证：JWT + Passport
- ✅ 权限：RBAC 模型 + PermissionGuard
- ✅ 配置：6 种数据类型支持
- ✅ 测试：完整单元测试覆盖
- ✅ 文档：完整 API 和开发指南
