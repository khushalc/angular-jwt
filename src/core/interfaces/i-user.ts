import { IBase } from './i-base';

export interface IUser extends IBase {
  firstName: string;
  lastName: string;
  email: string;
  mobile?: string | null;
  isActive?: string;
  lastLoginAt?: string | Date | null;
}

export interface ITokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
}

export interface IAuthResult {
  user: IUser;
  roles: string[];
  permissions: string[];
  tokens: ITokens;
}

export interface IMeResult {
  user: IUser;
  roles: string[];
  permissions: string[];
}

/**
 * Signed JWT claims. Matches the backend IJwtPayload. Roles are here (small
 * list); permissions are NOT — they can grow unbounded so they live in
 * AuthorizationService (cached in localStorage) and are refreshed from
 * /auth/me on login and on any role/permission mutation.
 */
export interface IJwtClaims {
  sub: number;
  email: string;
  roles?: string[];
  iat?: number;
  exp?: number;
}
