"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signIn, signOut } from "next-auth/react";
import type { AuthUserSummary, ConfiguredOAuthProviders } from "@/auth";
import { UserAvatar } from "./UserAvatar";

interface OAuthButtonsProps {
  providers: ConfiguredOAuthProviders;
  redirectTo?: string;
  onBeforeRedirect?: () => Promise<void> | void;
  compact?: boolean;
}

export function OAuthButtons({
  providers,
  redirectTo = "/",
  onBeforeRedirect,
  compact = false,
}: OAuthButtonsProps) {
  const [pendingProvider, setPendingProvider] = useState<
    "github" | "google" | null
  >(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOAuthSignIn = async (provider: "github" | "google") => {
    setErrorMsg(null);
    if (!providers[provider]) {
      setErrorMsg(
        `${provider === "github" ? "GitHub" : "Google"} sign-in is currently unavailable.`
      );
      return;
    }

    setPendingProvider(provider);
    try {
      await onBeforeRedirect?.();
      await signIn(provider, { redirectTo });
    } catch {
      setPendingProvider(null);
      setErrorMsg("Unable to start OAuth sign-in. Please try again.");
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className={`flex flex-wrap gap-2 ${compact ? "" : "sm:flex-row"}`}>
        <button
          type="button"
          data-testid="oauth-github"
          disabled={pendingProvider !== null}
          onClick={() => handleOAuthSignIn("github")}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-color)] px-3.5 py-2 font-mono text-xs font-medium text-[var(--text-color)] transition-colors hover:border-[var(--main-color)] hover:text-[var(--main-color)] disabled:opacity-50 cursor-pointer"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="currentColor"
            className="h-4 w-4"
          >
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
          </svg>
          <span>
            {pendingProvider === "github" ? "connecting..." : "GitHub"}
          </span>
        </button>

        <button
          type="button"
          data-testid="oauth-google"
          disabled={pendingProvider !== null}
          onClick={() => handleOAuthSignIn("google")}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-color)] px-3.5 py-2 font-mono text-xs font-medium text-[var(--text-color)] transition-colors hover:border-[var(--main-color)] hover:text-[var(--main-color)] disabled:opacity-50 cursor-pointer"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 18 18"
            fill="none"
            className="h-4 w-4"
          >
            <path
              fill="#EA4335"
              d="M9 3.48c1.69 0 2.83.73 3.48 1.34l2.54-2.48C13.46.89 11.43 0 9 0 5.48 0 2.44 2.02.96 4.96l2.91 2.26C4.6 5.05 6.62 3.48 9 3.48Z"
            />
            <path
              fill="#4285F4"
              d="M17.64 9.2c0-.74-.06-1.28-.19-1.84H9v3.34h4.96c-.1.83-.64 2.08-1.84 2.92l2.84 2.2c1.7-1.57 2.68-3.88 2.68-6.62Z"
            />
            <path
              fill="#FBBC05"
              d="M3.88 10.78A5.54 5.54 0 0 1 3.58 9c0-.62.11-1.22.29-1.78L.96 4.96A9.01 9.01 0 0 0 0 9c0 1.45.35 2.82.96 4.04l2.92-2.26Z"
            />
            <path
              fill="#34A853"
              d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.84-2.2c-.76.53-1.78.9-3.12.9-2.38 0-4.4-1.57-5.12-3.74L.97 13.04C2.45 15.98 5.48 18 9 18Z"
            />
          </svg>
          <span>
            {pendingProvider === "google" ? "connecting..." : "Google"}
          </span>
        </button>
      </div>

      {errorMsg && (
        <p className="font-mono text-[11px] text-[var(--error-color)]">
          {errorMsg}
        </p>
      )}
    </div>
  );
}

interface HeaderUserMenuProps {
  sessionUser: AuthUserSummary | null;
  providers: ConfiguredOAuthProviders;
  onFocusRestore?: () => void;
}

export function HeaderUserMenu({
  sessionUser,
  providers,
  onFocusRestore,
}: HeaderUserMenuProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handleOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        onFocusRestore?.();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMenuOpen(false);
        onFocusRestore?.();
      }
    };

    document.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleEscape, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleEscape, true);
    };
  }, [menuOpen, onFocusRestore]);

  if (sessionUser) {
    return (
      <div className="flex items-center gap-2">
        <Link
          href="/profile"
          data-testid="header-profile-link"
          className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-mono text-xs text-[var(--text-color)] transition-colors hover:bg-[var(--sub-alt-color)]"
        >
          <UserAvatar
            src={sessionUser.avatarUrl}
            username={sessionUser.username}
            sizeClassName="h-5 w-5"
            textSizeClassName="text-[10px]"
          />
          <span className="max-w-[110px] truncate">{sessionUser.username}</span>
        </Link>

        <button
          type="button"
          tabIndex={-1}
          data-testid="header-signout"
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => void signOut({ redirectTo: "/" })}
          title="Sign out"
          className="rounded-lg px-2 py-1.5 font-mono text-xs text-[var(--sub-color)] transition-colors hover:bg-[var(--sub-alt-color)] hover:text-[var(--text-color)] cursor-pointer"
        >
          sign out
        </button>
      </div>
    );
  }

  return (
    <div ref={menuRef} className="relative flex items-center gap-1.5">
      <Link
        href="/profile"
        data-testid="header-profile-link"
        className="rounded-lg px-2 py-1.5 font-mono text-xs text-[var(--sub-color)] transition-colors hover:bg-[var(--sub-alt-color)] hover:text-[var(--text-color)]"
      >
        profile
      </Link>

      <button
        type="button"
        tabIndex={-1}
        data-testid="header-signin-trigger"
        aria-expanded={menuOpen}
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => setMenuOpen((prev) => !prev)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sub-alt-color)] px-3 py-1.5 font-mono text-xs font-medium text-[var(--text-color)] ring-1 ring-[var(--border-subtle)] transition-colors hover:ring-[var(--main-color)] hover:text-[var(--main-color)] cursor-pointer"
      >
        <span>sign in</span>
      </button>

      {menuOpen && (
        <div
          data-testid="header-signin-menu"
          className="absolute right-0 top-full z-40 mt-2 w-64 rounded-xl border border-[var(--border-subtle)] bg-[var(--sub-alt-color)] p-3.5 shadow-xl"
        >
          <p className="mb-2.5 font-mono text-xs text-[var(--sub-color)]">
            sign in to save tests &amp; personal bests
          </p>
          <OAuthButtons providers={providers} redirectTo="/" compact />
        </div>
      )}
    </div>
  );
}
