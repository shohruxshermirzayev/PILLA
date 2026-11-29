import { Controller, Get } from '@nestjs/common';

export interface HealthReport {
  status: 'ok';
  service: 'pilla-api';
  time: string;
}

/**
 * Salomatlik tekshiruvi. Hozircha faqat jarayon tirikligini bildiradi;
 * baza, Redis va fayl ombori tekshiruvlari ular ulanganda qo'shiladi.
 */
@Controller('health')
export class HealthController {
  @Get()
  check(): HealthReport {
    return { status: 'ok', service: 'pilla-api', time: new Date().toISOString() };
  }
}
