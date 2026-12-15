import { MigrationInterface, QueryRunner } from "typeorm";

export class DisciplineStrikes1797292800000 implements MigrationInterface {
  name = 'DisciplineStrikes1797292800000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" ADD "penalty_until" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "user" ADD "blocked_until" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "user" ADD "strikes_reset_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "user" ADD "can_mark_absence" boolean NOT NULL DEFAULT false`);

    await queryRunner.query(`ALTER TABLE "lists_member" ADD "registered_at" TIMESTAMP WITH TIME ZONE`);
    await queryRunner.query(`ALTER TABLE "lists_member" ADD "promoted_at" TIMESTAMP WITH TIME ZONE`);

    await queryRunner.query(`ALTER TABLE "course_waitlist" ADD "queued_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`);
    // Conserve l'ordre d'arrivée actuel (l'id) pour les files existantes.
    await queryRunner.query(`
      UPDATE "course_waitlist" SET "queued_at" = now() - (interval '1 second' * (1000000 - "id"))
    `);

    await queryRunner.query(`
      CREATE TABLE "discipline_event" (
        "id" SERIAL NOT NULL,
        "type" character varying(30) NOT NULL,
        "userId" uuid NOT NULL,
        "eventId" integer,
        "eventName" character varying,
        "eventDate" TIMESTAMP WITH TIME ZONE,
        "actorUserId" uuid,
        "details" jsonb,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_discipline_event_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_discipline_event_user" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_discipline_event_event" FOREIGN KEY ("eventId") REFERENCES "event"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_discipline_event_user_created" ON "discipline_event" ("userId", "createdAt")`);
    await queryRunner.query(`CREATE INDEX "IDX_discipline_event_type_created" ON "discipline_event" ("type", "createdAt")`);
    // Une seule absence signalée par personne et par cours.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_discipline_event_no_show_once" ON "discipline_event" ("userId", "eventId")
      WHERE "type" = 'no_show' AND "eventId" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "discipline_event"`);
    await queryRunner.query(`ALTER TABLE "course_waitlist" DROP COLUMN "queued_at"`);
    await queryRunner.query(`ALTER TABLE "lists_member" DROP COLUMN "promoted_at"`);
    await queryRunner.query(`ALTER TABLE "lists_member" DROP COLUMN "registered_at"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "can_mark_absence"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "strikes_reset_at"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "blocked_until"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "penalty_until"`);
  }
}
