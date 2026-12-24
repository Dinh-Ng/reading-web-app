"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

interface SiteHeaderProps {
  onOpenAddStory?: () => void;
}

export default function SiteHeader({ onOpenAddStory }: SiteHeaderProps) {
  const pathname = usePathname();
  const router = useRouter();

  // Hide the global site header on chapter reading pages so it doesn't clash with the reader toolbar
  if (pathname?.includes("/chapter/")) {
    return null;
  }

  const handleOpenAddStory = () => {
    if (onOpenAddStory) {
      onOpenAddStory();
    } else if (pathname === "/") {
      window.dispatchEvent(new CustomEvent("open-add-story"));
    } else {
      router.push("/?openAddStory=true");
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg px-1 py-1 text-[var(--foreground)] transition-colors hover:text-[var(--accent)]"
          aria-label="Truyện Chữ - Về trang chủ"
        >
          <svg
            className="h-4 w-4 shrink-0 text-[var(--accent)]"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={1.5}
              d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
            />
          </svg>
          <span className="font-serif text-[17px] font-medium tracking-tight">
            Truyện Chữ
          </span>
        </Link>

        <button
          type="button"
          onClick={handleOpenAddStory}
          aria-label="Thêm truyện mới"
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[var(--foreground)] px-3 text-[13px] font-medium text-[var(--surface)] transition-[opacity,transform] duration-150 ease-[var(--ease-out)] hover:opacity-90 active:scale-[0.98]"
        >
          <svg
            className="h-4 w-4 shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 5v14m7-7H5" />
          </svg>
          <span className="hidden sm:inline">Thêm truyện</span>
        </button>
      </div>
    </header>
  );
}
