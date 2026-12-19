import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { TutorialCategory } from './tutorial-category.entity';

// Une technique = une vidéo YouTube lue par intégration (aucune vidéo
// hébergée ni relayée par le serveur : zéro bande passante côté club).
@Entity('tutorial_technique')
@Index('IDX_tutorial_technique_category_position', ['categoryId', 'position'])
export class TutorialTechnique {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  categoryId: number;

  // RESTRICT : on ne supprime pas une catégorie qui contient encore des techniques.
  @ManyToOne(() => TutorialCategory, c => c.techniques, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'categoryId', foreignKeyConstraintName: 'FK_tutorial_technique_category' })
  category: TutorialCategory;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Thème libre facultatif (ex. « Opening », « Garde »). */
  @Column({ type: 'varchar', length: 80, nullable: true })
  theme: string | null;

  /** Numéro affiché dans le programme (ex. « 3.1 »), facultatif. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  label: string | null;

  @Column({ type: 'varchar', length: 11 })
  youtubeId: string;

  /** Début / fin de lecture en secondes, pour sauter intro et outro. */
  @Column({ type: 'int', nullable: true })
  startSeconds: number | null;

  @Column({ type: 'int', nullable: true })
  endSeconds: number | null;

  @Column({ type: 'int', default: 0 })
  position: number;

  @Column({ type: 'uuid', nullable: true })
  updatedByUserId: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
