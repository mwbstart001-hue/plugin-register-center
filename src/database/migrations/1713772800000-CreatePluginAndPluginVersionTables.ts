import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreatePluginAndPluginVersionTables1713772800000
  implements MigrationInterface
{
  name = 'CreatePluginAndPluginVersionTables1713772800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'plugins',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'name',
            type: 'varchar',
            length: '100',
            isUnique: true,
          },
          {
            name: 'enabled',
            type: 'boolean',
            default: true,
          },
          {
            name: 'priority',
            type: 'integer',
            default: 999,
          },
          {
            name: 'dependencies',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'metadata',
            type: 'jsonb',
            isNullable: true,
          },
          {
            name: 'latestVersion',
            type: 'varchar',
            length: '50',
            isNullable: true,
          },
          {
            name: 'isDeleted',
            type: 'boolean',
            default: false,
          },
          {
            name: 'createdAt',
            type: 'timestamp',
            default: 'now()',
          },
          {
            name: 'updatedAt',
            type: 'timestamp',
            default: 'now()',
          },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'plugins',
      new TableIndex({
        name: 'IDX_PLUGINS_NAME',
        columnNames: ['name'],
        isUnique: true,
      }),
    );

    await queryRunner.createIndex(
      'plugins',
      new TableIndex({
        name: 'IDX_PLUGINS_IS_DELETED',
        columnNames: ['isDeleted'],
      }),
    );

    await queryRunner.createTable(
      new Table({
        name: 'plugin_versions',
        columns: [
          {
            name: 'id',
            type: 'uuid',
            isPrimary: true,
            generationStrategy: 'uuid',
            default: 'uuid_generate_v4()',
          },
          {
            name: 'version',
            type: 'varchar',
            length: '50',
          },
          {
            name: 'content',
            type: 'jsonb',
          },
          {
            name: 'changelog',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'isLatest',
            type: 'boolean',
            default: false,
          },
          {
            name: 'pluginId',
            type: 'uuid',
          },
          {
            name: 'createdBy',
            type: 'uuid',
            isNullable: true,
          },
          {
            name: 'publishedAt',
            type: 'timestamp',
            default: 'now()',
          },
        ],
      }),
      true,
    );

    await queryRunner.createIndex(
      'plugin_versions',
      new TableIndex({
        name: 'IDX_PLUGIN_VERSIONS_PLUGIN_ID',
        columnNames: ['pluginId'],
      }),
    );

    await queryRunner.createIndex(
      'plugin_versions',
      new TableIndex({
        name: 'IDX_PLUGIN_VERSIONS_PLUGIN_ID_VERSION',
        columnNames: ['pluginId', 'version'],
        isUnique: true,
      }),
    );

    await queryRunner.createIndex(
      'plugin_versions',
      new TableIndex({
        name: 'IDX_PLUGIN_VERSIONS_IS_LATEST',
        columnNames: ['isLatest'],
      }),
    );

    await queryRunner.createForeignKey(
      'plugin_versions',
      new TableForeignKey({
        name: 'FK_PLUGIN_VERSIONS_PLUGIN',
        columnNames: ['pluginId'],
        referencedColumnNames: ['id'],
        referencedTableName: 'plugins',
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey(
      'plugin_versions',
      'FK_PLUGIN_VERSIONS_PLUGIN',
    );

    await queryRunner.dropIndex(
      'plugin_versions',
      'IDX_PLUGIN_VERSIONS_IS_LATEST',
    );

    await queryRunner.dropIndex(
      'plugin_versions',
      'IDX_PLUGIN_VERSIONS_PLUGIN_ID_VERSION',
    );

    await queryRunner.dropIndex(
      'plugin_versions',
      'IDX_PLUGIN_VERSIONS_PLUGIN_ID',
    );

    await queryRunner.dropTable('plugin_versions', true);

    await queryRunner.dropIndex('plugins', 'IDX_PLUGINS_IS_DELETED');

    await queryRunner.dropIndex('plugins', 'IDX_PLUGINS_NAME');

    await queryRunner.dropTable('plugins', true);
  }
}
