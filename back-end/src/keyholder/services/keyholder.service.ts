import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KeyHolder } from 'src/keyholder/entities/keyholder.entity';
import { User } from 'src/users/entities/users.entity';

// Ne jamais renvoyer la fiche User complète (hash du mot de passe, données
// personnelles déchiffrées) : l'écran d'administration n'a besoin que de l'id
// et du nom.
const USER_SAFE_SELECT = { id: true, keyNumber: true, assignedDate: true, user: { id: true, firstname: true, name: true } } as any;
const stripUser = <T extends { user?: any }>(entity: T): T => {
    if (entity?.user) {
        const { id, firstname, name } = entity.user;
        entity.user = { id, firstname, name };
    }
    return entity;
};

@Injectable()
export class KeyHolderService {
    constructor(
        @InjectRepository(KeyHolder)
        private readonly keyHolderRepository: Repository<KeyHolder>,
    ) { }

    async assignKey(user: User, keyNumber: number): Promise<KeyHolder> {
        const keyHolder = this.keyHolderRepository.create({ user, keyNumber });
        return stripUser(await this.keyHolderRepository.save(keyHolder));
    }

    async getKeysForUser(userId: string): Promise<KeyHolder[]> {
        return this.keyHolderRepository.find({
            where: { user: { id: userId } },
            relations: ['user'],
            select: USER_SAFE_SELECT,
        });
    }

    async removeKey(id: string): Promise<void> {
        await this.keyHolderRepository.delete(id);
    }

    // Nouvelle méthode pour récupérer toutes les clés
    async findAll(): Promise<KeyHolder[]> {
        return this.keyHolderRepository.find({ relations: ['user'], select: USER_SAFE_SELECT });
    }

    // Nouvelle méthode pour mettre à jour une clé existante
    async updateKey(id: string, user: User): Promise<KeyHolder> {
        const keyHolder = await this.keyHolderRepository.findOne({ where: { id } });
        if (!keyHolder) {
            throw new NotFoundException(`Key with ID ${id} not found`);
        }
        keyHolder.user = user;
        return stripUser(await this.keyHolderRepository.save(keyHolder));
    }
}