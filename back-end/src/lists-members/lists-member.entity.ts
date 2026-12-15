import { Entity, PrimaryGeneratedColumn, ManyToOne, Column, Index } from 'typeorm';
import { Event } from '../events/events.entity';
import { User } from '../users/entities/users.entity';

@Entity()
@Index(['eventId', 'userId'], { unique: true })
export class ListsMember {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Event, event => event.listsMembers, { onDelete: 'CASCADE' })
  event: Event;

  @ManyToOne(() => User, user => user.listsMembers, { onDelete: 'CASCADE' })
  user: User;

  @Column()
  eventId: number;

  @Column()
  userId: string;

  @Column({ default: false })
  isParticipant: boolean;

  // Moment où la personne a obtenu sa place (ordre de priorité entre pénalisés).
  @Column({ type: 'timestamptz', nullable: true })
  registered_at: Date | null;

  // Renseigné quand la place vient d'une promotion depuis la liste d'attente
  // (exemption de croix si moins de 5 h avant le cours).
  @Column({ type: 'timestamptz', nullable: true })
  promoted_at: Date | null;
}
