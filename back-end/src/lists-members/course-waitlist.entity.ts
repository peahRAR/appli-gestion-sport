import { Entity, PrimaryGeneratedColumn, ManyToOne, Column, Index } from 'typeorm';
import { Event } from '../events/events.entity';
import { User } from '../users/entities/users.entity';

// Ordre : les non-pénalisés d'abord, puis les pénalisés, chacun par
// `queued_at` (puis id). Quitter la file puis se réinscrire crée une nouvelle
// ligne, donc une nouvelle dernière position. Un pénalisé qui perd sa place
// garde sa date d'inscription comme `queued_at`.
@Entity('course_waitlist')
@Index(['eventId', 'userId'], { unique: true })
export class CourseWaitlist {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Event, { onDelete: 'CASCADE' })
  event: Event;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  user: User;

  @Column()
  eventId: number;

  @Column()
  userId: string;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  queued_at: Date;
}
