# WebSocket 双标识符订阅改造文档

## 一、改造背景

### 1.1 需求概述

在原有的 `v4-check-qianshi` 分支中，WebSocket 订阅功能仅支持使用 `pluginId` (UUID 格式) 作为订阅标识。为了实现新旧客户端兼容，需要增加对 `pluginName` (字符串格式) 的支持。

### 1.2 核心要求

1. **优先识别 UUID 格式**：客户端传入的标识符，优先判断是否为 UUID 格式
2. **非 UUID 视为 pluginName**：若非 UUID 格式，则视为插件名称，需查询数据库映射到 `pluginId`
3. **结果标识类型**：订阅结果中明确标识使用的是哪种方式（`uuid` 或 `name`）
4. **保持严格模式**：任一无效标识符（UUID 无效且 pluginName 不存在），整个请求返回 `INVALID_PAYLOAD` 错误
5. **新旧客户端兼容**：不改变当前功能，不影响现有系统

---

## 二、改造方案

### 2.1 架构设计

```
┌─────────────────────────────────────────────────────────────────┐
│                        客户端请求                                  │
│  { pluginNames: [ "550e8400-...", "cms", "member", ... ] }     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│              PluginNotificationGateway                           │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  1. 基础校验：非空、非数组、空字符串                       │    │
│  └─────────────────────────────────────────────────────────┘    │
                              │
                              ▼
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  2. PluginIdentifierResolverService 解析                 │    │
│  │     - 遍历所有标识符                                      │    │
│  │     - UUID 格式：直接校验有效性                           │    │
│  │     - 非 UUID：查询数据库 pluginName → pluginId          │    │
│  └─────────────────────────────────────────────────────────┘    │
                              │
                    ┌─────────┴─────────┐
                    ▼                   ▼
│  ┌───────────────────┐   ┌──────────────────────────────┐   │
│  │  全部有效          │   │  存在无效标识符              │   │
│  │                   │   │                               │   │
│  │  - 执行订阅        │   │  - 返回 INVALID_PAYLOAD      │   │
│  │  - 返回结果        │   │  - 不执行任何订阅            │   │
│  │    (含 identifierType)│ │                              │   │
│  └───────────────────┘   └──────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 核心改动清单

| 序号 | 文件路径 | 改动类型 | 改动内容 |
|------|----------|----------|----------|
| 1 | `src/modules/websocket/types/websocket.types.ts` | 修改 | 新增枚举、修改接口 |
| 2 | `src/modules/websocket/services/plugin-identifier-resolver.service.ts` | 新增 | 标识符解析服务 |
| 3 | `src/modules/websocket/websocket.module.ts` | 修改 | 注册新服务 |
| 4 | `src/modules/websocket/gateways/plugin-notification.gateway.ts` | 修改 | 订阅/取消订阅逻辑 |
| 5 | `src/modules/websocket/gateways/plugin-notification.gateway.spec.ts` | 修改 | 测试用例 |

---

## 三、详细实现

### 3.1 类型定义改动

#### 新增枚举 `SubscriptionIdentifierType`

```typescript
export enum SubscriptionIdentifierType {
  UUID = 'uuid',
  NAME = 'name',
}
```

#### 修改 `SubscribeResult` 和 `UnsubscribeResult` 接口

```typescript
export interface SubscribeResult {
  success: boolean;
  pluginId: string;           // 最终使用的 pluginId (UUID)
  identifierType: SubscriptionIdentifierType;  // 'uuid' 或 'name'
  identifier: string;         // 客户端传入的原始标识符
  message?: string;
}
```

### 3.2 新增 `PluginIdentifierResolverService`

#### 功能说明

该服务负责：
1. **类型检测**：判断标识符是 UUID 还是 pluginName
2. **批量解析**：支持一次性解析多个标识符
3. **数据库查询**：pluginName 方式需查询数据库获取 pluginId

#### 核心方法

```typescript
interface ResolvedIdentifier {
  identifier: string;           // 原始标识符
  identifierType: SubscriptionIdentifierType;
  pluginId: string;             // 解析后的 pluginId
  pluginName: string;
  isValid: boolean;             // 是否有效
}

