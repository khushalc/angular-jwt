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

export interface IJwtClaims {
  sub: number;
  email: string;
  roles?: string[];
  permissions?: string[];
  iat?: number;
  exp?: number;
}
