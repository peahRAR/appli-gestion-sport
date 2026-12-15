import { MigrationInterface, QueryRunner } from "typeorm";

// Règlement V2 (fermeture à 90 min + système de croix) : tout le monde doit
// le relire et l'approuver à sa prochaine visite (voir pages/index.vue).
export class ResetRulesApprovalV21797292900000 implements MigrationInterface {
  name = 'ResetRulesApprovalV21797292900000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE "user" SET "approove_rules" = false`);
  }

  public async down(): Promise<void> {
    // Irréversible : on ne sait plus qui avait approuvé l'ancienne version.
  }
}
