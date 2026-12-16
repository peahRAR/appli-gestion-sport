import { MigrationInterface, QueryRunner } from "typeorm";

// Tutoriel intégré à l'app (remplace le site partenaire relayé par /embed) :
// catégories + techniques lues depuis YouTube par intégration, et droit
// d'édition délégable par le Super Admin.
// Reprise des 33 techniques du site d'origine : début à 13 s (intro coupée)
// et fin = 13 s + durée du clip découpé (outro coupée).
export class Tutorials1797293000000 implements MigrationInterface {
  name = 'Tutorials1797293000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" ADD "can_edit_tutorials" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`CREATE TABLE "tutorial_category" (
      "id" SERIAL NOT NULL,
      "name" character varying(80) NOT NULL,
      "color" character varying(20),
      "position" integer NOT NULL DEFAULT 0,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_tutorial_category" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE TABLE "tutorial_technique" (
      "id" SERIAL NOT NULL,
      "categoryId" integer NOT NULL,
      "name" character varying(200) NOT NULL,
      "theme" character varying(80),
      "label" character varying(20),
      "youtubeId" character varying(11) NOT NULL,
      "startSeconds" integer,
      "endSeconds" integer,
      "position" integer NOT NULL DEFAULT 0,
      "updatedByUserId" uuid,
      "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_tutorial_technique" PRIMARY KEY ("id"),
      CONSTRAINT "FK_tutorial_technique_category" FOREIGN KEY ("categoryId")
        REFERENCES "tutorial_category"("id") ON DELETE RESTRICT ON UPDATE NO ACTION)`);
    await queryRunner.query(`CREATE INDEX "IDX_tutorial_technique_category_position" ON "tutorial_technique" ("categoryId", "position")`);

    await queryRunner.query(`INSERT INTO "tutorial_category" ("id", "name", "color", "position") VALUES
      (1, 'Grade jaune', 'jaune', 0),
      (2, 'Grade orange', 'orange', 1),
      (3, 'Grade vert', 'vert', 2)`);
    await queryRunner.query(`SELECT setval(pg_get_serial_sequence('tutorial_category', 'id'), 3)`);
    await queryRunner.query(`INSERT INTO "tutorial_technique"
      ("categoryId", "name", "theme", "label", "youtubeId", "startSeconds", "endSeconds", "position") VALUES
      (1, 'Shadow coopératif', 'Échauffement', '1', 'BVvOOMoYVzY', 13, 39, 0),
      (1, 'Attaque double de jambes dans l''opening', 'Opening', '2', '5m3Y79Fnxw8', 13, 48, 1),
      (1, 'Défense d''attaque double aux jambes contre la cage', 'Contre la cage', '3', '7McRk_pJBcs', 13, 64, 2),
      (1, 'Relevé technique dans l''opening', 'Relevés', '4', '9wpx_nU9DO0', 13, 42, 3),
      (1, 'Passage de garde fermée', 'Garde', '6', 'hFvN38VVshY', 13, 37, 4),
      (1, 'Renversement en garde fermée + guillotine', 'Garde', '7', 'G6b7XNim-9s', 13, 45, 5),
      (1, 'Recomposition de position montée + triangle', 'Montée', '8', 'rfgIxKLwqiQ', 13, 45, 6),
      (1, 'Prise de dos en position quadrupédique', 'Dos', '9', 'jZj_YMWUhzU', 13, 50, 7),
      (1, 'Frappe au sol sur mannequin', 'Frappes au sol', '10', 'JmxeGvukdtE', 13, 27, 8),
      (2, 'Shadow coopératif', 'Échauffement', '1', 'mo6XnLTqN8Q', 13, 36, 0),
      (2, 'Gestion de distance', 'Debout', '2', 'DVh8TwF-2J0', 13, 36, 1),
      (2, 'Attaque simple de jambe dans l''opening', 'Opening', '3.1', 'bWIaQguicwM', 13, 26, 2),
      (2, 'Défense d''attaque simple de jambe dans l''opening', 'Opening', '3.2', 'j4O23TzJFJo', 13, 30, 3),
      (2, 'Attaque simple de jambe contre la cage', 'Contre la cage', '4.1', 'MwX8uZseosQ', 13, 34, 4),
      (2, 'Défense d''attaque simple de jambe contre la cage', 'Contre la cage', '4.2', 'MW74qpAJCBk', 13, 42, 5),
      (2, 'Relevé technique à partir de la demi-garde', 'Relevés', '5', 'VSaehK3gCK8', 13, 27, 6),
      (2, 'Relevé technique contre la cage + prise de dos', 'Relevés', '6', 'h4_BD_8EzBg', 13, 42, 7),
      (2, 'Passage de demi-garde', 'Demi-garde', '7.1', 'GfaZQNLB-Bw', 13, 42, 8),
      (2, 'Transition demi-garde à la garde fermée', 'Demi-garde', '7.2', 'gUD0EktS7y4', 13, 37, 9),
      (2, 'Renversement en demi-garde + kimura', 'Demi-garde', '8', 'UXTwCyXhF0U', 13, 54, 10),
      (2, 'Triangle en demi-garde', 'Soumissions', '9.1', '3itjvzIJXvY', 13, 42, 11),
      (2, 'Défense de triangle', 'Soumissions', '9.2', '-gYAU93WGpY', 13, 39, 12),
      (2, 'Défense de frappes au sol en demi-garde', 'Défense au sol', '10', 'nnn7oacV8tg', 13, 48, 13),
      (3, 'Shadow coopératif', 'Échauffement', '1', 'zJaBCOehbQI', 13, 31, 0),
      (3, 'Cadrage contre un adversaire fuyant', 'Debout', '2', '7kEe2S4AabI', 13, 29, 1),
      (3, 'Saisie de middle kick puis balayage', 'Debout', '3', 'HNyc9qP-yPE', 13, 29, 2),
      (3, 'Attaque double de jambes contre la cage', 'Contre la cage', '4', 'PHc_Ysa1E9o', 13, 38, 3),
      (3, 'Shadow coopératif shootboxing', 'Échauffement', '5', 'm2mqz9XSwsk', 13, 40, 4),
      (3, 'Lutte en chaîne', 'Lutte', '6', '4_vox0ownp8', 13, 28, 5),
      (3, 'Défense d''attaque double de jambes dans l''opening + étranglement arrière', 'Opening', '7', 'HcANPXBTIp4', 13, 40, 6),
      (3, 'Prise de dos à partir de la demi-garde en dessous', 'Dos', '8', '8W4wH_p19jQ', 13, 42, 7),
      (3, 'Défense de frappes au sol en garde fermée + clé de bras + relevé', 'Garde', '9', '24C3nHeekL8', 13, 36, 8),
      (3, 'Top contrôle contre la cage + étranglement arrière', 'Contrôle', '10', 'abFx7Gp0G4E', 13, 58, 9)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "tutorial_technique"`);
    await queryRunner.query(`DROP TABLE "tutorial_category"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "can_edit_tutorials"`);
  }
}
