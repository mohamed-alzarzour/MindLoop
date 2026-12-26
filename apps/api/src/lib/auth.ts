import bcrypt from "bcryptjs";
import type { User, UserWallet } from "@prisma/client";
import type { FastifyReply } from "fastify";
import {
  type AuthUserDTO,
  prismaThemeToKey,
  type ColorModeKey,
} from "@mindloop/shared";
import { config } from "../config.js";

export const AUTH_COOKIE_NAME = "mindloop_session";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function toAuthUserDTO(
  user: User & { wallet?: UserWallet | null }
): AuthUserDTO {
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerified,
    firstName: user.firstName,
    lastName: user.lastName,
    phoneCountryCode: user.phoneCountryCode,
    phoneNumber: user.phoneNumber,
    phoneVerified: user.phoneVerified,
    birthDate: user.birthDate ? user.birthDate.toISOString().slice(0, 10) : null,
    avatarUrl: user.avatarUrl,
    role: user.role,
    preferredLang: user.preferredLang,
    preferredTheme: prismaThemeToKey(user.preferredTheme),
    preferredMode: user.preferredMode.toLowerCase() as ColorModeKey,
    gameCredits: user.wallet?.gameCredits ?? 0,
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    createdAt: user.createdAt.toISOString(),
  };
}

export function setAuthCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: config.cookieSameSite,
    secure: config.isProd,
    ...(config.cookieDomain ? { domain: config.cookieDomain } : {}),
    path: "/",
    maxAge: 60 * 60 * 24 * 14, // 14 days
  });
}

export function clearAuthCookie(reply: FastifyReply): void {
  reply.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: config.cookieSameSite,
    secure: config.isProd,
    ...(config.cookieDomain ? { domain: config.cookieDomain } : {}),
    path: "/",
  });
}
