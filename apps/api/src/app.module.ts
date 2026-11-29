import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';

/**
 * Ildiz modul. Har bir biznes modul (auth, users, content, ...) alohida papkada
 * yashaydi va shu yerga qo'shiladi (docs/09-texnik-arxitektura.md §6).
 */
@Module({
  imports: [HealthModule],
})
export class AppModule {}
