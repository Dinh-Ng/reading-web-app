"use client";
import Link from "next/link";
import { useEffect, useState, useMemo } from "react";
import { db } from "@/lib/firebase";
import {
  addDoc,
  collection,
  doc,
  getCountFromServer,
  getDocs,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";

import type { Story } from "@/types/story";
import { getAllReadingProgress } from "@/lib/reading-progress";
import type { ReadingProgress } from "@/types/reading-progress";
import {
  getCachedStories,
  setCachedStories,
  saveHomeScrollPosition,
  getHomeScrollPosition,
} from "@/lib/stories-cache";

const hasValidChapterCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

export default function Home() {
  const [stories, setStories] = useState<Story[]>(() => getCachedStories()?.stories ?? []);
  const [loading, setLoading] = useState(() => !getCachedStories());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [chapterCounts, setChapterCounts] = useState<Map<string, number>>(
    () => getCachedStories()?.chapterCounts ?? new Map()
  );
  const [readingProgress, setReadingProgress] = useState<Record<string, ReadingProgress>>({});
  const [nowTimestamp, setNowTimestamp] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<"default" | "lastRead">("default");
  const [searchQuery, setSearchQuery] = useState("");

  // Form fields
  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newAuthorLink, setNewAuthorLink] = useState("");
  const [newSource, setNewSource] = useState("");

  useEffect(() => {
    if (getCachedStories()) {
      return;
    }

    const run = async () => {
      try {
        if (!db) {
          setLoading(false);
          return;
        }
        const snap = await getDocs(collection(db, "stories"));
        const items: Story[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Story, "id">) }));

        const firestore = db;
        const newCounts = new Map<string, number>();
        const storiesMissingCount: Story[] = [];

        for (const story of items) {
          if (hasValidChapterCount(story.chapterCount)) {
            newCounts.set(story.id, story.chapterCount);
          } else {
            storiesMissingCount.push(story);
          }
        }

        if (storiesMissingCount.length > 0) {
          await Promise.all(
            storiesMissingCount.map(async (story) => {
              try {
                const chaptersRef = collection(firestore, "stories", story.id, "chapters");
                const countSnapshot = await getCountFromServer(chaptersRef);
                const count = countSnapshot.data().count;
                newCounts.set(story.id, count);
                story.chapterCount = count;

                // Best-effort lazy backfill for legacy stories without chapterCount
                try {
                  await updateDoc(doc(firestore, "stories", story.id), { chapterCount: count });
                } catch (backfillErr) {
                  console.warn(`[Firestore] Lazy backfill chapterCount failed for ${story.id}:`, backfillErr);
                }
              } catch {
                newCounts.set(story.id, 0);
              }
            })
          );
        }

        setStories(items);
        setChapterCounts(newCounts);
        setCachedStories(items, newCounts);
      } catch (err) {
        console.error("Error fetching stories:", err);
      } finally {
        setLoading(false);
      }
    };
    run();
  }, []);

  // Track scroll position
  useEffect(() => {
    const handleScroll = () => saveHomeScrollPosition(window.scrollY);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Restore scroll position
  useEffect(() => {
    if (!loading && stories.length > 0) {
      const savedScroll = getHomeScrollPosition();
      if (savedScroll > 0) {
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedScroll, behavior: "instant" as ScrollBehavior });
        });
      }
    }
  }, [loading, stories.length]);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setReadingProgress(getAllReadingProgress());
      setNowTimestamp(Date.now());
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  const createStory = async () => {
    if (!db) return;
    const title = newTitle.trim();
    if (!title) return;

    setSubmitError(null);
    const storyData: Omit<Story, "id" | "createdBy"> = {
      title,
      chapterCount: 0,
      createdAt: serverTimestamp(),
    };
    if (newAuthor.trim()) storyData.author = newAuthor.trim();
    if (newAuthorLink.trim()) storyData.authorLink = newAuthorLink.trim();
    if (newSource.trim()) storyData.source = newSource.trim();

    try {
      const firestore = db;
      const docRef = await addDoc(collection(firestore, "stories"), storyData);

      const newStory: Story = {
        id: docRef.id,
        title,
        chapterCount: 0,
        createdAt: Date.now(),
        ...(newAuthor.trim() ? { author: newAuthor.trim() } : {}),
        ...(newAuthorLink.trim() ? { authorLink: newAuthorLink.trim() } : {}),
        ...(newSource.trim() ? { source: newSource.trim() } : {}),
      };

      const nextStories = [...stories, newStory];
      const newCounts = new Map<string, number>();
      const missingIds: string[] = [];

      for (const s of stories) {
        if (hasValidChapterCount(s.chapterCount)) {
          newCounts.set(s.id, s.chapterCount);
        } else {
          const existingCount = chapterCounts.get(s.id);
          if (hasValidChapterCount(existingCount)) {
            newCounts.set(s.id, existingCount);
          } else {
            missingIds.push(s.id);
          }
        }
      }

      if (missingIds.length > 0) {
        await Promise.all(
          missingIds.map(async (storyId) => {
            try {
              const chaptersRef = collection(firestore, "stories", storyId, "chapters");
              const countSnapshot = await getCountFromServer(chaptersRef);
              newCounts.set(storyId, countSnapshot.data().count);
            } catch {
              newCounts.set(storyId, 0);
            }
          })
        );
      }

      newCounts.set(docRef.id, 0);

      setStories(nextStories);
      setChapterCounts(newCounts);
      setCachedStories(nextStories, newCounts);

      setNewTitle("");
      setNewAuthor("");
      setNewAuthorLink("");
      setNewSource("");
      setIsModalOpen(false);
    } catch (error: unknown) {
      const code =
        typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
          ? error.code
          : "";
      console.error("[Firestore] createStory failed:", code || "unknown", error);
      if (code === "permission-denied") {
        setSubmitError("Không có quyền thêm truyện mới (permission-denied). Vui lòng kiểm tra Firestore Security Rules.");
      } else {
        setSubmitError(code ? `Không thể thêm truyện (${code}).` : "Không thể thêm truyện. Vui lòng thử lại.");
      }
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSubmitError(null);
    setNewTitle("");
    setNewAuthor("");
    setNewAuthorLink("");
    setNewSource("");
  };

  const formatTimeAgo = (timestamp: number) => {
    if (nowTimestamp === null) return "";
    const diff = Math.floor((nowTimestamp - timestamp) / 1000);
    if (diff < 60) return "vừa xong";
    const mins = Math.floor(diff / 60);
    if (mins < 60) return `${mins} phút trước`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} giờ trước`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days} ngày trước`;
    return "lâu rồi";
  };

  const filteredAndSorted = useMemo(() => {
    let list = [...stories];
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (s) =>
          s.title?.toLowerCase().includes(q) ||
          s.author?.toLowerCase().includes(q)
      );
    }
    if (sortBy === "lastRead") {
      list.sort((a, b) => (readingProgress[b.id]?.timestamp || 0) - (readingProgress[a.id]?.timestamp || 0));
    }
    return list;
  }, [stories, searchQuery, sortBy, readingProgress]);

  useEffect(() => {
    const handleOpen = () => setIsModalOpen(true);
    window.addEventListener("open-add-story", handleOpen);

    let rafId: number | null = null;
    const params = new URLSearchParams(window.location.search);
    if (params.get("openAddStory") === "true") {
      window.history.replaceState({}, "", window.location.pathname);
      rafId = requestAnimationFrame(() => {
        setIsModalOpen(true);
      });
    }

    return () => {
      window.removeEventListener("open-add-story", handleOpen);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Library Header */}
        <section className="mb-8 border-b border-[var(--border)] pb-6">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="font-serif text-[32px] font-medium leading-[1.15] tracking-tight text-[var(--foreground)] sm:text-[36px]">
                Thư viện
              </h1>
              <p className="mt-2 text-[14px] text-[var(--foreground-secondary)]">
                {loading
                  ? "Đang tải danh sách truyện"
                  : searchQuery
                  ? `${filteredAndSorted.length} / ${stories.length} truyện khớp với “${searchQuery}”`
                  : `${stories.length} truyện đã lưu`}
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {/* Single Search Input */}
              <div className="relative w-full sm:w-72">
                <svg
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--foreground-muted)]"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  id="hero-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm truyện hoặc tác giả"
                  className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] pl-9 pr-8 text-[14px] text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-[var(--foreground-muted)] transition-colors hover:text-[var(--foreground)]"
                    aria-label="Xóa tìm kiếm"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>

              {/* Sort Control */}
              <div className="inline-flex h-9 shrink-0 items-center rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-0.5">
                {(["default", "lastRead"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setSortBy(tab);
                      setNowTimestamp(Date.now());
                    }}
                    className={`h-8 rounded-md px-3 text-[13px] font-medium transition-colors whitespace-nowrap ${
                      sortBy === tab
                        ? "bg-[var(--surface)] text-[var(--foreground)] shadow-[var(--shadow-sm)]"
                        : "text-[var(--foreground-secondary)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {tab === "default" ? "Tất cả" : "Mới đọc"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Content */}
        {loading ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center py-16">
            <div className="mb-4 h-6 w-6 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
            <p className="text-[14px] text-[var(--foreground-secondary)]">Đang tải danh sách truyện</p>
          </div>
        ) : stories.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-16 text-center">
            <h2 className="font-serif text-[20px] font-medium text-[var(--foreground)]">
              Chưa có truyện nào
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-[14px] text-[var(--foreground-secondary)]">
              Nhấn “Thêm truyện” ở góc trên bên phải để thêm truyện đầu tiên
            </p>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--foreground)] px-4 text-[14px] font-medium text-[var(--surface)] transition-[opacity,transform] duration-150 ease-[var(--ease-out)] hover:opacity-90 active:scale-[0.98]"
            >
              Thêm truyện đầu tiên
            </button>
          </div>
        ) : filteredAndSorted.length === 0 && searchQuery ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-6 py-12 text-center">
            <p className="text-[14px] text-[var(--foreground-secondary)]">
              Không tìm thấy truyện nào cho “{searchQuery}”
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="mt-3 text-[13px] font-medium text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
            >
              Xóa tìm kiếm
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAndSorted.map((s) => {
              const progress = readingProgress[s.id];
              const count = chapterCounts.get(s.id);
              return (
                <Link
                  key={s.id}
                  href={`/story/${s.id}`}
                  className="group flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-[var(--shadow-sm)] transition-[border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-[var(--border-strong)] hover:bg-[var(--surface)] sm:p-6"
                >
                  <div>
                    {/* Meta row */}
                    <div className="mb-3 flex items-center justify-between gap-2 text-[12px] text-[var(--foreground-muted)]">
                      <span className="truncate">
                        {progress ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--accent)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                            Đang đọc
                          </span>
                        ) : (
                          s.source || "Truyện chữ"
                        )}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {count !== undefined
                          ? count === 0
                            ? "0 chương"
                            : `${count} chương`
                          : "—"}
                      </span>
                    </div>

                    {/* Title */}
                    <h2 className="font-serif text-[19px] font-medium leading-[1.35] text-[var(--foreground)] line-clamp-2 transition-colors group-hover:text-[var(--accent)]">
                      {s.title}
                    </h2>

                    {/* Author */}
                    {s.author && (
                      <p className="mt-1.5 truncate text-[13px] text-[var(--foreground-secondary)]">
                        {s.author}
                      </p>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-3 text-[13px]">
                    <span className="text-[var(--foreground-muted)]">
                      {progress ? `Đọc ${formatTimeAgo(progress.timestamp)}` : "Chưa bắt đầu"}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--foreground)] transition-colors group-hover:text-[var(--accent)]">
                      {progress ? "Đọc tiếp" : "Mở"}
                      <svg className="h-4 w-4 transition-transform duration-150 ease-[var(--ease-out)] group-hover:translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
                      </svg>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>

      {/* Add Story Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Thêm truyện mới"
          className="animate-fadeIn fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={closeModal}
        >
          <div
            className="animate-riseIn relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-[var(--shadow-md)] sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-serif text-[24px] font-medium leading-tight text-[var(--foreground)]">
                  Thêm truyện mới
                </h2>
                <p className="mt-1 text-[13px] text-[var(--foreground-secondary)]">
                  Điền thông tin cơ bản để tạo truyện trong thư viện
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)]"
                aria-label="Đóng"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              {[
                { label: "Tiêu đề", required: true, value: newTitle, setter: setNewTitle, placeholder: "Nhập tiêu đề truyện", type: "text" },
                { label: "Tác giả", required: false, value: newAuthor, setter: setNewAuthor, placeholder: "Nhập tên tác giả", type: "text" },
                { label: "Link tác giả", required: false, value: newAuthorLink, setter: setNewAuthorLink, placeholder: "https://...", type: "url" },
                { label: "Nguồn", required: false, value: newSource, setter: setNewSource, placeholder: "Ví dụ: Sưu tầm, Tàng Thư Viện", type: "text" },
              ].map(({ label, required, value, setter, placeholder, type }) => (
                <div key={label}>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--foreground)]">
                    {label} {required && <span className="text-[var(--negative)]">*</span>}
                  </label>
                  <input
                    type={type}
                    value={value}
                    onChange={(e) => setter(e.target.value)}
                    placeholder={placeholder}
                    className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 text-[14px] text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-3 py-2 text-[13px] text-[var(--negative)]"
              >
                {submitError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeModal}
                className="h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-raised)]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={createStory}
                disabled={!newTitle.trim()}
                className="h-10 rounded-lg bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--accent-foreground)] transition-[background-color,opacity,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Thêm truyện
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
