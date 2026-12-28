import { HttpService } from '@nestjs/axios';
import { Logger } from 'nestjs-pino';
import { of, throwError } from 'rxjs';
import { CorrelationContext } from '../../common/context/correlation.context';
import { CoreHttpService } from '../../common/http/http.service';
import { OrdersAggregator } from './orders.service';

const body = { accountId: 1, assetId: 10, quantity: 3, type: 'Buy' };

describe('OrdersAggregator', () => {
  const http = { get: jest.fn(), post: jest.fn() };
  const logger = { error: jest.fn() };
  const orders = new OrdersAggregator(
    new CoreHttpService(http as unknown as HttpService),
    logger as unknown as Logger,
  );

  beforeEach(() => jest.resetAllMocks());

  it('repassa a chave de idempotência e o correlation id para a API', async () => {
    http.post.mockReturnValue(of({ data: { id: 7 } }));

    const result = await new Promise((resolve, reject) =>
      CorrelationContext.run('corr-1', () => {
        orders.createOrder(body, 'chave-1').then(resolve, reject);
      }),
    );

    expect(result).toEqual({ id: 7 });
    expect(http.post).toHaveBeenCalledWith(
      expect.stringMatching(/\/orders$/),
      body,
      {
        headers: { 'Idempotency-Key': 'chave-1', 'x-correlation-id': 'corr-1' },
      },
    );
  });

  it('registra e propaga a falha da API', async () => {
    const failure = new Error('API fora do ar');
    http.get.mockReturnValue(throwError(() => failure));

    await expect(orders.getOrders()).rejects.toBe(failure);
    expect(logger.error).toHaveBeenCalledWith({ err: failure }, '[getOrders]');
  });
});
