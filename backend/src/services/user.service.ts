import {
  Role,
  Prisma,
  EnquiryStatus,
  FollowupStatus,
  QuotationStatus,
} from '@prisma/client';
import argon2 from 'argon2';
import { prisma } from '../prisma/client.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import {
  markUserDeactivated,
  markUserReactivated,
} from '../middleware/auth.middleware.js';
import { AuthUserPayload } from '../types/auth.types.js';
import { getSubordinateUserIds, isManagerPlus } from './enquiry.access.js';
import {
  getTimezoneDayBoundaries,
  getTimezoneMonthBoundaries,
} from '../utils/date.js';
import {
  createInitialStatusCounts,
  StatusCounts,
  dashboardService,
  SubordinateMetrics,
} from './dashboard.service.js';

export interface UserProfileResponse {
  user: {
    id: string;
    name: string;
    email: string;
    role: Role;
    isActive: boolean;
    supervisorId: string | null;
    supervisor: {
      id: string;
      name: string;
      email: string;
      role: Role;
    } | null;
    createdAt: Date;
  };
  countsByStatus: StatusCounts;
  followups: {
    dueToday: number;
    overdue: number;
  };
  quotationsPendingResponse: number;
  assignedCount: number;
  assignedThisMonth: number;
  contactedCount: number;
  overdueCount: number;
  convertedThisMonth: number;
  lostThisMonth: number;
  conversionRateThisMonth: number;
  performanceThisMonth: {
    converted: number;
    lost: number;
    conversionRate: number;
  };
  team?: SubordinateMetrics[];
}

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  supervisorId: string | null;
  supervisor: {
    id: string;
    name: string;
    email: string;
    role: Role;
  } | null;
  failedLoginCount: number;
  lockedUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ListUsersFilter {
  role?: Role;
  isActive?: boolean;
}

