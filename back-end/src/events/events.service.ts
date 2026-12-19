import { Inject, Injectable, NotFoundException, forwardRef, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { Repository, DeepPartial, MoreThanOrEqual } from 'typeorm';
import { DISCIPLINE_RULES } from '../discipline/discipline.rules';

const LISTING_HOURS_AFTER_START = 4;
import { Event } from './events.entity';
import { parsePublishAt, resolvePublication } from './publication';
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

    const publication = resolvePublication(
      {
        isVisible: createEventDto.isVisible ?? true,
        publishAt: parsePublishAt(createEventDto.publishAt) ?? null,
      },
      new Date(createEventDto.date_event),
    );

    const newEvent = this.eventRepository.create({
      ...createEventDto,
      duration: durationInterval,
      ...publication,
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

  // Passe en visible les cours dont la date de publication est échue et
  // prévient les membres. Appelée chaque minute par la tâche planifiée, et
  // aussi avant chaque lecture de la liste : si le serveur était en veille à
  // l'heure prévue, le premier membre qui ouvre l'app déclenche la
  // publication. L'UPDATE ... RETURNING est atomique : deux appels simultanés
  // ne notifient jamais deux fois le même cours.
  async publishDueCourses(now: Date = new Date()): Promise<number> {
    const result = await this.eventRepository
      .createQueryBuilder()
      .update(Event)
      .set({ isVisible: true, publishAt: null })
      .where('is_visible = false AND publish_at IS NOT NULL AND publish_at <= :now', { now })
      .returning(['id', 'name_event'])
      .execute();

    const published: Array<{ name_event?: string }> = result.raw ?? [];
    for (const course of published) {
      this.pushNotificationsService
        .notifyNewVisibleCourse({ name_event: course.name_event })
        .catch((error) => this.logger.warn(`notifyNewVisibleCourse failed: ${error?.message || error}`));
    }
    if (published.length > 0) {
      this.logger.log(`${published.length} cours publié(s) automatiquement.`);
    }
    return published.length;
  }

  private async publishDueCoursesSafely(): Promise<void> {
    try {
      await this.publishDueCourses();
    } catch (error) {
      this.logger.warn(`publishDueCourses failed: ${error?.message || error}`);
    }
  }

  async findAll(options?: { visible?: boolean }): Promise<Event[]> {
    await this.publishDueCoursesSafely();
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
    await this.publishDueCoursesSafely();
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
    if (typeof updateEventDto.overview === 'string') updatedEvent.overview = updateEventDto.overview;

    // --- visibilité: accepte camelCase et snake_case
    const anyDto = updateEventDto as any;
    let wantedVisible: boolean | undefined;
    if (typeof anyDto.isVisible === 'boolean') wantedVisible = anyDto.isVisible;
    else if (typeof anyDto.is_visible === 'boolean') wantedVisible = anyDto.is_visible;

    // --- publication programmée : on part de l'état actuel du cours et on
    // applique ce que la requête change (undefined = inchangé).
    const wantedPublishAt = parsePublishAt(anyDto.publishAt);
    if (before && (wantedVisible !== undefined || wantedPublishAt !== undefined || updatedEvent.date_event)) {
      const publication = resolvePublication(
        {
          isVisible: wantedVisible ?? before.isVisible,
          publishAt: wantedPublishAt !== undefined ? wantedPublishAt : before.publishAt,
        },
        new Date((updatedEvent.date_event as Date) ?? before.date_event),
      );
      updatedEvent.isVisible = publication.isVisible;
      updatedEvent.publishAt = publication.publishAt;
    } else if (wantedVisible !== undefined) {
      updatedEvent.isVisible = wantedVisible;
    }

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