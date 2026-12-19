import { Entity, PrimaryGeneratedColumn, Column, OneToMany } from 'typeorm';
import { ListsMember } from 'src/lists-members/lists-member.entity';

@Entity()
export class Event {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'timestamptz' })
  date_event: Date;

  @Column({ type: 'interval' })
  duration: string;

  @Column()
  places: number;

  @Column()
  totalPlaces: number;

  @Column()
  name_event: string;

  @Column()
  coach: string;

  @Column({ nullable: true })
  overview: string;

  @Column({ name: 'is_visible', default: true })
  isVisible: boolean;

  // Publication programmée : à cette date le cours passe tout seul en visible
  // (voir publication.ts). Toujours NULL pour un cours déjà visible.
  @Column({ name: 'publish_at', type: 'timestamptz', nullable: true })
  publishAt: Date | null;

  @OneToMany(() => ListsMember, listsMember => listsMember.event, { cascade: ['remove'] })
  listsMembers: ListsMember[];
}
