import { cache } from "react";
import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import {
  deriveSafeUsername,
  resolveOrCreateOAuthUser,
  sanitizeAvatarUrl,
} from "@/lib/oauth-service";
import { MIN_MILESTONE_UNLOCK_ACCURACY } from "@/lib/themes";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export interface AuthUserSummary {
  id: string;
  username: string;
  email: string | null;
  avatarUrl: string | null;
  bestWpm?: number;
}

export interface ConfiguredOAuthProviders {
  github: boolean;
  google: boolean;
}

export function getConfiguredOAuthProviders(): ConfiguredOAuthProviders {
  return {
    github: Boolean(
      process.env.AUTH_GITHUB_ID?.trim() &&
        process.env.AUTH_GITHUB_SECRET?.trim()
    ),
    google: Boolean(
      process.env.AUTH_GOOGLE_ID?.trim() &&
        process.env.AUTH_GOOGLE_SECRET?.trim()
    ),
  };
}

interface GitHubEmailItem {
  email?: string;
  primary?: boolean;
  verified?: boolean;
}

const configuredProviders = getConfiguredOAuthProviders();

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    ...(configuredProviders.github
      ? [
          GitHub({
            clientId: process.env.AUTH_GITHUB_ID!,
            clientSecret: process.env.AUTH_GITHUB_SECRET!,
            userinfo: {
              url: "https://api.github.com/user",
              async request({ tokens }: { tokens: { access_token?: string } }) {
                const headers = {
                  Authorization: `Bearer ${tokens.access_token ?? ""}`,
                  "User-Agent": "typcore-auth",
                };
                const userRes = await fetch("https://api.github.com/user", {
                  headers,
                });
                const profile = (await userRes.json()) as Record<
                  string,
                  unknown
                >;

                let verifiedEmail: string | null = null;
                let hasVerifiedEmail = false;
                try {
                  const emailRes = await fetch(
                    "https://api.github.com/user/emails",
                    { headers }
                  );
                  if (emailRes.ok) {
                    const emails = (await emailRes.json()) as GitHubEmailItem[];
                    if (Array.isArray(emails)) {
                      const match =
                        emails.find((e) => e.primary && e.verified && e.email) ??
                        emails.find((e) => e.verified && e.email);
                      if (match?.email) {
                        verifiedEmail = match.email;
                        hasVerifiedEmail = true;
                      }
                    }
                  }
                } catch {
                  // Fall back to email-less Account linking when /user/emails is unavailable
                }

                profile.email = verifiedEmail;
                profile.email_verified = hasVerifiedEmail;
                return profile;
              },
            },
          }),
        ]
      : []),
    ...(configuredProviders.google
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID!,
            clientSecret: process.env.AUTH_GOOGLE_SECRET!,
          }),
        ]
      : []),
  ],
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/signin",
  },
  callbacks: {
    async signIn({ account }) {
      // Only proceed when provider identity is present; user/account persistence runs once in jwt().
      return Boolean(account?.provider && account?.providerAccountId);
    },
    async jwt({ token, user, account, profile }) {
      if (account && user) {
        const provider = account.provider;
        const providerAccountId = account.providerAccountId;
        if (!provider || !providerAccountId) {
          return null;
        }

        const profileObj = profile as Record<string, unknown> | undefined;
        const profileLogin =
          typeof profileObj?.login === "string" ? profileObj.login : null;
        const emailVerified = profileObj?.email_verified === true;
        const resolvedEmail =
          typeof profileObj?.email === "string"
            ? profileObj.email
            : user.email ?? null;

        if (isDatabaseConfigured()) {
          try {
            const dbUser = await resolveOrCreateOAuthUser(prisma, {
              provider,
              providerAccountId,
              type: account.type ?? "oauth",
              name: user.name,
              email: resolvedEmail,
              emailVerified,
              avatarUrl: user.image,
              profileLogin,
            });

            token.userId = dbUser.id;
            token.username = dbUser.username;
            token.name = dbUser.name ?? user.name ?? dbUser.username;
            token.avatarUrl = dbUser.avatarUrl;
            token.email = dbUser.email;
          } catch (err) {
            // Fail closed: never mint a non-DB fallback token.userId when DB is enabled.
            console.error("OAuth database persistence failed:", err);
            return null;
          }
        } else {
          token.userId = `${provider}:${providerAccountId}`;
          token.username = deriveSafeUsername(
            profileLogin,
            user.name,
            resolvedEmail
          );
          token.avatarUrl = sanitizeAvatarUrl(user.image);
        }
      }

      if (typeof token.userId !== "string" || token.userId.length === 0) {
        return null;
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user && typeof token.userId === "string") {
        session.user.id = token.userId;
        session.user.username = String(
          token.username ?? session.user.name ?? "typist"
        );
        if (typeof token.avatarUrl === "string") {
          session.user.image = token.avatarUrl;
        } else {
          session.user.image = null;
        }
      }
      return session;
    },
  },
});

const getCachedSession = cache(async () => auth());

export interface GetSafeSessionUserOptions {
  /** Only SSR pages rendering milestone theme unlocks need DB bestWpm lookup */
  includeBestWpm?: boolean;
}

export async function getSafeSessionUser(
  options: GetSafeSessionUserOptions = {}
): Promise<AuthUserSummary | null> {
  const hasSecret = Boolean(
    process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim()
  );
  if (!hasSecret) {
    return null;
  }

  try {
    const session = await getCachedSession();
    if (!session?.user?.id) return null;

    let bestWpm: number | undefined;
    if (options.includeBestWpm && isDatabaseConfigured()) {
      try {
        const [pbAgg, resultAgg] = await Promise.all([
          prisma.personalBest.aggregate({
            where: { userId: session.user.id },
            _max: { bestWpm: true },
          }),
          prisma.testResult.aggregate({
            where: {
              userId: session.user.id,
              isRankedEligible: true,
              accuracy: { gte: MIN_MILESTONE_UNLOCK_ACCURACY },
            },
            _max: { wpm: true },
          }),
        ]);
        bestWpm = Math.max(
          pbAgg._max.bestWpm ?? 0,
          resultAgg._max.wpm ?? 0
        );
      } catch {
        bestWpm = 0;
      }
    }

    return {
      id: session.user.id,
      username: session.user.username || session.user.name || "typist",
      email: session.user.email ?? null,
      avatarUrl: session.user.image ?? null,
      ...(bestWpm !== undefined ? { bestWpm } : {}),
    };
  } catch {
    return null;
  }
}
