import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';

describe('Salomatlik tekshiruvi (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /api/v1/health — 200 va holat', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(response.body).toMatchObject({ status: 'ok', service: 'pilla-api' });
  });

  it('prefikssiz manzil topilmaydi', async () => {
    await request(app.getHttpServer()).get('/health').expect(404);
  });

  it("javob sarlavhalarida server dasturi oshkor qilinmaydi", async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });
});
