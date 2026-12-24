"use client";
import React from "react";

interface FloatingSettingsButtonProps {
  onClick: () => void;
}

export default function FloatingSettingsButton({
  onClick,
}: FloatingSettingsButtonProps) {
  return (
    <button
      onClick={onClick}
      type="button"
      className="group fixed bottom-6 right-6 z-30 flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-md)] transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-[var(--foreground-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)] active:scale-[0.97]"
      aria-label="Mở cài đặt đọc truyện"
      title="Cài đặt đọc"
    >
      <svg
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
        />
      </svg>
    </button>
  );
}
