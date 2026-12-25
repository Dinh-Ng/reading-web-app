"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { db } from "@/lib/firebase";
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import type { Chapter, Story } from "@/types/story";
import ChapterContent from "@/components/ChapterContent";
import { saveReadingProgress, getReadingProgress } from "@/lib/reading-progress";

export default function ChapterPage() {
  const { id, chapterId } = useParams<{ id: string; chapterId: string }>();
  const [story, setStory] = useState<Story | null>(null);
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [nextChapter, setNextChapter] = useState<Chapter | null>(null);
  const [prevChapter, setPrevChapter] = useState<Chapter | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setLoading(true);
      setPrevChapter(null);
      setNextChapter(null);

      try {
        if (!db) {
          if (!cancelled) setLoading(false);
          return;
        }
        const storyRef = doc(db, "stories", id);
        const s = await getDoc(storyRef);
        if (cancelled) return;
        if (s.exists()) setStory({ id: s.id, ...(s.data() as Omit<Story, "id">) });

        const chapRef = doc(storyRef, "chapters", chapterId);
        const c = await getDoc(chapRef);
        if (cancelled) return;
        if (c.exists()) {
          const current = { id: c.id, ...(c.data() as Omit<Chapter, "id">) } as Chapter;
          setChapter(current);
          const idx = current.index;
          const chCol = collection(storyRef, "chapters");

          if (typeof idx === "number" && Number.isFinite(idx)) {
            const [prevSnap, nextSnap] = await Promise.all([
              getDocs(query(chCol, where("index", "<", idx), orderBy("index", "desc"), limit(1))),
              getDocs(query(chCol, where("index", ">", idx), orderBy("index", "asc"), limit(1))),
            ]);
            if (cancelled) return;
            setPrevChapter(
              prevSnap.docs[0]
                ? ({ id: prevSnap.docs[0].id, ...(prevSnap.docs[0].data() as Omit<Chapter, "id">) } as Chapter)
                : null
            );
            setNextChapter(
              nextSnap.docs[0]
                ? ({ id: nextSnap.docs[0].id, ...(nextSnap.docs[0].data() as Omit<Chapter, "id">) } as Chapter)
                : null
            );
          } else {
            const allSnap = await getDocs(chCol);
            if (cancelled) return;
            const list = allSnap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<Chapter, "id">) } as Chapter))
              .sort((a, b) => {
                const ai = a.index ?? Number.MAX_SAFE_INTEGER;
                const bi = b.index ?? Number.MAX_SAFE_INTEGER;
                if (ai !== bi) return ai - bi;
                const at = a.title?.toString() ?? "";
                const bt = b.title?.toString() ?? "";
                return at.localeCompare(bt);
              });
            const pos = list.findIndex((x) => x.id === chapterId);
            setPrevChapter(pos > 0 ? list[pos - 1] : null);
            setNextChapter(pos >= 0 && pos < list.length - 1 ? list[pos + 1] : null);
          }
        } else {
          setChapter(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();

    return () => {
      cancelled = true;
    };
  }, [id, chapterId]);

  // Save reading progress when chapter loads and on scroll
  useEffect(() => {
    if (!chapter || !story) return;

    const savedProgress = getReadingProgress(id);
    const isReturningToSameChapter = savedProgress && savedProgress.chapterId === chapter.id;

    const saveProgress = (scrollPos?: number) => {
      saveReadingProgress(id, {
        chapterId: chapter.id,
        chapterTitle: chapter.title,
        chapterIndex: chapter.index,
        timestamp: Date.now(),
        scrollPosition: scrollPos ?? window.scrollY,
      });
    };

    if (!isReturningToSameChapter) {
      saveProgress(0);
    }

    let scrollTimeout: NodeJS.Timeout;
    const handleScroll = () => {
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        saveProgress();
      }, 1000);
    };

    window.addEventListener("scroll", handleScroll);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      clearTimeout(scrollTimeout);
      saveProgress();
    };
  }, [chapter, story, id]);

  // Restore scroll position AFTER content is loaded
  useEffect(() => {
    if (!chapter || loading) return;

    const savedProgress = getReadingProgress(id);
    const isReturningToSameChapter = savedProgress && savedProgress.chapterId === chapter.id;

    if (isReturningToSameChapter && savedProgress.scrollPosition) {
      const scrollToPosition = () => {
        window.scrollTo({
          top: savedProgress.scrollPosition!,
          behavior: "smooth",
        });
      };

      requestAnimationFrame(() => {
        setTimeout(scrollToPosition, 500);
      });
    }
  }, [chapter, loading, id]);

  const [readingPercent, setReadingPercent] = useState(0);

  useEffect(() => {
    const handleScrollProgress = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const currentProgress = (window.scrollY / totalHeight) * 100;
        setReadingPercent(Math.min(100, Math.max(0, currentProgress)));
      }
    };

    window.addEventListener("scroll", handleScrollProgress, { passive: true });
    return () => window.removeEventListener("scroll", handleScrollProgress);
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-6 w-6 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
          <p className="text-[14px] text-[var(--foreground-secondary)]">Đang tải chương</p>
        </div>
      </div>
    );
  }

  if (!chapter) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)] px-4">
        <div className="text-center">
          <h2 className="font-serif text-[22px] font-medium text-[var(--foreground)]">
            Không tìm thấy chương
          </h2>
          <Link
            href={`/story/${id}`}
            className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
          >
            Quay lại trang truyện
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* Sticky Reader Toolbar */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--background)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href={`/story/${id}`}
            className="flex min-w-0 items-center gap-1.5 rounded-lg px-1 -ml-1 py-1 text-[13px] font-medium text-[var(--foreground-secondary)] transition-colors hover:text-[var(--foreground)]"
            aria-label={`Về trang truyện ${story?.title || ""}`}
          >
            <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
            </svg>
            <span className="truncate max-w-[160px] sm:max-w-[280px] md:max-w-[360px]">
              {story?.title ?? "Truyện"}
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            {prevChapter ? (
              <Link
                href={`/story/${id}/chapter/${prevChapter.id}`}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-raised)]"
                aria-label="Chương trước"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
                </svg>
                <span className="hidden sm:inline">Trước</span>
              </Link>
            ) : (
              <div
                aria-disabled="true"
                className="inline-flex h-8 cursor-not-allowed items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 text-[13px] font-medium text-[var(--foreground-muted)] opacity-45"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
                </svg>
                <span className="hidden sm:inline">Trước</span>
              </div>
            )}

            {nextChapter ? (
              <Link
                href={`/story/${id}/chapter/${nextChapter.id}`}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[var(--foreground)] px-3 text-[13px] font-medium text-[var(--surface)] transition-opacity hover:opacity-90"
                aria-label="Chương sau"
              >
                <span className="hidden sm:inline">Sau</span>
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            ) : (
              <div
                aria-disabled="true"
                className="inline-flex h-8 cursor-not-allowed items-center gap-1 rounded-lg border border-[var(--border)] px-3 text-[13px] font-medium text-[var(--foreground-muted)] opacity-45"
              >
                <span className="hidden sm:inline">Sau</span>
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            )}
          </div>
        </div>

        {/* Reading Progress Ribbon */}
        <div className="h-[2px] w-full bg-transparent">
          <div
            className="h-full bg-[var(--accent)] transition-[width] duration-150 ease-[var(--ease-out)]"
            style={{ width: `${readingPercent}%` }}
          />
        </div>
      </header>

      <main className="mx-auto max-w-[720px] px-4 py-10 sm:px-6 sm:py-16">
        {/* Chapter Header */}
        <div className="mb-10 border-b border-[var(--border)] pb-8 text-center">
          <p className="text-[13px] font-medium text-[var(--accent)] tabular-nums">
            {chapter.index != null ? `Chương ${chapter.index}` : "Chương truyện"}
          </p>
          <h1 className="mt-2 font-serif text-[28px] font-medium leading-[1.2] tracking-tight text-[var(--foreground)] sm:text-[36px]">
            {chapter.title}
          </h1>
          {story && (
            <p className="mt-2 text-[14px] text-[var(--foreground-muted)]">
              {story.title}
            </p>
          )}
        </div>

        {/* Reading Surface */}
        <section className="mb-12 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-8 shadow-[var(--shadow-sm)] sm:px-10 sm:py-12">
          <ChapterContent content={chapter.content} />
        </section>

        {/* Bottom Navigation */}
        <nav aria-label="Chuyển chương" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {prevChapter ? (
            <Link
              href={`/story/${id}/chapter/${prevChapter.id}`}
              className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)]"
            >
              <svg className="h-4 w-4 shrink-0 text-[var(--foreground-muted)] transition-colors group-hover:text-[var(--foreground)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
              </svg>
              <div className="min-w-0 flex-1 text-left">
                <div className="text-[12px] text-[var(--foreground-muted)]">Chương trước</div>
                <div className="mt-0.5 line-clamp-1 font-serif text-[15px] font-medium text-[var(--foreground)] group-hover:text-[var(--accent)]">
                  {prevChapter.title}
                </div>
              </div>
            </Link>
          ) : (
            <div className="hidden items-center justify-center rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-[13px] text-[var(--foreground-muted)] sm:flex">
              Chương đầu tiên
            </div>
          )}

          {nextChapter ? (
            <Link
              href={`/story/${id}/chapter/${nextChapter.id}`}
              className="group flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4 transition-colors hover:border-[var(--accent)]/40 hover:bg-[var(--surface-raised)]"
            >
              <div className="min-w-0 flex-1 text-left sm:text-right">
                <div className="text-[12px] text-[var(--accent)]">Chương sau</div>
                <div className="mt-0.5 line-clamp-1 font-serif text-[15px] font-medium text-[var(--foreground)] group-hover:text-[var(--accent)]">
                  {nextChapter.title}
                </div>
              </div>
              <svg className="h-4 w-4 shrink-0 text-[var(--accent)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
              </svg>
            </Link>
          ) : (
            <div className="hidden items-center justify-center rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-[13px] text-[var(--foreground-muted)] sm:flex">
              Chương mới nhất
            </div>
          )}
        </nav>

        {/* Back to Story Link */}
        <div className="mt-8 text-center">
          <Link
            href={`/story/${id}`}
            className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium text-[var(--foreground-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)]"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            Mục lục toàn bộ chương
          </Link>
        </div>
      </main>
    </div>
  );
}
