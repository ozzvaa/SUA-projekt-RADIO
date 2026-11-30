import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitDatabase1795860000000 implements MigrationInterface {
  name = 'InitDatabase1795860000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "notification_type" AS ENUM ('weather', 'ads', 'traffic', 'obituaries')`,
    );
    await queryRunner.query(`
      CREATE TABLE "notifications" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "type" "notification_type" NOT NULL,
        "content" text NOT NULL,
        "created_by" character varying(24) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notifications" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_type_created_at" ON "notifications" ("type", "created_at")`,
    );
    await queryRunner.query(`
      CREATE TABLE "notification_states" (
        "notification_id" uuid NOT NULL,
        "station_id" character varying(24) NOT NULL,
        "is_read" boolean NOT NULL DEFAULT false,
        "is_hidden" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_notification_states" PRIMARY KEY ("notification_id", "station_id"),
        CONSTRAINT "FK_notification_states_notification" FOREIGN KEY ("notification_id")
          REFERENCES "notifications" ("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "notification_states"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_notifications_type_created_at"`);
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP TYPE "notification_type"`);
  }
}
