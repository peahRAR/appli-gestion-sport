import { Entity, PrimaryGeneratedColumn, ManyToOne, Column, Index, JoinColumn } from 'typeorm';
import { Event } from '../events/events.entity';
import { User } from '../users/entities/users.entity';

// Ordre : les non-pénalisés d'abord, puis les pénalisés, chacun par
// `queued_at` (puis id). Quitter la file puis se réinscrire crée une nouvelle
// ligne, donc une nouvelle dernière position. Un pénalisé qui perd sa place
// garde sa date d'inscription comme `queued_at`.
@Entity('course_waitlist')
// Noms identiques à la migration CourseWaitlist : la synchro n'a rien à renommer.
@Index('IDX_course_waitlist_event_user', ['eventId', 'userId'], { unique: true })
export class CourseWaitlist {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'eventId', foreignKeyConstraintName: 'FK_course_waitlist_event' })
  event: Event;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId', foreignKeyConstraintName: 'FK_course_waitlist_user' })
  user: User;

  @Column()
  eventId: number;

  @Column()
  userId: string;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  queued_at: Date;
}
