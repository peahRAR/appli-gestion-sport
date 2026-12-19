import { MigrationInterface, QueryRunner } from "typeorm";

// Droit délégué par le Super Admin à un admin : supprimer des comptes de membres.
export class AccountDeletionPermission1797293300000 implements MigrationInterface {
  name = 'AccountDeletionPermission1797293300000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" ADD "can_delete_accounts" boolean NOT NULL DEFAULT false`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "can_delete_accounts"`);
  }
}
