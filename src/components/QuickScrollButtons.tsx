"use client";

import { useEffect, useState } from "react";

interface QuickScrollButtonsProps {
  threshold?: number;
  className?: string;
}

export default function QuickScrollButtons({
  threshold = 300,
  className = "",
}: QuickScrollButtonsProps) {
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > threshold);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [threshold]);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const scrollToBottom = () => {
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "smooth",
    });
  };

  return (
    <aside
      aria-label="Điều hướng nhanh"
      className={`fixed bottom-6 right-6 z-40 flex flex-col items-end gap-2 ${className}`}
    >
      {showScrollTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Lên đầu trang"
          title="Lên đầu trang"
          className="animate-fadeIn flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-md)] transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)] active:scale-[0.97]"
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
              d="M5 10l7-7m0 0l7 7m-7-7v18"
            />
          </svg>
        </button>
      )}

      <button
        type="button"
        onClick={scrollToBottom}
        aria-label="Xuống cuối trang"
        title="Xuống cuối trang"
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground-secondary)] shadow-[var(--shadow-md)] transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)] active:scale-[0.97]"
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
            d="M19 14l-7 7m0 0l-7-7m7 7V3"
          />
        </svg>
      </button>
    </aside>
  );
}
