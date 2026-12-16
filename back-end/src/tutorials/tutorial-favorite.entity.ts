import { CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { User } from '../users/entities/users.entity';
import { TutorialTechnique } from './tutorial-technique.entity';

// Technique mise en favori par un membre (suivie d'un appareil à l'autre).
@Entity('tutorial_favorite')
@Index('IDX_tutorial_favorite_technique', ['techniqueId'])
export class TutorialFavorite {
  @PrimaryColumn({ type: 'uuid' })
  userId: string;

  @PrimaryColumn({ type: 'int' })
  techniqueId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ManyToOne(() => TutorialTechnique, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'techniqueId' })
  technique: TutorialTechnique;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
