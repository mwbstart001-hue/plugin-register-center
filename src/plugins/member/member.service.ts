import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Member, MemberPointsLog, MemberLevel, MemberStatus } from './entities/member.entity';
import { CreateMemberDto, AddPointsDto } from './dto/member.dto';

@Injectable()
export class MemberService {
  constructor(
    @InjectRepository(Member)
    private readonly memberRepository: Repository<Member>,
    @InjectRepository(MemberPointsLog)
    private readonly pointsLogRepository: Repository<MemberPointsLog>,
  ) {}

  async create(createMemberDto: CreateMemberDto): Promise<Member> {
    const { email, namespaceId } = createMemberDto;

    const existingMember = await this.memberRepository.findOne({
      where: { email, namespaceId },
    });

    if (existingMember) {
      throw new ConflictException('Member with this email already exists in namespace');
    }

    const member = this.memberRepository.create(createMemberDto);
    return this.memberRepository.save(member);
  }

  async findAll(namespaceId: string): Promise<Member[]> {
    return this.memberRepository.find({
      where: { namespaceId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<Member> {
    const member = await this.memberRepository.findOne({
      where: { id },
    });

    if (!member) {
      throw new NotFoundException(`Member with ID ${id} not found`);
    }

    return member;
  }

  async findByEmail(namespaceId: string, email: string): Promise<Member> {
    const member = await this.memberRepository.findOne({
      where: { email, namespaceId },
    });

    if (!member) {
      throw new NotFoundException(`Member with email "${email}" not found`);
    }

    return member;
  }

  async update(id: string, updateData: Partial<Member>): Promise<Member> {
    const member = await this.findOne(id);
    Object.assign(member, updateData);
    return this.memberRepository.save(member);
  }

  async delete(id: string): Promise<void> {
    const member = await this.findOne(id);
    await this.memberRepository.remove(member);
  }

  async addPoints(
    memberId: string,
    addPointsDto: AddPointsDto,
    operatorId?: string,
  ): Promise<MemberPointsLog> {
    const member = await this.findOne(memberId);

    const balanceBefore = member.points;
    member.points += addPointsDto.points;
    member.totalPoints += addPointsDto.points;

    this.checkAndUpdateLevel(member);

    await this.memberRepository.save(member);

    const pointsLog = this.pointsLogRepository.create({
      memberId,
      points: addPointsDto.points,
      balanceBefore,
      balanceAfter: member.points,
      type: 'earn',
      description: addPointsDto.description || 'Points earned',
      operatorId,
      namespaceId: member.namespaceId,
    });

    return this.pointsLogRepository.save(pointsLog);
  }

  async consumePoints(
    memberId: string,
    consumePointsDto: AddPointsDto,
    operatorId?: string,
  ): Promise<MemberPointsLog> {
    const member = await this.findOne(memberId);

    if (member.points < consumePointsDto.points) {
      throw new BadRequestException('Insufficient points');
    }

    const balanceBefore = member.points;
    member.points -= consumePointsDto.points;

    this.checkAndUpdateLevel(member);

    await this.memberRepository.save(member);

    const pointsLog = this.pointsLogRepository.create({
      memberId,
      points: -consumePointsDto.points,
      balanceBefore,
      balanceAfter: member.points,
      type: 'consume',
      description: consumePointsDto.description || 'Points consumed',
      operatorId,
      namespaceId: member.namespaceId,
    });

    return this.pointsLogRepository.save(pointsLog);
  }

  private checkAndUpdateLevel(member: Member): void {
    let newLevel = MemberLevel.BRONZE;

    if (member.totalPoints >= 100000) {
      newLevel = MemberLevel.DIAMOND;
    } else if (member.totalPoints >= 50000) {
      newLevel = MemberLevel.PLATINUM;
    } else if (member.totalPoints >= 20000) {
      newLevel = MemberLevel.GOLD;
    } else if (member.totalPoints >= 5000) {
      newLevel = MemberLevel.SILVER;
    }

    if (member.level !== newLevel) {
      member.level = newLevel;
    }
  }

  async getPointsLogs(memberId: string): Promise<MemberPointsLog[]> {
    return this.pointsLogRepository.find({
      where: { memberId },
      order: { createdAt: 'DESC' },
    });
  }

  async getStatistics(namespaceId: string): Promise<any> {
    const [total, active] = await Promise.all([
      this.memberRepository.count({ where: { namespaceId } }),
      this.memberRepository.count({ where: { namespaceId, status: MemberStatus.ACTIVE } }),
    ]);

    return {
      total,
      active,
      byLevel: {
        bronze: await this.memberRepository.count({ where: { namespaceId, level: MemberLevel.BRONZE } }),
        silver: await this.memberRepository.count({ where: { namespaceId, level: MemberLevel.SILVER } }),
        gold: await this.memberRepository.count({ where: { namespaceId, level: MemberLevel.GOLD } }),
        platinum: await this.memberRepository.count({ where: { namespaceId, level: MemberLevel.PLATINUM } }),
        diamond: await this.memberRepository.count({ where: { namespaceId, level: MemberLevel.DIAMOND } }),
      },
    };
  }
}
