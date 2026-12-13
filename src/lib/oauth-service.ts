import crypto from "node:crypto";

export interface OAuthUserRecord {
  id: string;
  name?: string | null;
  username: string;
  email: string | null;
  emailVerified: Date | null;
  avatarUrl: string | null;
}

export interface OAuthAccountRecord {
  id: string;
  userId: string;
  type: string;
  provider: string;
  providerAccountId: string;
}

export interface OAuthTransactionClient {
  account: {
    findUnique: (args: {
      where: {
        provider_providerAccountId: {
          provider: string;
          providerAccountId: string;
        };
      };
      include: { user: true };
    }) => Promise<(OAuthAccountRecord & { user: OAuthUserRecord }) | null>;
    create: (args: {
      data: {
        userId: string;
        type: string;
        provider: string;
        providerAccountId: string;
      };
    }) => Promise<OAuthAccountRecord>;
  };
  user: {
    findUnique: (args: {
      where: { email: string } | { username: string };
    }) => Promise<OAuthUserRecord | null>;
    create: (args: {
      data: {
        name: string | null;
        username: string;
        email: string | null;
        emailVerified: Date | null;
        avatarUrl: string | null;
        preferencesJson: object;
      };
    }) => Promise<OAuthUserRecord>;
    update: (args: {
      where: { id: string };
      data: {
        name?: string | null;
        avatarUrl?: string | null;
        email?: string | null;
        emailVerified?: Date | null;
      };
    }) => Promise<OAuthUserRecord>;
  };
}

export interface OAuthDatabaseClient {
  account: {
    findUnique: OAuthTransactionClient["account"]["findUnique"];
  };
  user: {
    update: OAuthTransactionClient["user"]["update"];
  };
  $transaction: <T>(
    fn: (tx: OAuthTransactionClient) => Promise<T>
  ) => Promise<T>;
}

export interface OAuthResolutionInput {
  provider: string;
  providerAccountId: string;
  type: string;
  name?: string | null;
  email?: string | null;
  emailVerified: boolean;
  avatarUrl?: string | null;
  profileLogin?: string | null;
}

export function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function sanitizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 80);
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || !normalized.includes("@") || normalized.length > 320) {
    return null;
  }
  return normalized;
}

export function deriveSafeUsername(
  profileLogin: string | null | undefined,
  name: string | null | undefined,
  email: string | null | undefined
): string {
  const cleanCandidate = (val: string | null | undefined): string | null => {
    if (typeof val !== "string") return null;
    const sanitized = val
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[^a-zA-Z0-9._-]/g, "");
    return sanitized.length > 0 ? sanitized.slice(0, 32) : null;
  };

  const loginCandidate = cleanCandidate(profileLogin);
  const nameCandidate = cleanCandidate(name);
  const emailLocal =
    typeof email === "string" && email.includes("@")
      ? email.split("@")[0]
      : null;
  const emailCandidate = cleanCandidate(emailLocal);

  return loginCandidate ?? nameCandidate ?? emailCandidate ?? "typist";
}

async function resolveAvailableUsername(
  tx: OAuthTransactionClient,
  baseUsername: string
): Promise<string> {
  const existingBase = await tx.user.findUnique({
    where: { username: baseUsername },
  });
  if (!existingBase) {
    return baseUsername;
  }

  const prefix = baseUsername.slice(0, 23) || "typist";
  for (let attempt = 0; attempt < 8; attempt++) {
    const suffix = crypto.randomBytes(3).toString("hex");
    const candidate = `${prefix}_${suffix}`;
    const hit = await tx.user.findUnique({
      where: { username: candidate },
    });
    if (!hit) {
      return candidate;
    }
  }

  return `typist_${crypto.randomBytes(5).toString("hex")}`;
}

/**
 * Resolves or provisions a User + Account link in a single flow:
 * 1. Always resolves returning logins by exact (provider, providerAccountId).
 * 2. Never merges across providers unless BOTH the incoming OAuth email and
 *    the existing User's email are explicitly verified.
 * 3. Generates collision-free unique usernames and supports null emails safely.
 */
export async function resolveOrCreateOAuthUser(
  db: OAuthDatabaseClient,
  input: OAuthResolutionInput
): Promise<OAuthUserRecord> {
  const nextAvatar = sanitizeAvatarUrl(input.avatarUrl);
  const nextName = sanitizeDisplayName(input.name);
  const normalizedEmail = normalizeEmail(input.email);
  const canUseVerifiedEmail = Boolean(normalizedEmail && input.emailVerified);

  const existingAccount = await db.account.findUnique({
    where: {
      provider_providerAccountId: {
        provider: input.provider,
        providerAccountId: input.providerAccountId,
      },
    },
    include: { user: true },
  });

  if (existingAccount) {
    const current = existingAccount.user;
    const needsAvatarUpdate = Boolean(
      nextAvatar && nextAvatar !== current.avatarUrl
    );
    const needsNameUpdate = Boolean(nextName && current.name !== nextName);

    if (needsAvatarUpdate || needsNameUpdate) {
      return db.user.update({
        where: { id: current.id },
        data: {
          ...(needsAvatarUpdate ? { avatarUrl: nextAvatar } : {}),
          ...(needsNameUpdate ? { name: nextName } : {}),
        },
      });
    }
    return current;
  }

  return db.$transaction(async (tx) => {
    const racedAccount = await tx.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider: input.provider,
          providerAccountId: input.providerAccountId,
        },
      },
      include: { user: true },
    });
    if (racedAccount) {
      return racedAccount.user;
    }

    if (canUseVerifiedEmail && normalizedEmail) {
      const existingUser = await tx.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (existingUser && existingUser.emailVerified !== null) {
        await tx.account.create({
          data: {
            userId: existingUser.id,
            type: input.type,
            provider: input.provider,
            providerAccountId: input.providerAccountId,
          },
        });

        const needsAvatarUpdate = Boolean(
          nextAvatar && nextAvatar !== existingUser.avatarUrl
        );
        const needsNameUpdate = Boolean(
          nextName && existingUser.name !== nextName
        );
        if (needsAvatarUpdate || needsNameUpdate) {
          return tx.user.update({
            where: { id: existingUser.id },
            data: {
              ...(needsAvatarUpdate ? { avatarUrl: nextAvatar } : {}),
              ...(needsNameUpdate ? { name: nextName } : {}),
            },
          });
        }
        return existingUser;
      }
    }

    const baseUsername = deriveSafeUsername(
      input.profileLogin,
      nextName,
      normalizedEmail
    );
    const username = await resolveAvailableUsername(tx, baseUsername);
    const verifiedAt =
      canUseVerifiedEmail && normalizedEmail ? new Date() : null;

    let emailForCreate =
      canUseVerifiedEmail && normalizedEmail ? normalizedEmail : null;
    if (emailForCreate) {
      const blockingUser = await tx.user.findUnique({
        where: { email: emailForCreate },
      });
      if (blockingUser) {
        emailForCreate = null;
      }
    }

    const createdUser = await tx.user.create({
      data: {
        name: nextName,
        username,
        email: emailForCreate,
        emailVerified: emailForCreate ? verifiedAt : null,
        avatarUrl: nextAvatar,
        preferencesJson: {},
      },
    });

    await tx.account.create({
      data: {
        userId: createdUser.id,
        type: input.type,
        provider: input.provider,
        providerAccountId: input.providerAccountId,
      },
    });

    return createdUser;
  });
}
