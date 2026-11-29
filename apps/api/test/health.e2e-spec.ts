import { getDrizzleToken } from '@nestjs/drizzle';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { createTestDatabase, type TestDatabaseHandle } from './support/test-database.js';

/** To'liq ilovani yig'adi; baza o'rniga berilgan qiymat qo'yiladi. */
async function createApp(database: unknown): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getDrizzleToken())
    .useValue(database)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('Salomatlik tekshiruvi (e2e)', () => {
  describe('baza ishlayotganda', () => {
    let app: NestExpressApplication;
    let database: TestDatabaseHandle;

    beforeAll(async () => {
      database = await createTestDatabase();
      app = await createApp(database.db);
    });

    afterAll(async () => {
      // Ilova baza ulanishini o'zi yopadi; `close` qolganini (vaqtinchalik bazani) tozalaydi.
      await app.close();
      await database.close();
    });

    it('GET /api/v1/health — 200, holat "ok", baza "up"', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
      expect(response.body).toMatchObject({ status: 'ok', service: 'pilla-api', checks: { database: 'up' } });
    });

    it('prefikssiz manzil topilmaydi', async () => {
      await request(app.getHttpServer()).get('/health').expect(404);
    });

    it('javob sarlavhalarida server dasturi oshkor qilinmaydi', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/health');
      expect(response.headers['x-powered-by']).toBeUndefined();
    });
  });

  describe('baza ishlamayotganda', () => {
    let app: NestExpressApplication;

    beforeAll(async () => {
      app = await createApp({
        execute: async () => {
          throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
        },
      });
    });

    afterAll(async () => {
      await app.close();
    });

    it('GET /api/v1/health — 503, holat "degraded", sabab oshkor qilinmaydi', async () => {
      const response = await request(app.getHttpServer()).get('/api/v1/health').expect(503);
      expect(response.body).toMatchObject({ status: 'degraded', checks: { database: 'down' } });
      expect(JSON.stringify(response.body)).not.toContain('ECONNREFUSED');
    });
  });
});
