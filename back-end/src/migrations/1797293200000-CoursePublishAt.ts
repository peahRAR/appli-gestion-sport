import { MigrationInterface, QueryRunner } from "typeorm";

// Publication programmée des cours : date à laquelle un cours masqué devient visible.
export class CoursePublishAt1797293200000 implements MigrationInterface {
  name = 'CoursePublishAt1797293200000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "event" ADD "publish_at" TIMESTAMP WITH TIME ZONE`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "event" DROP COLUMN "publish_at"`);
  }
}
