import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { sql } from 'drizzle-orm';
import type { Database } from '../database/database.types.js';

type CheckState = 'up' | 'down';

export interface HealthReport {
  status: 'ok' | 'degraded';
  service: 'pilla-api';
  time: string;
  checks: {
    database: CheckState;
  };
}

/** Baza shu vaqt ichida javob bermasa "ishlamayapti" deb hisoblanadi. */
const DATABASE_TIMEOUT_MS = 2000;

/**
 * Salomatlik tekshiruvi (docs/09-texnik-arxitektura.md §11).
 * Hammasi joyida bo'lsa 200, biror bog'liqlik ishlamasa 503 qaytaradi;
 * kuzatuv tizimi va konteyner shu kodga qaraydi. Redis va fayl ombori
 * tekshiruvlari ular ulanganda qo'shiladi.
 */
@Controller('health')
export class HealthController {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  @Get()
  async check(): Promise<HealthReport> {
    const database = await this.checkDatabase();
    const report: HealthReport = {
      status: database === 'up' ? 'ok' : 'degraded',
      service: 'pilla-api',
      time: new Date().toISOString(),
      checks: { database },
    };
    if (report.status !== 'ok') {
      throw new ServiceUnavailableException(report);
    }
    return report;
  }

  private async checkDatabase(): Promise<CheckState> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('database health check timed out')), DATABASE_TIMEOUT_MS);
    });
    try {
      await Promise.race([this.db.execute(sql`select 1`), timeout]);
      return 'up';
    } catch {
      // Sabab ataylab javobga chiqarilmaydi: ichki tafsilot tashqariga oshkor bo'lmasin.
      return 'down';
    } finally {
      clearTimeout(timer);
    }
  }
}
