import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToMany,
  JoinTable,
  ManyToOne,
  OneToMany,
} from 'typeorm';

export enum ConfigDataType {
  STRING = 'string',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  JSON = 'json',
  ARRAY = 'array',
  DATE = 'date',
}

@Entity('namespaces')
export class Namespace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 100 })
  name: string;

  @Column({ unique: true, length: 100 })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isDefault: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Config, (config) => config.namespace)
  configs: Config[];

  @OneToMany(() => UserNamespace, (userNamespace) => userNamespace.namespace)
  userNamespaces: UserNamespace[];
}

@Entity('configs')
export class Config {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  key: string;

  @Column({
    type: 'enum',
    enum: ConfigDataType,
    default: ConfigDataType.STRING,
  })
  dataType: ConfigDataType;

  @Column({ type: 'text', nullable: true })
  stringValue: string;

  @Column({ type: 'decimal', precision: 20, scale: 4, nullable: true })
  numberValue: number;

  @Column({ type: 'boolean', nullable: true })
  booleanValue: boolean;

  @Column({ type: 'jsonb', nullable: true })
  jsonValue: any;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: false })
  isEncrypted: boolean;

  @Column({ default: false })
  isReadOnly: boolean;

  @Column()
  namespaceId: string;

  @ManyToOne(() => Namespace, (namespace) => namespace.configs, { onDelete: 'CASCADE' })
  namespace: Namespace;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('roles')
export class Role {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 50 })
  name: string;

  @Column({ unique: true, length: 100 })
  code: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: false })
  isSystem: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToMany(() => Permission, (permission) => permission.roles, { cascade: true })
  @JoinTable({
    name: 'role_permissions',
    joinColumn: { name: 'role_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'permission_id', referencedColumnName: 'id' },
  })
  permissions: Permission[];

  @OneToMany(() => UserNamespace, (userNamespace) => userNamespace.role)
  userNamespaces: UserNamespace[];
}

@Entity('permissions')
export class Permission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 100 })
  name: string;

  @Column({ unique: true, length: 200 })
  code: string;

  @Column({ length: 100, nullable: true })
  resource: string;

  @Column({ length: 50, nullable: true })
  action: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100, nullable: true })
  parentId: string;

  @Column({ default: 0 })
  sortOrder: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @ManyToMany(() => Role, (role) => role.permissions)
  roles: Role[];
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 100 })
  username: string;

  @Column({ unique: true, length: 255 })
  email: string;

  @Column({ length: 255, select: false })
  password: string;

  @Column({ length: 100, nullable: true })
  name: string;

  @Column({ length: 20, nullable: true })
  phone: string;

  @Column({ type: 'text', nullable: true })
  avatar: string;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: false })
  isVerified: boolean;

  @Column({ nullable: true })
  lastLoginAt: Date;

  @Column({ length: 50, nullable: true })
  lastLoginIp: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => UserNamespace, (userNamespace) => userNamespace.user)
  userNamespaces: UserNamespace[];
}

@Entity('user_namespaces')
export class UserNamespace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column()
  namespaceId: string;

  @Column({ nullable: true })
  roleId: string;

  @Column({ default: false })
  isOwner: boolean;

  @Column({ default: true })
  isActive: boolean;

  @ManyToOne(() => User, (user) => user.userNamespaces, { onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => Namespace, (namespace) => namespace.userNamespaces, { onDelete: 'CASCADE' })
  namespace: Namespace;

  @ManyToOne(() => Role, (role) => role.userNamespaces)
  role: Role;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('plugins')
export class Plugin {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 100 })
  name: string;

  @Column({ default: true })
  enabled: boolean;

  @Column({ type: 'int', default: 999 })
  priority: number;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: string[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    version?: string;
    description?: string;
    author?: string;
    [key: string]: any;
  };

  @Column({ length: 50, nullable: true })
  latestVersion: string;

  @Column({ default: false })
  isDeleted: boolean;

  @OneToMany(() => PluginVersion, (version) => version.plugin)
  versions: PluginVersion[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('plugin_versions')
export class PluginVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  version: string;

  @Column({ type: 'jsonb' })
  content: {
    name: string;
    enabled: boolean;
    priority?: number;
    dependencies?: string[];
    metadata?: {
      version?: string;
      description?: string;
      author?: string;
      [key: string]: any;
    };
  };

  @Column({ type: 'text', nullable: true })
  changelog: string;

  @Column({ default: false })
  isLatest: boolean;

  @Column()
  pluginId: string;

  @ManyToOne(() => Plugin, (plugin) => plugin.versions, { onDelete: 'CASCADE' })
  plugin: Plugin;

  @Column({ type: 'uuid', nullable: true })
  createdBy: string;

  @CreateDateColumn()
  publishedAt: Date;
}
