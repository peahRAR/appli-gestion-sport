import { MigrationInterface, QueryRunner } from "typeorm";

// Favoris du tutoriel : une ligne par (membre, technique).
export class TutorialFavorites1797293100000 implements MigrationInterface {
  name = 'TutorialFavorites1797293100000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "tutorial_favorite" (
      "userId" uuid NOT NULL,
      "techniqueId" integer NOT NULL,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_tutorial_favorite" PRIMARY KEY ("userId", "techniqueId"),
      CONSTRAINT "FK_tutorial_favorite_user" FOREIGN KEY ("userId")
        REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
      CONSTRAINT "FK_tutorial_favorite_technique" FOREIGN KEY ("techniqueId")
        REFERENCES "tutorial_technique"("id") ON DELETE CASCADE ON UPDATE NO ACTION)`);
    await queryRunner.query(`CREATE INDEX "IDX_tutorial_favorite_technique" ON "tutorial_favorite" ("techniqueId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "tutorial_favorite"`);
  }
}
