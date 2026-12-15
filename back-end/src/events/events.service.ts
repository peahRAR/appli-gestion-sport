import { Inject, Injectable, NotFoundException, forwardRef, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { Repository, DeepPartial, MoreThanOrEqual } from 'typeorm';
import { DISCIPLINE_RULES } from '../discipline/discipline.rules';

const LISTING_HOURS_AFTER_START = 4;
import { Event } from './events.entity';
import { ListsMembersService } from 'src/lists-members/lists-members.service';
import { PushNotificationsService } from '../push-notifications/push-notifications.service';


@Injectable()
export class EventsService {

  private readonly logger = new Logger(EventsService.name);

  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @Inject(forwardRef(() => ListsMembersService))
    private listsMembersService: ListsMembersService,
    private readonly pushNotificationsService: PushNotificationsService,
  ) { }

  async create(createEventDto: CreateEventDto): Promise<Event> {
    // Convertir la durée de chaîne de caractères en entier
    const durationInMinutes = parseInt(createEventDto.duration, 10);

    if (isNaN(durationInMinutes)) {
      throw new Error('Invalid duration format');
    }

    // Convertir la durée en intervalle PostgreSQL
    const durationInterval = `PT${durationInMinutes}M`;

    const newEvent = this.eventRepository.create({
      ...createEventDto,
      duration: durationInterval,
      isVisible: createEventDto.isVisible ?? true
    });

    await this.eventRepository.save(newEvent);

    if (newEvent.isVisible) {
      // Fire-and-forget: a failing push send must never break course creation.
      this.pushNotificationsService
        .notifyNewVisibleCourse({ name_event: newEvent.name_event })
        .catch((error) => this.logger.warn(`notifyNewVisibleCourse failed: ${error?.message || error}`));
    }

    return newEvent;
  }

  // Les cours sont conservés quelques jours après leur tenue (signalement des
  // absences, voir DISCIPLINE_RULES.pastCourseRetentionDays) mais, comme
  // avant, ne sont plus listés 4 h après leur début.
  private listingCutoff(): Date {
    return new Date(Date.now() - LISTING_HOURS_AFTER_START * 3600 * 1000);
  }

  async findAll(options?: { visible?: boolean }): Promise<Event[]> {
    const where: any = { date_event: MoreThanOrEqual(this.listingCutoff()) };
    if (options?.visible === true || options?.visible === false) {
      where.isVisible = options.visible;
    }

    return this.eventRepository.find({
      where,
      order: { date_event: 'ASC' },
    });
  }

  async findAllVisible(): Promise<Event[]> {
    return this.eventRepository.find({
      where: { isVisible: true, date_event: MoreThanOrEqual(this.listingCutoff()) },
      order: { date_event: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Event | undefined> {
    return this.eventRepository.findOne({ where: { id } });
  }

  // events.service.ts (extrait)
  async update(id: number, updateEventDto: UpdateEventDto): Promise<Event | undefined> {
    // Needed to detect a false→true visibility transition below, so a
    // simple edit of an already-visible course never re-sends a notification.
    const before = await this.eventRepository.findOne({ where: { id } });

    const updatedEvent: DeepPartial<Event> = {};

    if (updateEventDto.date_event) updatedEvent.date_event = updateEventDto.date_event;
    if (updateEventDto.name_event) updatedEvent.name_event = updateEventDto.name_event;
    if (updateEventDto.coach) updatedEvent.coach = updateEventDto.coach;
    if (updateEventDto.overview) updatedEvent.overview = updateEventDto.overview;

    // --- visibilité: accepte camelCase et snake_case
    const anyDto = updateEventDto as any;
    if (typeof anyDto.isVisible === 'boolean') updatedEvent.isVisible = anyDto.isVisible;
    else if (typeof anyDto.is_visible === 'boolean') updatedEvent.isVisible = anyDto.is_visible;

    // --- durée: rendre le parsing tolérant
    if (anyDto.duration !== undefined) {
      if (typeof anyDto.duration === 'string') {
        const s = anyDto.duration.trim();
        if (s === '') {
          // ignore
        } else if (/^PT(\d+H(\d+M)?)|^PT(\d+M)$/i.test(s)) {
          updatedEvent.duration = s.toUpperCase();
        } else {
          const minutes = Number(s);
          if (Number.isFinite(minutes) && minutes > 0) {
            updatedEvent.duration = `PT${minutes}M`;
          } else {
            this.logger.warn(`Duration ignorée (format invalide): "${s}" pour event #${id}`);
          }
        }
      } else if (typeof anyDto.duration === 'object' && anyDto.duration !== null) {
        const hours = Number(anyDto.duration.hours || 0);
        const minutes = Number(anyDto.duration.minutes || 0);
        const total = hours * 60 + minutes;
        if (Number.isFinite(total) && total > 0) {
          updatedEvent.duration = `PT${total}M`;
        } else {
          this.logger.warn(`Duration ignorée (objet invalide) pour event #${id}`);
        }
      }
    }

    await this.eventRepository.update(id, updatedEvent);

    const newTotalPlaces = Number(updateEventDto.totalPlaces);
    if (before && updateEventDto.totalPlaces !== undefined && Number.isInteger(newTotalPlaces) && newTotalPlaces !== before.totalPlaces) {
      await this.listsMembersService.applyCapacity(id, newTotalPlaces);
    }

    const fresh = await this.eventRepository.findOne({ where: { id } });

    if (before && !before.isVisible && fresh?.isVisible) {
      this.pushNotificationsService
        .notifyNewVisibleCourse({ name_event: fresh.name_event })
        .catch((error) => this.logger.warn(`notifyNewVisibleCourse failed: ${error?.message || error}`));
    }

    return fresh;
  }


  async updateVisibility(id: number, visible: boolean): Promise<Event | undefined> {
    await this.eventRepository.update(id, { isVisible: visible });
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    const event = await this.findOne(id);
    if (!event) {
      throw new NotFoundException('Event not found');
    }
    await this.eventRepository.remove(event);
  }

  async deleteExpiredEvents(): Promise<void> {
    this.logger.debug('Début de la suppression des événements expirés');

    // Date d'expiration = aujourd'hui - N jours (le temps de signaler les absences)
    const expirationDate = new Date(
      Date.now() - DISCIPLINE_RULES.pastCourseRetentionDays * 24 * 3600 * 1000,
    );
    this.logger.debug(`Date d'expiration calculée : ${expirationDate}`);

    // Récupérer les IDs des événements expirés
    const expiredEvents = await this.eventRepository
      .createQueryBuilder('event')
      .select('event.id')
      .where('event.date_event < :expirationDate', { expirationDate })
      .getMany();

    this.logger.debug(`Événements expirés récupérés : ${JSON.stringify(expiredEvents)}`);

    // Supprimer les entrées correspondantes dans la table ListsMembers (une seule requête groupée)
    await this.listsMembersService.removeAllByEventIds(expiredEvents.map((event) => event.id));

    // Supprimer les événements expirés de la table Events
    this.logger.debug('Suppression des événements de la table Events');
    await this.eventRepository
      .createQueryBuilder()
      .delete()
      .where('date_event < :expirationDate', { expirationDate })
      .execute();

    this.logger.debug('Fin de la suppression des événements expirés');
  }

}