export class UserService {
  /**
   * List all active employees for enquiry forwarding dropdown.
   */
  public async listActiveEmployees() {
    return prisma.user.findMany({
      where: {
        role: Role.EMPLOYEE,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * List all users with supervisor relations, strictly omitting password hashes.
   */
  public async listUsers(filter?: ListUsersFilter): Promise<AdminUserItem[]> {
    const where: Prisma.UserWhereInput = {};
    if (filter?.role) {
      where.role = filter.role;
    }
    if (filter?.isActive !== undefined) {
      where.isActive = filter.isActive;
    }

    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        supervisorId: true,
        supervisor: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        failedLoginCount: true,
        lockedUntil: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { name: 'asc' },
    });

    return users;
  }

  /**
   * Deactivate or reactivate a user account.
   * If deactivating, revokes all unrevoked RefreshTokens immediately to terminate active sessions.
   * Prevents self-deactivation by the requesting administrator.
   */
  public async updateUserStatus(
    adminUserId: string,
    targetUserId: string,
    isActive: boolean,
  ): Promise<AdminUserItem> {
    if (adminUserId === targetUserId && !isActive) {
      throw new BadRequestError('You cannot deactivate your own administrative account.');
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, role: true },
    });

    if (!existingUser) {
      throw new NotFoundError('User not found.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      // If deactivating, immediately revoke all active refresh tokens for this user
      if (!isActive) {
        await tx.refreshToken.updateMany({
          where: {
            userId: targetUserId,
            revoked: false,
          },
          data: {
            revoked: true,
          },
        });
      }

      return tx.user.update({
        where: { id: targetUserId },
        data: {
          isActive,
          ...(isActive ? { failedLoginCount: 0, lockedUntil: null } : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          supervisorId: true,
          supervisor: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
          failedLoginCount: true,
          lockedUntil: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    });

    if (!isActive) {
      markUserDeactivated(targetUserId);
    } else {
      markUserReactivated(targetUserId);
    }

    return updated;
  }

  /**
   * Update user details (name, role, supervisorId) (Admin-only).
   */
  public async updateUser(
    adminUserId: string,
    targetUserId: string,
    input: {
      name?: string;
      role?: Role;
      supervisorId?: string | null;
    },
  ): Promise<AdminUserItem> {
    const existingUser = await prisma.user.findUnique({
      where: { id: targetUserId },
    });

    if (!existingUser) {
      throw new NotFoundError('User not found.');
    }

    // Safeguard: Prevent admin from demoting their own admin role
    if (adminUserId === targetUserId && input.role && input.role !== Role.ADMIN) {
      throw new BadRequestError('You cannot change your own Administrator role.');
    }

    // If supervisorId is provided, validate
    if (input.supervisorId) {
      if (input.supervisorId === targetUserId) {
        throw new BadRequestError('A user cannot be their own supervisor.');
      }
      const supervisor = await prisma.user.findUnique({
        where: { id: input.supervisorId },
      });
      if (!supervisor || !supervisor.isActive) {
        throw new BadRequestError('Assigned supervisor not found or is inactive.');
      }
    }

    const newRole = input.role || existingUser.role;
    // Only employees can have supervisors assigned
    const finalSupervisorId = newRole === Role.EMPLOYEE
      ? (input.supervisorId !== undefined ? input.supervisorId : existingUser.supervisorId)
      : null;

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: {
        ...(input.name && { name: input.name.trim() }),
        ...(input.role && { role: input.role }),
        supervisorId: finalSupervisorId,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        supervisorId: true,
        supervisor: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        failedLoginCount: true,
        lockedUntil: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return updated;
  }

  /**
   * Delete a user account permanently (Admin-only).
   * Prevents self-deletion by the requesting administrator.
   * Checks for immutable historical records (created enquiries, activities, quotations, status changes, audit logs).
   * Cleans up tokens, notifications, resets subordinate supervisors, unassigns enquiries/customers, and deletes the user.
   */
  public async deleteUser(
    adminUserId: string,
    targetUserId: string,
  ): Promise<{ id: string; name: string }> {
    if (adminUserId === targetUserId) {
      throw new BadRequestError('You cannot delete your own administrative account.');
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        name: true,
        email: true,
        _count: {
          select: {
            createdEnquiries: true,
            activities: true,
            statusChanges: true,
            quotations: true,
            attachments: true,
            auditLogs: true,
          },
        },
      },
    });

    if (!existingUser) {
      throw new NotFoundError('User not found.');
    }

    // Check for immutable historical records
    const counts = existingUser._count;
    const historicalTotal =
      counts.createdEnquiries +
      counts.activities +
      counts.statusChanges +
      counts.quotations +
      counts.attachments +
      counts.auditLogs;

    if (historicalTotal > 0) {
      throw new BadRequestError(
        `Cannot delete user "${existingUser.name}" because they have ${historicalTotal} historical business/audit record(s) (enquiries, activities, quotations, or status logs). To revoke access while preserving company audit history, please Deactivate the account instead.`,
      );
    }

    await prisma.$transaction(async (tx) => {
      // 1. Detach subordinates (set supervisorId = null)
      await tx.user.updateMany({
        where: { supervisorId: targetUserId },
        data: { supervisorId: null },
      });

      // 2. Unassign any enquiries assigned to this user
      await tx.enquiry.updateMany({
        where: { assignedToId: targetUserId },
        data: { assignedToId: null },
      });

      // 3. Unassign any customers assigned to this user
      await tx.customer.updateMany({
        where: { assignedToId: targetUserId },
        data: { assignedToId: null },
      });

      // 4. Delete any followups assigned to this user
      await tx.followup.deleteMany({
        where: { assignedToId: targetUserId },
      });

      // 5. Delete tokens and notifications
      await tx.refreshToken.deleteMany({
        where: { userId: targetUserId },
      });

      await tx.passwordResetToken.deleteMany({
        where: { userId: targetUserId },
      });

      await tx.notification.deleteMany({
        where: { userId: targetUserId },
      });

      // 6. Delete user record
      await tx.user.delete({
        where: { id: targetUserId },
      });
    });

    // Invalidate session cache
    markUserDeactivated(targetUserId);

    return { id: existingUser.id, name: existingUser.name };
  }

  /**
   * Update a user's password directly (Admin-only).
   * Hashes the password with argon2id, resets failed attempts and lockouts,
   * and revokes any active refresh tokens to force re-login with the new password.
   */
  public async updateUserPassword(
    _adminUserId: string,
    targetUserId: string,
    newPassword: string,
  ): Promise<{ id: string; name: string; email: string }> {
    if (!newPassword || newPassword.trim().length < 8) {
      throw new BadRequestError('Password must be at least 8 characters long.');
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, email: true },
    });

    if (!existingUser) {
      throw new NotFoundError('User not found.');
    }

    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
    });

    await prisma.$transaction(async (tx) => {
      // 1. Update password and clear lockout
      await tx.user.update({
        where: { id: targetUserId },
        data: {
          passwordHash,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });

      // 2. Revoke all refresh tokens to terminate stale sessions
      await tx.refreshToken.updateMany({
        where: { userId: targetUserId, revoked: false },
        data: { revoked: true },
      });
    });

    return existingUser;
  }

