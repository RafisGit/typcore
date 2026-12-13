"use client";

import { useState } from "react";
import { sanitizeAvatarUrl } from "@/lib/oauth-service";

interface UserAvatarProps {
  src: string | null | undefined;
  username: string;
  sizeClassName?: string;
  textSizeClassName?: string;
  ringClassName?: string;
}

export function UserAvatar({
  src,
  username,
  sizeClassName = "h-6 w-6",
  textSizeClassName = "text-[11px]",
  ringClassName = "ring-1 ring-[var(--border-subtle)]",
}: UserAvatarProps) {
  const safeSrc = sanitizeAvatarUrl(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initial = (username.trim().slice(0, 1) || "T").toUpperCase();

  if (safeSrc && failedSrc !== safeSrc) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={safeSrc}
        alt={username}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(safeSrc)}
        className={`${sizeClassName} rounded-full object-cover ${ringClassName}`}
      />
    );
  }

  return (
    <span
      className={`flex ${sizeClassName} items-center justify-center rounded-full bg-[var(--main-color)] font-mono ${textSizeClassName} font-bold text-[var(--bg-color)]`}
    >
      {initial}
    </span>
  );
}
