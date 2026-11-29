import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Env } from '../config/env.js';
import * as schema from './schema/index.js';

/**
 * Baza ulanishi. Xizmatlar bazani `@InjectDrizzle()` bilan oladi va `Database`
 * turidan foydalanadi. Ulanish havzasi ilova to'xtaganda o'zi yopiladi.
 */
@Module({
  imports: [
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        drizzle,
        connection: config.get('DATABASE_URL', { infer: true }),
        schema,
      }),
    }),
  ],
})
export class DatabaseModule {}
