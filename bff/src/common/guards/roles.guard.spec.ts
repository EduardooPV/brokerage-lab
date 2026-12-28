import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { Roles } from '../decorators/roles.decorators';
import { RolesGuard } from './roles.guard';

const adminOnly = () => undefined;
Roles('admin')(adminOnly);
const open = () => undefined;

const contextFor = (handler: () => void, payload?: object) =>
  ({
    getHandler: () => handler,
    switchToHttp: () => ({
      getRequest: () => ({
        headers: {
          authorization: payload && `Bearer ${jwt.sign(payload, 'segredo')}`,
        },
      }),
    }),
  }) as unknown as ExecutionContext;

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('libera a rota que não pede papel', () => {
    expect(guard.canActivate(contextFor(open))).toBe(true);
  });

  it('libera quem tem o papel', () => {
    const payload = { realm_access: { roles: ['admin'] } };
    expect(guard.canActivate(contextFor(adminOnly, payload))).toBe(true);
  });

  it.each([
    ['com outro papel', { realm_access: { roles: ['cliente'] } }],
    ['sem papéis no token', {}],
  ])('nega o usuário %s', (_, payload) => {
    expect(() => guard.canActivate(contextFor(adminOnly, payload))).toThrow(
      ForbiddenException,
    );
  });

  it('nega a requisição sem token', () => {
    expect(guard.canActivate(contextFor(adminOnly))).toBe(false);
  });
});
