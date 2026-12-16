import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { TutorialTechnique } from './tutorial-technique.entity';

// Catégorie du tutoriel (ex. « Grade jaune »), créée par les éditeurs.
@Entity('tutorial_category')
export class TutorialCategory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  /** Clé de couleur parmi TUTORIAL_COLORS (pastille de la catégorie). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  color: string | null;

  @Column({ type: 'int', default: 0 })
  position: number;

  @OneToMany(() => TutorialTechnique, t => t.category)
  techniques: TutorialTechnique[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