class PluginIdentifierResolverService {
  // 解析单个标识符
  async resolve(identifier: string): Promise<ResolvedIdentifier>;
  
  // 批量解析（返回有效/无效分组）
  async resolveAll(identifiers: string[]): Promise<{
    resolved: ResolvedIdentifier[];
    invalid: ResolvedIdentifier[];
    allValid: boolean;
  }>;
  
  // 工具方法：pluginName → pluginId
  async pluginNameToId(pluginName: string): Promise<string | null>;
  
  // 工具方法：pluginId → pluginName
  async pluginIdToName(pluginId: string): Promise<string | null>;
}
```

#### 解析逻辑

```
标识符 → 去除空白字符
    │
    ▼
是否为有效 UUID？ ──是──► 查询数据库确认插件存在
    │                         │
    │                         ▼
    │                    存在？ ──是──► { type: 'uuid', isValid: true }
    │                         │
    │                         ▼
    │                        否 ──► { type: 'uuid', isValid: false }
    │
    ▼
    否
    │
    ▼
视为 pluginName ──► 查询数据库 ──► 存在？ ──是──► { type: 'name', isValid: true }
                                      │
                                      ▼
                                     否 ──► { type: 'name', isValid: false }
```

### 3.3 Gateway 逻辑改动

#### 方法签名变更

```typescript
// 之前
handleSubscribe(client, payload): WebSocketMessage<...>

// 之后（改为 async）
async handleSubscribe(client, payload): Promise<WebSocketMessage<...>>
```

#### 执行流程

```
1. 基础校验
   ├── pluginNames 为 null/undefined → INVALID_PAYLOAD
   ├── pluginNames 非数组 → INVALID_PAYLOAD
   ├── pluginNames 为空数组 → INVALID_PAYLOAD
   ├── 任一元素非字符串 → INVALID_PAYLOAD
   └── 任一元素为空/全空白 → INVALID_PAYLOAD

2. 标识符解析
   └── 调用 identifierResolver.resolveAll(pluginNames)

3. 有效性检查
   ├── allValid === false → INVALID_PAYLOAD（严格模式）
   └── allValid === true → 继续执行

4. 执行订阅/取消订阅
   └── 使用解析后的 pluginId 操作订阅管理器

5. 返回结果
   └── 每条结果包含：
       ├── success: true
       ├── pluginId: 解析后的 UUID
       ├── identifierType: 'uuid' | 'name'
       ├── identifier: 原始标识符
       └── message: 状态说明
