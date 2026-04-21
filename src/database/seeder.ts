import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { config } from 'dotenv';
import { resolve } from 'path';
import { runSeed, SeedOptions } from './seed';

config({ path: resolve(process.cwd(), '.env') });

const configService = new ConfigService();

const AppDataSource = new DataSource({
  type: 'postgres' as const,
  host: configService.get<string>('DB_HOST', 'localhost'),
  port: configService.get<number>('DB_PORT', 5432),
  username: configService.get<string>('DB_USERNAME', 'postgres'),
  password: configService.get<string>('DB_PASSWORD', 'postgres'),
  database: configService.get<string>('DB_DATABASE', 'plugin_registry'),
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  synchronize: configService.get<boolean>('DB_SYNCHRONIZE', true),
  logging: configService.get<boolean>('DB_LOGGING', false),
});

async function run() {
  console.log('='.repeat(60));
  console.log('Plugin Registry Center - Database Seeder');
  console.log('='.repeat(60));
  console.log('\nConnecting to database...');

  await AppDataSource.initialize();
  console.log('Database connected successfully!\n');

  const options: SeedOptions = {};

  if (process.env.ADMIN_USERNAME) {
    options.adminUsername = process.env.ADMIN_USERNAME;
  }
  if (process.env.ADMIN_EMAIL) {
    options.adminEmail = process.env.ADMIN_EMAIL;
  }
  if (process.env.ADMIN_PASSWORD) {
    options.adminPassword = process.env.ADMIN_PASSWORD;
  }

  await runSeed(AppDataSource, options);

  await AppDataSource.destroy();
  console.log('Database connection closed.');
}

run().catch((error) => {
  console.error('Seeder failed:', error);
  process.exit(1);
});
