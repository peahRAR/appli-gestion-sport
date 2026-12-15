import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, Index } from 'typeorm';
import { User } from '../users/entities/users.entity';
import { Event } from '../events/events.entity';
import { DisciplineEventType } from './discipline.rules';

// Journal du système de croix. Une ligne `late_cancel` ou `no_show` EST une
// croix ; `penalty_end` trace la fin d'une pénalité. Le nom et la date du cours
// sont recopiés car le cours est supprimé quelques jours après sa tenue.
@Entity('discipline_event')
@Index(['userId', 'createdAt'])
@Index(['type', 'createdAt'])
export class DisciplineEvent {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 30 })
  type: DisciplineEventType;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  user: User;

  @Column('uuid')
  userId: string;

  @ManyToOne(() => Event, { onDelete: 'SET NULL', nullable: true })
  event: Event | null;

  @Column({ type: 'int', nullable: true })
  eventId: number | null;

  @Column({ type: 'varchar', nullable: true })
  eventName: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  eventDate: Date | null;

  /** Qui a signalé l'absence (no_show uniquement). */
  @Column({ type: 'uuid', nullable: true })
  actorUserId: string | null;

  /** Ex. { consequence: 'penalty', until: '...', strikesAfter: 3, hoursBefore: 2.5 } */
  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, any> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