```

#### 严格模式说明

**核心原则**：全有或全无（All-or-nothing）

- 请求中任一标识符无效，整个请求失败
- 返回 `ERROR` 事件，`code: 'INVALID_PAYLOAD'`
- 有效标识符也不会被订阅（原子性）

#### 幂等性处理

订阅操作是幂等的：
- 首次订阅：`success: true`, `message: 'Subscribed successfully'`
- 再次订阅同一插件：`success: true`, `message: 'Already subscribed'`

> 注意：`success` 始终为 `true`，仅通过 `message` 区分是否为新增订阅。

### 3.4 模块注册改动

```typescript
// websocket.module.ts
@Module({
  imports: [
    // ... 其他 imports
    TypeOrmModule.forFeature([Plugin]),  // 新增：Plugin 实体
  ],
  providers: [
    // ... 其他 providers
    PluginIdentifierResolverService,  // 新增
  ],
  exports: [
    // ... 其他 exports
    PluginIdentifierResolverService,  // 新增
  ],
})
export class WebSocketModule {}
```

---

## 四、测试场景覆盖

### 4.1 单元测试覆盖

| 测试分类 | 测试用例 | 预期结果 |
|----------|----------|----------|
| 基础校验 | null/undefined | INVALID_PAYLOAD |
| 基础校验 | 非数组 | INVALID_PAYLOAD |
| 基础校验 | 空数组 | INVALID_PAYLOAD |
| 基础校验 | 非字符串元素 | INVALID_PAYLOAD |
| 基础校验 | 空字符串/全空白 | INVALID_PAYLOAD |
| UUID 订阅 | 有效 UUID 订阅 | SUBSCRIBED, identifierType='uuid' |
| UUID 订阅 | 无效 UUID | INVALID_PAYLOAD |
| UUID 订阅 | 格式正确但不存在的 UUID | INVALID_PAYLOAD |
| pluginName 订阅 | 有效 pluginName | SUBSCRIBED, identifierType='name' |
| pluginName 订阅 | 不存在的 pluginName | INVALID_PAYLOAD |
| 混合订阅 | 有效 UUID + 有效 pluginName | 全部成功，各自标识类型 |
| 混合订阅 | 有效 + 无效 | INVALID_PAYLOAD，全部不订阅 |
| 幂等性 | 同一插件多次订阅 | success=true，message 不同 |
| 统一路由 | 用不同标识符订阅同一插件 | 内部使用同一 pluginId |
| JWT 集成 | 认证 + UUID 订阅 | 正常流程 |
| JWT 集成 | 认证 + pluginName 订阅 | 正常流程 |

### 4.2 UUID 格式校验测试

```typescript
// 有效 UUID（版本 1-5，variant 10xx）
expect(isValidUUID('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
expect(isValidUUID('550E8400-E29B-41D4-A716-446655440000')).toBe(true);  // 大小写不敏感

// 无效 UUID
expect(isValidUUID('not-a-uuid')).toBe(false);
expect(isValidUUID('cms')).toBe(false);
expect(isValidUUID('')).toBe(false);
expect(isValidUUID(null)).toBe(false);

// UUID 版本校验（版本号：第 13 位字符）
expect(isValidUUID('550e8400-e29b-11d4-a716-446655440000')).toBe(true);  // v1
expect(isValidUUID('550e8400-e29b-41d4-a716-446655440000')).toBe(true);  // v4
expect(isValidUUID('550e8400-e29b-51d4-a716-446655440000')).toBe(true);  // v5

// UUID variant 校验（variant：第 17 位字符，必须是 8/9/a/b）
expect(isValidUUID('550e8400-e29b-41d4-0716-446655440000')).toBe(false);  // invalid
expect(isValidUUID('550e8400-e29b-41d4-8716-446655440000')).toBe(true);   // valid
```

### 4.3 测试结果

```
Test Suites: 19 passed, 19 total
Tests:       427 passed, 427 total
Time:        24.274 s
```

---

## 五、API 参考

### 5.1 订阅请求

```typescript
// 客户端请求
interface SubscribePayload {
  pluginNames: string[];  // 支持 UUID 或 pluginName
}

// 示例
{
  "pluginNames": [
    "550e8400-e29b-41d4-a716-446655440000",  // UUID
    "cms",                                          // pluginName
    "member"                                        // pluginName
  ]
}
```

### 5.2 订阅响应

```typescript
// 成功响应
{
  "event": "subscribed",
  "timestamp": "2026-04-30T07:30:00.000Z",
  "data": [
    {
      "success": true,
      "pluginId": "550e8400-e29b-41d4-a716-446655440000",
      "identifierType": "uuid",
      "identifier": "550e8400-e29b-41d4-a716-446655440000",
      "message": "Subscribed successfully"
    },
    {
      "success": true,
      "pluginId": "550e8400-e29b-41d4-a716-446655440001",
      "identifierType": "name",
      "identifier": "cms",
      "message": "Subscribed successfully"
    }
  ]
}

// 错误响应
{
  "event": "error",
  "timestamp": "2026-04-30T07:30:00.000Z",
  "data": {
    "code": "INVALID_PAYLOAD",
    "message": "Invalid plugin identifier(s): 'non-existent'. Must be a valid UUID or existing plugin name.",
    "details": {
      "invalidIdentifiers": ["non-existent"]
    }
  }
}
```

### 5.3 取消订阅

与订阅接口相同，支持两种标识符方式。

---

## 六、兼容性说明

### 6.1 新旧客户端兼容

| 客户端类型 | 订阅方式 | 支持状态 |
|------------|----------|----------|
| 旧客户端 | 使用 pluginName | ✅ 完全支持 |
| 新客户端 | 使用 pluginId (UUID) | ✅ 完全支持 |
| 混合 | 部分用 UUID，部分用名称 | ✅ 完全支持 |

### 6.2 插件改名场景

**问题**：如果插件改名，旧客户端使用旧名称订阅会怎样？

**答案**：旧客户端会订阅失败，返回 `INVALID_PAYLOAD`。

**解决方案**：
- 推荐客户端尽快迁移到使用 UUID 订阅
- 或者考虑实现"别名"机制（本次改造未实现）

### 6.3 内部路由统一

无论使用哪种方式订阅，**内部都使用 pluginId 作为路由 key**：

```
客户端订阅 'cms' (pluginName)
           │
           ▼
    解析为 pluginId: '550e8400-...'
           │
           ▼
    订阅管理器存储: { clientId: Set(['550e8400-...']) }
           │
           ▼
    事件广播: 使用 pluginId 查找订阅者
```

**优势**：
1. 插件改名不影响已订阅客户端（使用 UUID 订阅的客户端）
2. 内部实现统一，便于维护

---

## 七、文件变更清单

### 7.1 新增文件

| 文件路径 | 说明 |
|----------|------|
| `src/modules/websocket/services/plugin-identifier-resolver.service.ts` | 标识符解析服务 |
| `docs/websocket-dual-identifier-subscription.md` | 本文档 |

### 7.2 修改文件

| 文件路径 | 改动说明 |
|----------|----------|
| `src/modules/websocket/types/websocket.types.ts` | 新增枚举、修改接口 |
| `src/modules/websocket/websocket.module.ts` | 注册新服务、添加 TypeOrm 依赖 |
| `src/modules/websocket/gateways/plugin-notification.gateway.ts` | 订阅逻辑改为双标识符支持 |
| `src/modules/websocket/gateways/plugin-notification.gateway.spec.ts` | 新增双标识符测试用例 |

---

## 八、注意事项

### 8.1 性能考虑

- **pluginName 方式需要数据库查询**：每次订阅都可能触发数据库查询
- **建议**：高频订阅场景推荐使用 UUID 方式
- **缓存**：可考虑对 pluginName → pluginId 映射进行缓存（本次改造未实现）

### 8.2 严格模式

- 任一标识符无效，整个请求失败
- 这是有意设计的，目的是让客户端明确知道哪些标识符有问题
- 如果需要宽容模式（部分成功），需额外改造

### 8.3 数据库依赖

- `PluginIdentifierResolverService` 依赖 `TypeOrmModule` 和 `Plugin` 实体
- 确保 WebSocket 模块所在的父模块正确配置了 TypeOrm

---

## 九、测试脚本

### 9.1 运行所有测试

```bash
npm test
```

### 9.2 仅运行 Gateway 测试

```bash
npm test -- --testPathPattern="plugin-notification.gateway.spec.ts"
```

---

## 十、版本历史

| 日期 | 版本 | 说明 |
|------|------|------|
| 2026-04-30 | v1.0 | 初始版本，支持双标识符订阅 |

---

**文档生成时间**：2026-04-30  
**基于分支**：v4-check-qianshi  
**测试状态**：✅ 427 测试用例全部通过
