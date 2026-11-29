import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { envSchema } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';

/**
 * Ildiz modul. Har bir biznes modul (auth, users, content, ...) alohida papkada
 * yashaydi va shu yerga qo'shiladi (docs/09-texnik-arxitektura.md §6).
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Mahalliy ishda .env repozitoriy ildizida turadi; serverda qiymatlar muhitdan keladi.
      envFilePath: ['.env', '../../.env'],
      validationSchema: envSchema,
    }),
    DatabaseModule,
    HealthModule,
  ],
})
export class AppModule {}
