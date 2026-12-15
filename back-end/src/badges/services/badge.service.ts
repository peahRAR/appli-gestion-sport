import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Badge } from 'src/badges/entities/badge.entity';
import { User } from 'src/users/entities/users.entity';

// Ne jamais renvoyer la fiche User complète (hash du mot de passe, données
// personnelles déchiffrées) : l'écran d'administration n'a besoin que de l'id
// et du nom.
const USER_SAFE_SELECT = { id: true, badgeNumber: true, assignedDate: true, user: { id: true, firstname: true, name: true } } as any;
const stripUser = <T extends { user?: any }>(entity: T): T => {
    if (entity?.user) {
        const { id, firstname, name } = entity.user;
        entity.user = { id, firstname, name };
    }
    return entity;
};

@Injectable()
export class BadgeService {
    constructor(
        @InjectRepository(Badge)
        private readonly badgeRepository: Repository<Badge>,
    ) { }

    async assignBadge(user: User, badgeNumber: number): Promise<Badge> {
        const badge = this.badgeRepository.create({ user, badgeNumber });
        return stripUser(await this.badgeRepository.save(badge));
    }

    async getBadgesForUser(userId: string): Promise<Badge[]> {
        return this.badgeRepository.find({
            where: { user: { id: userId } },
            relations: ['user'],
            select: USER_SAFE_SELECT,
        });
    }

    async removeBadge(id: string): Promise<void> {
        await this.badgeRepository.delete(id);
    }

    async findAll(): Promise<Badge[]> {
        return this.badgeRepository.find({ relations: ['user'], select: USER_SAFE_SELECT });
    }

    async updateBadge(id: string, user: User): Promise<Badge> {
        const badge = await this.badgeRepository.findOne({ where: { id } });
        if (!badge) {
            throw new NotFoundException(`Badge with ID ${id} not found`);
        }
        badge.user = user;
        return stripUser(await this.badgeRepository.save(badge));
    }
}
