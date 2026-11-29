import type { NestExpressApplication } from '@nestjs/platform-express';
import { API_PREFIX } from './app.constants.js';

/**
 * Ilovaning umumiy sozlamalari. Ishga tushirish (main.ts) va e2e testlar
 * aynan shu funksiyadan foydalanadi, shunda test qilingan sozlama bilan
 * ishlayotgan sozlama bir xil bo'ladi.
 */
export function configureApp(app: NestExpressApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  // Server qaysi dasturda ishlayotganini sarlavhada oshkor qilmaydi.
  app.disable('x-powered-by');
  // Konteyner to'xtatilganda ulanishlar to'g'ri yopilishi uchun.
  app.enableShutdownHooks();
}
