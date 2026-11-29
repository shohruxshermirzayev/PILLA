import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('holat va xizmat nomini qaytaradi', () => {
    const report = controller.check();
    expect(report.status).toBe('ok');
    expect(report.service).toBe('pilla-api');
  });

  it('vaqtni ISO 8601 (UTC) ko\'rinishida qaytaradi', () => {
    const { time } = controller.check();
    expect(new Date(time).toISOString()).toBe(time);
  });
});
