import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/schemas.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../utils/errors.js';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import type { AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { buildCustomerBankId, hindsightService } from '../services/hindsight.service.js';
import { recordAuditLog } from '../services/audit.service.js';

const REFRESH_COOKIE_NAME = 'memoryai_refresh_token';

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

async function issueAuthSession(res: Response, user: { id: string; email: string; name: string; role: UserRole }) {
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role,
  });
  const refresh = signRefreshToken(user.id);
  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: refresh.tokenHash,
      expiresAt: refresh.expiresAt,
    },
  });
  setRefreshCookie(res, refresh.token);
  return { accessToken, refreshToken: refresh.token };
}

export async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = registerSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const provisionalId = crypto.randomUUID().slice(0, 12);
    const bankId = buildCustomerBankId(provisionalId);

    const user = await prisma.user.create({
      data: {
        email: data.email,
        passwordHash,
        name: data.name,
        role: UserRole.CUSTOMER,
        customerProfile: {
          create: {
            phone: data.phone ?? null,
            company: data.company ?? null,
            hindsightBankId: bankId,
          },
        },
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        customerProfile: true,
      },
    });

    // Proactively provision isolated Hindsight bank if live Hindsight is configured
    await hindsightService.ensureCustomerBank(bankId, user.name);

    const tokens = await issueAuthSession(res, user);

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'CUSTOMER_REGISTERED',
      targetType: 'User',
      targetId: user.id,
      ipAddress: req.ip,
    });

    res.status(201).json({
      success: true,
      data: {
        user,
        accessToken: tokens.accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = loginSchema.parse(req.body);
    const expectedRole = req.body?.expectedRole as UserRole | undefined;

    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: { customerProfile: true },
    });

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.isActive) {
      throw new ForbiddenError('This account has been deactivated. Contact support.');
    }

    const passwordMatches = await bcrypt.compare(data.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (expectedRole && user.role !== expectedRole) {
      throw new ForbiddenError(
        expectedRole === UserRole.ADMIN
          ? 'Administrator privileges required for this portal'
          : 'Please sign in through the administrator portal'
      );
    }

    const tokens = await issueAuthSession(res, user);

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: user.role === UserRole.ADMIN ? 'ADMIN_LOGIN' : 'CUSTOMER_LOGIN',
      targetType: 'User',
      targetId: user.id,
      ipAddress: req.ip,
    });

    const { passwordHash: _pw, resetToken: _rt, resetTokenExp: _rte, ...safeUser } = user;

    res.json({
      success: true,
      data: {
        user: safeUser,
        accessToken: tokens.accessToken,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken =
      (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ||
      (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);

    if (!rawToken) {
      throw new UnauthorizedError('Refresh token missing');
    }

    const payload = verifyRefreshToken(rawToken);
    const tokenHash = hashToken(rawToken);

    const stored = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            role: true,
            isActive: true,
            createdAt: true,
            customerProfile: true,
          },
        },
      },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new UnauthorizedError('Refresh token is invalid or expired');
    }

    // Rotate refresh token
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const nextTokens = await issueAuthSession(res, stored.user);

    res.json({
      success: true,
      data: {
        user: stored.user,
        accessToken: nextTokens.accessToken,
      },
    });
  } catch (err) {
    next(err instanceof UnauthorizedError ? err : new UnauthorizedError('Invalid refresh token'));
  }
}

export async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (rawToken) {
      const tokenHash = hashToken(rawToken);
      await prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.json({ success: true, data: { message: 'Logged out successfully' } });
  } catch (err) {
    next(err);
  }
}

export async function me(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        createdAt: true,
        customerProfile: true,
      },
    });
    if (!user) {
      throw new NotFoundError('User not found');
    }
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function forgotPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = forgotPasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: data.email } });

    let devResetToken: string | undefined;
    if (user && user.isActive) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = hashToken(rawToken);
      await prisma.user.update({
        where: { id: user.id },
        data: {
          resetToken: tokenHash,
          resetTokenExp: new Date(Date.now() + 30 * 60 * 1000),
        },
      });
      if (env.NODE_ENV !== 'production') {
        devResetToken = rawToken;
      }
    }

    res.json({
      success: true,
      data: {
        message: 'If an account exists for that email, a password reset link has been issued.',
        ...(devResetToken ? { devResetToken } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = resetPasswordSchema.parse(req.body);
    const tokenHash = hashToken(data.token);

    const user = await prisma.user.findFirst({
      where: {
        resetToken: tokenHash,
        resetTokenExp: { gt: new Date() },
      },
    });

    if (!user) {
      throw new UnauthorizedError('Reset token is invalid or has expired');
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExp: null,
      },
    });

    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    res.json({
      success: true,
      data: { message: 'Password reset successfully. You can now sign in.' },
    });
  } catch (err) {
    next(err);
  }
}
