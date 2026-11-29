import { ServiceUnavailableException } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import { HealthController, type HealthReport } from './health.controller.js';

async function createController(execute: () => Promise<unknown>) {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: getDrizzleToken(), useValue: { execute } }],
  }).compile();
  return moduleRef.get(HealthController);
}

describe('HealthController', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('baza javob bersa holat "ok"', async () => {
    const controller = await createController(async () => [{ '?column?': 1 }]);
    const report = await controller.check();
    expect(report).toMatchObject({ status: 'ok', service: 'pilla-api', checks: { database: 'up' } });
  });

  it("vaqtni ISO 8601 (UTC) ko'rinishida qaytaradi", async () => {
    const controller = await createController(async () => []);
    const { time } = await controller.check();
    expect(new Date(time).toISOString()).toBe(time);
  });

  it('baza xato bersa 503 va holat "degraded"', async () => {
    const controller = await createController(async () => {
      throw new Error('connection refused: password=secret');
    });

    const error = await controller.check().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    const body = (error as ServiceUnavailableException).getResponse() as HealthReport;
    expect(body).toMatchObject({ status: 'degraded', checks: { database: 'down' } });
    // Xato sababi (ulanish satri, parol) javobga chiqmaydi.
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it("baza belgilangan vaqtda javob bermasa ishlamayapti deb hisoblanadi", async () => {
    vi.useFakeTimers();
    const controller = await createController(() => new Promise(() => {}));

    const pending = controller.check().catch((caught: unknown) => caught);
    await vi.advanceTimersByTimeAsync(2000);
    const error = await pending;

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toMatchObject({ checks: { database: 'down' } });
  });
});
