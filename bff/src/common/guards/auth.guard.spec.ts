import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { generateKeyPairSync } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { AuthGuard } from './auth.guard';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const intruder = generateKeyPairSync('rsa', { modulusLength: 2048 });

jest.mock('jwks-rsa', () => ({
  __esModule: true,
  default: () => ({
    getSigningKey: () =>
      Promise.resolve({
        getPublicKey: () => publicKey.export({ type: 'spki', format: 'pem' }),
      }),
  }),
}));

const ISSUER = 'http://localhost:8080/realms/corretora';

const sign = (options: jwt.SignOptions = {}, key = privateKey) =>
  jwt.sign({ sub: 'user-1' }, key, {
    algorithm: 'RS256',
    keyid: 'kid-1',
    issuer: ISSUER,
    audience: 'account',
    expiresIn: '5m',
    ...options,
  });

const contextWith = (authorization?: string) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ headers: { authorization } }),
    }),
  }) as unknown as ExecutionContext;

describe('AuthGuard', () => {
  const guard = new AuthGuard();

  it('aceita um token assinado pelo realm', async () => {
    await expect(
      guard.canActivate(contextWith(`Bearer ${sign()}`)),
    ).resolves.toBe(true);
  });

  it('nega a requisição sem cabeçalho de autorização', async () => {
    await expect(guard.canActivate(contextWith())).resolves.toBe(false);
  });

  it('avisa quando o token expirou', async () => {
    await expect(
      guard.canActivate(contextWith(`Bearer ${sign({ expiresIn: -10 })}`)),
    ).rejects.toThrow('TOKEN_EXPIRED');
  });

  it.each([
    ['assinado por outra chave', () => sign({}, intruder.privateKey)],
    ['de outro emissor', () => sign({ issuer: 'http://malicioso' })],
    ['de outra audiência', () => sign({ audience: 'outra' })],
  ])('recusa um token %s', async (_, token) => {
    await expect(
      guard.canActivate(contextWith(`Bearer ${token()}`)),
    ).rejects.toThrow('TOKEN_INVALID');
  });

  it('recusa um token que não é JWT', async () => {
    await expect(
      guard.canActivate(contextWith('Bearer abc')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('recusa outro esquema de autorização', async () => {
    await expect(
      guard.canActivate(contextWith('Basic abc')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
