import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Namespace, User, Role, UserNamespace } from '../../core/entities';
import { CreateNamespaceDto, UpdateNamespaceDto, AssignUserDto } from './dto/namespace.dto';

@Injectable()
export class NamespaceService {
  constructor(
    @InjectRepository(Namespace)
    private readonly namespaceRepository: Repository<Namespace>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(UserNamespace)
    private readonly userNamespaceRepository: Repository<UserNamespace>,
  ) {}

  async create(createNamespaceDto: CreateNamespaceDto): Promise<Namespace> {
    const { code, isDefault } = createNamespaceDto;

    const existingNamespace = await this.namespaceRepository.findOne({
      where: { code },
    });

    if (existingNamespace) {
      throw new ConflictException(`Namespace with code "${code}" already exists`);
    }

    if (isDefault) {
      await this.namespaceRepository.update({ isDefault: true }, { isDefault: false });
    }

    const namespace = this.namespaceRepository.create(createNamespaceDto);
    return this.namespaceRepository.save(namespace);
  }

  async findAll(): Promise<Namespace[]> {
    return this.namespaceRepository.find({
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Namespace> {
    const namespace = await this.namespaceRepository.findOne({
      where: { id },
    });

    if (!namespace) {
      throw new NotFoundException(`Namespace with ID ${id} not found`);
    }

    return namespace;
  }

  async findByCode(code: string): Promise<Namespace> {
    const namespace = await this.namespaceRepository.findOne({
      where: { code },
    });

    if (!namespace) {
      throw new NotFoundException(`Namespace with code "${code}" not found`);
    }

    return namespace;
  }

  async getDefaultNamespace(): Promise<Namespace> {
    const namespace = await this.namespaceRepository.findOne({
      where: { isDefault: true },
    });

    if (!namespace) {
      const firstNamespace = await this.namespaceRepository.findOne({
        order: { createdAt: 'ASC' },
      });

      if (!firstNamespace) {
        throw new NotFoundException('No namespaces found');
      }

      return firstNamespace;
    }

    return namespace;
  }

  async update(id: string, updateNamespaceDto: UpdateNamespaceDto): Promise<Namespace> {
    const namespace = await this.findOne(id);
    Object.assign(namespace, updateNamespaceDto);
    return this.namespaceRepository.save(namespace);
  }

  async remove(id: string): Promise<void> {
    const namespace = await this.findOne(id);

    if (namespace.isDefault) {
      throw new BadRequestException('Cannot delete default namespace');
    }

    await this.namespaceRepository.remove(namespace);
  }

  async assignUser(namespaceId: string, assignUserDto: AssignUserDto): Promise<UserNamespace> {
    const { userId, roleId, isOwner } = assignUserDto;

    const namespace = await this.findOne(namespaceId);
    const user = await this.userRepository.findOne({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    const existingAssignment = await this.userNamespaceRepository.findOne({
      where: { userId, namespaceId },
    });

    if (existingAssignment) {
      throw new ConflictException('User is already assigned to this namespace');
    }

    let role: Role | null = null;
    if (roleId) {
      role = await this.roleRepository.findOne({ where: { id: roleId } });
      if (!role) {
        throw new NotFoundException(`Role with ID ${roleId} not found`);
      }
    }

    const userNamespace = this.userNamespaceRepository.create({
      userId,
      namespaceId,
      roleId: roleId || null,
      isOwner: isOwner || false,
      user,
      namespace,
      role: role || null,
    });

    return this.userNamespaceRepository.save(userNamespace);
  }

  async removeUserAssignment(namespaceId: string, userId: string): Promise<void> {
    const userNamespace = await this.userNamespaceRepository.findOne({
      where: { userId, namespaceId },
    });

    if (!userNamespace) {
      throw new NotFoundException('User assignment not found');
    }

    if (userNamespace.isOwner) {
      const otherOwners = await this.userNamespaceRepository.count({
        where: { namespaceId, isOwner: true },
      });

      if (otherOwners <= 1) {
        throw new BadRequestException('Cannot remove the last owner of the namespace');
      }
    }

    await this.userNamespaceRepository.remove(userNamespace);
  }

  async getUserNamespaces(userId: string): Promise<Namespace[]> {
    const userNamespaces = await this.userNamespaceRepository.find({
      where: { userId, isActive: true },
      relations: ['namespace', 'role'],
    });

    return userNamespaces.map((un) => un.namespace);
  }

  async getNamespaceUsers(namespaceId: string): Promise<UserNamespace[]> {
    return this.userNamespaceRepository.find({
      where: { namespaceId },
      relations: ['user', 'role'],
    });
  }

  async getUserNamespaceRole(userId: string, namespaceId: string): Promise<UserNamespace | null> {
    return this.userNamespaceRepository.findOne({
      where: { userId, namespaceId },
      relations: ['role', 'role.permissions'],
    });
  }
}