  /**
   * GET /users/:id/profile
   * Manager+ only: retrieves target subordinate's profile and aggregated KPI stats.
   * Enforces anti-enumeration: returns 404 (NotFoundError) if target user is not in caller's hierarchy.
   */
  public async getUserProfile(
    caller: AuthUserPayload,
    targetUserId: string,
  ): Promise<UserProfileResponse> {
    // 1. Look up target user
    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        supervisorId: true,
        supervisor: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        createdAt: true,
      },
    });

    if (!targetUser) {
      throw new NotFoundError('User not found.');
    }

    // 2. Anti-enumeration scoping check
    if (caller.role !== Role.ADMIN) {
      const isSelf = caller.userId === targetUserId;
      const subordinateIds = await getSubordinateUserIds(caller.userId);
      const isSubordinate = subordinateIds.includes(targetUserId);

      if (!isSelf && !isSubordinate) {
        // Strict anti-enumeration: 404 Not Found, never 403
        throw new NotFoundError('User not found.');
      }
    }

    // 3. Compute metrics for target user matching dashboard.service.ts
    const now = new Date();
    const { startOfDay, endOfDay } = getTimezoneDayBoundaries(now);
    const { startOfMonth, endOfMonth } = getTimezoneMonthBoundaries(now);

    const [
      enquiryStatusGroups,
      assignedCount,
      assignedThisMonth,
      contactedCount,
      convertedThisMonth,
      lostThisMonth,
      dueToday,
      overdue,
      quotationsPendingResponse,
    ] = await Promise.all([
      // Status breakdown
      prisma.enquiry.groupBy({
        by: ['status'],
        where: { assignedToId: targetUserId },
        _count: { id: true },
      }),
      // Total assigned
      prisma.enquiry.count({
        where: { assignedToId: targetUserId },
      }),
      // Assigned this month
      prisma.enquiry.count({
        where: {
          assignedToId: targetUserId,
          createdAt: { gte: startOfMonth, lte: endOfMonth },
        },
      }),
      // Contacted count
      prisma.enquiry.count({
        where: {
          assignedToId: targetUserId,
          lastContactedAt: { not: null },
        },
      }),
      // Converted this month
      prisma.enquiry.count({
        where: {
          assignedToId: targetUserId,
          status: EnquiryStatus.CONVERTED,
          updatedAt: { gte: startOfMonth, lte: endOfMonth },
        },
      }),
      // Lost this month
      prisma.enquiry.count({
        where: {
          assignedToId: targetUserId,
          status: EnquiryStatus.LOST,
          updatedAt: { gte: startOfMonth, lte: endOfMonth },
        },
      }),
      // Follow-ups due today
      prisma.followup.count({
        where: {
          assignedToId: targetUserId,
          status: FollowupStatus.PENDING,
          dueAt: { gte: startOfDay, lte: endOfDay },
        },
      }),
      // Follow-ups overdue
      prisma.followup.count({
        where: {
          assignedToId: targetUserId,
          OR: [
            { status: FollowupStatus.OVERDUE },
            {
              status: FollowupStatus.PENDING,
              dueAt: { lt: now },
            },
          ],
        },
      }),
      // Quotations pending response
      prisma.quotation.count({
        where: {
          createdById: targetUserId,
          status: { in: [QuotationStatus.SENT, QuotationStatus.VIEWED] },
          respondedAt: null,
        },
      }),
    ]);

    const countsByStatus = createInitialStatusCounts();
    for (const group of enquiryStatusGroups) {
      countsByStatus[group.status] = group._count.id;
    }

    const conversionRateThisMonth =
      assignedThisMonth > 0
        ? Number(((convertedThisMonth / assignedThisMonth) * 100).toFixed(2))
        : 0;

    let team: SubordinateMetrics[] | undefined;
    if (isManagerPlus(targetUser.role)) {
      team = await dashboardService.getTeamDashboardForManager(targetUserId);
    }

    return {
      user: targetUser,
      countsByStatus,
      followups: {
        dueToday,
        overdue,
      },
      quotationsPendingResponse,
      assignedCount,
      assignedThisMonth,
      contactedCount,
      overdueCount: overdue,
      convertedThisMonth,
      lostThisMonth,
      conversionRateThisMonth,
      performanceThisMonth: {
        converted: convertedThisMonth,
        lost: lostThisMonth,
        conversionRate: conversionRateThisMonth,
      },
      team,
    };
  }
}

export const userService = new UserService();
