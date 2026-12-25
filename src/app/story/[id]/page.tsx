"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { db } from "@/lib/firebase";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import type { Story, Chapter } from "@/types/story";
import { getReadingProgress } from "@/lib/reading-progress";
import type { ReadingProgress } from "@/types/reading-progress";
import {
  updateCachedStory,
  removeCachedStory,
  updateCachedChapterCount,
} from "@/lib/stories-cache";
import QuickScrollButtons from "@/components/QuickScrollButtons";

const hasValidChapterCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

const sortChapters = (list: Chapter[]): Chapter[] => {
  return [...list].sort((a, b) => {
    const ai = a.index ?? Number.MAX_SAFE_INTEGER;
    const bi = b.index ?? Number.MAX_SAFE_INTEGER;
    if (ai !== bi) return ai - bi;
    const at = a.title?.toString() ?? "";
    const bt = b.title?.toString() ?? "";
    return at.localeCompare(bt);
  });
};

export default function StoryPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [story, setStory] = useState<Story | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  // Story editing modal states
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [authorInput, setAuthorInput] = useState("");
  const [authorLinkInput, setAuthorLinkInput] = useState("");
  const [sourceInput, setSourceInput] = useState("");

  // Chapter management states
  const [isChapterModalOpen, setIsChapterModalOpen] = useState(false);
  const [chapterMode, setChapterMode] = useState<"create" | "edit">("create");
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterContent, setChapterContent] = useState("");
  const [chapterIndex, setChapterIndex] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dirty state tracking: snapshot of values when modal was opened
  const [initialChapterSnapshot, setInitialChapterSnapshot] = useState({ title: "", content: "", index: "" });
  const isChapterDirty =
    chapterTitle !== initialChapterSnapshot.title ||
    chapterContent !== initialChapterSnapshot.content ||
    chapterIndex !== initialChapterSnapshot.index;

  // Reading progress
  const [readingProgress, setReadingProgress] = useState<ReadingProgress | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        if (!db) {
          setLoading(false);
          return;
        }
        const ref = doc(db, "stories", id);
        const s = await getDoc(ref);
        let loadedStory: Story | null = null;
        if (s.exists()) {
          const data = s.data() as Omit<Story, "id">;
          loadedStory = { id: s.id, ...data };
          setStory(loadedStory);
        }
        const chCol = collection(db, "stories", id, "chapters");
        const snap = await getDocs(chCol);
        const list = sortChapters(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Chapter, "id">) }))
        );
        setChapters(list);

        if (
          loadedStory &&
          (!hasValidChapterCount(loadedStory.chapterCount) || loadedStory.chapterCount !== list.length)
        ) {
          updateCachedChapterCount(loadedStory.id, list.length);
          setStory({ ...loadedStory, chapterCount: list.length });
          try {
            await updateDoc(ref, { chapterCount: list.length });
          } catch (syncError) {
            console.warn(`[Firestore] Sync chapterCount failed for ${loadedStory.id}:`, syncError);
          }
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  // Load reading progress
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      setReadingProgress(getReadingProgress(id));
    });
    return () => cancelAnimationFrame(rafId);
  }, [id]);

  const getFirestoreErrorCode = (error: unknown): string => {
    if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") {
      return error.code;
    }
    return "";
  };

  const formatFirestoreError = (action: string, error: unknown): string => {
    const code = getFirestoreErrorCode(error);
    console.error(`[Firestore] ${action} failed:`, code || "unknown", error);
    if (code === "permission-denied") {
      return "Không có quyền thực hiện thao tác này (permission-denied). Vui lòng kiểm tra Firestore Security Rules.";
    }
    return code ? `Thao tác thất bại (${code}).` : "Thao tác thất bại. Vui lòng thử lại.";
  };

  const openStoryEditModal = () => {
    if (!story) return;
    setActionError(null);
    setTitleInput(story.title);
    setAuthorInput(story.author || "");
    setAuthorLinkInput(story.authorLink || "");
    setSourceInput(story.source || "");
    setIsStoryModalOpen(true);
  };

  const closeStoryModal = () => {
    setIsStoryModalOpen(false);
    setActionError(null);
    setTitleInput("");
    setAuthorInput("");
    setAuthorLinkInput("");
    setSourceInput("");
  };

  const saveStory = async () => {
    if (!story || !db) return;
    const newTitle = titleInput.trim();
    if (!newTitle) return;

    setActionError(null);
    const updates = {
      title: newTitle,
      author: authorInput.trim(),
      authorLink: authorLinkInput.trim(),
      source: sourceInput.trim(),
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(doc(db, "stories", story.id), updates);
      const { updatedAt: _ts, ...localUpdates } = updates;
      void _ts;
      setStory({ ...story, ...localUpdates, updatedAt: Date.now() });
      updateCachedStory(story.id, { ...localUpdates, updatedAt: Date.now() });
      closeStoryModal();
    } catch (error) {
      setActionError(formatFirestoreError("saveStory", error));
    }
  };

  const deleteStory = async () => {
    if (!story || !db) return;
    if (!confirm("Bạn có chắc chắn muốn xóa truyện này?")) return;

    setActionError(null);
    try {
      const storyRef = doc(db, "stories", story.id);
      const chSnap = await getDocs(collection(db, "stories", story.id, "chapters"));
      await Promise.all(chSnap.docs.map((d) => deleteDoc(doc(storyRef, "chapters", d.id))));
      await deleteDoc(storyRef);
      removeCachedStory(story.id);
      router.push("/");
    } catch (error) {
      const message = formatFirestoreError("deleteStory", error);
      setActionError(message);
      alert(message);
    }
  };

  const openCreateChapterModal = () => {
    setActionError(null);
    setChapterMode("create");
    setChapterTitle("");
    setChapterContent("");
    setChapterIndex("");
    setEditingChapterId(null);
    setInitialChapterSnapshot({ title: "", content: "", index: "" });
    setIsChapterModalOpen(true);
  };

  const openEditChapterModal = (chapter: Chapter) => {
    setActionError(null);
    setChapterMode("edit");
    setChapterTitle(chapter.title);
    setChapterContent(chapter.content);
    setChapterIndex(chapter.index?.toString() ?? "");
    setEditingChapterId(chapter.id);
    setInitialChapterSnapshot({
      title: chapter.title,
      content: chapter.content,
      index: chapter.index?.toString() ?? "",
    });
    setIsChapterModalOpen(true);
  };

  const closeChapterModal = (force = false) => {
    if (!force && isChapterDirty) {
      if (!confirm("Bạn có chắc muốn thoát? Mọi thay đổi chưa lưu sẽ bị mất.")) return;
    }
    setIsChapterModalOpen(false);
    setActionError(null);
    setChapterTitle("");
    setChapterContent("");
    setChapterIndex("");
    setEditingChapterId(null);
    setIsSubmitting(false);
    setInitialChapterSnapshot({ title: "", content: "", index: "" });
  };

  const createChapter = async () => {
    if (!story || !db || isSubmitting) return;
    const title = chapterTitle.trim();
    const content = chapterContent.trim();
    if (!title || !content) return;

    setActionError(null);
    setIsSubmitting(true);
    try {
      let index: number;
      if (chapterIndex.trim()) {
        index = parseInt(chapterIndex);
      } else {
        const maxIndex = chapters.reduce((max, ch) => {
          const idx = ch.index ?? -1;
          return idx > max ? idx : max;
        }, -1);
        index = maxIndex + 1;
      }

      const chapterData = { title, content, index };
      const chaptersRef = collection(db, "stories", story.id, "chapters");
      const newChapterRef = doc(chaptersRef);
      const nextCount = chapters.length + 1;

      const batch = writeBatch(db);
      batch.set(newChapterRef, chapterData);
      batch.update(doc(db, "stories", story.id), {
        chapterCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      const now = Date.now();
      const updatedChapters = sortChapters([
        ...chapters,
        { id: newChapterRef.id, ...chapterData },
      ]);
      setChapters(updatedChapters);
      setStory({ ...story, chapterCount: nextCount, updatedAt: now });
      updateCachedStory(story.id, { chapterCount: nextCount, updatedAt: now });
      updateCachedChapterCount(story.id, nextCount);
      closeChapterModal(true);
    } catch (e) {
      setActionError(formatFirestoreError("createChapter", e));
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateChapter = async () => {
    if (!story || !editingChapterId || !db || isSubmitting) return;
    const title = chapterTitle.trim();
    const content = chapterContent.trim();
    if (!title || !content) return;

    setActionError(null);
    setIsSubmitting(true);
    try {
      const updates: Partial<Chapter> = { title, content };
      if (chapterIndex.trim()) {
        updates.index = parseInt(chapterIndex);
      }

      const chapterRef = doc(db, "stories", story.id, "chapters", editingChapterId);
      await updateDoc(chapterRef, updates);
      await updateDoc(doc(db, "stories", story.id), { updatedAt: serverTimestamp() });

      const chaptersRef = collection(db, "stories", story.id, "chapters");
      const snap = await getDocs(chaptersRef);
      const list: Chapter[] = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Chapter, "id">) }));
      list.sort((a, b) => {
        const ai = a.index ?? Number.MAX_SAFE_INTEGER;
        const bi = b.index ?? Number.MAX_SAFE_INTEGER;
        if (ai !== bi) return ai - bi;
        const at = a.title?.toString() ?? "";
        const bt = b.title?.toString() ?? "";
        return at.localeCompare(bt);
      });
      setChapters(list);
      closeChapterModal(true);
    } catch (e) {
      setActionError(formatFirestoreError("updateChapter", e));
    } finally {
      setIsSubmitting(false);
    }
  };

  const deleteChapter = async (chapterId: string) => {
    if (!story || !db) return;
    if (!confirm("Bạn có chắc chắn muốn xóa chương này?")) return;

    setActionError(null);
    try {
      const chapterRef = doc(db, "stories", story.id, "chapters", chapterId);
      const nextCount = Math.max(0, chapters.length - 1);

      const batch = writeBatch(db);
      batch.delete(chapterRef);
      batch.update(doc(db, "stories", story.id), {
        chapterCount: nextCount,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      const now = Date.now();
      const updatedChapters = chapters.filter((c) => c.id !== chapterId);
      setChapters(updatedChapters);
      setStory({ ...story, chapterCount: nextCount, updatedAt: now });
      updateCachedStory(story.id, { chapterCount: nextCount, updatedAt: now });
      updateCachedChapterCount(story.id, nextCount);
    } catch (error) {
      const message = formatFirestoreError("deleteChapter", error);
      setActionError(message);
      alert(message);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[calc(100vh-56px)] items-center justify-center bg-[var(--background)]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-6 w-6 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
          <p className="text-[14px] text-[var(--foreground-secondary)]">Đang tải truyện</p>
        </div>
      </div>
    );
  }

  if (!story) {
    return (
      <div className="flex min-h-[calc(100vh-56px)] items-center justify-center bg-[var(--background)] px-4">
        <div className="text-center">
          <h2 className="font-serif text-[22px] font-medium text-[var(--foreground)]">
            Không tìm thấy truyện
          </h2>
          <Link
            href="/"
            className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--accent)] transition-colors hover:text-[var(--accent-hover)]"
          >
            Quay lại thư viện
          </Link>
        </div>
      </div>
    );
  }

  const hasValidProgress = Boolean(
    readingProgress && chapters.some((c) => c.id === readingProgress.chapterId)
  );

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        {/* Back Link */}
        <Link
          href="/"
          className="mb-6 inline-flex h-8 items-center gap-1.5 rounded-lg px-1 -ml-1 text-[13px] font-medium text-[var(--foreground-secondary)] transition-colors hover:text-[var(--foreground)]"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19l-7-7 7-7" />
          </svg>
          Thư viện
        </Link>

        {/* Story Header */}
        <section className="mb-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-sm)] sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div className="min-w-0 flex-1">
              <h1 className="font-serif text-[28px] font-medium leading-[1.2] tracking-tight text-[var(--foreground)] break-words sm:text-[34px]">
                {story.title}
              </h1>

              {(story.author || story.source) && (
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[var(--foreground-secondary)]">
                  {story.author && (
                    <span>
                      Tác giả:{" "}
                      {story.authorLink ? (
                        <a
                          href={story.authorLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-[var(--accent)] hover:underline"
                        >
                          {story.author}
                        </a>
                      ) : (
                        <span className="font-medium text-[var(--foreground)]">{story.author}</span>
                      )}
                    </span>
                  )}
                  {story.source && (
                    <span>
                      Nguồn: <span className="text-[var(--foreground)]">{story.source}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4 md:border-t-0 md:pt-0">
              <button
                type="button"
                onClick={openStoryEditModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-raised)]"
              >
                <svg className="h-4 w-4 text-[var(--foreground-muted)]" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Sửa truyện
              </button>
              <button
                type="button"
                onClick={deleteStory}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 text-[13px] font-medium text-[var(--negative)] transition-colors hover:border-[var(--negative)]/30 hover:bg-[var(--negative-soft)]"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Xóa truyện
              </button>
            </div>
          </div>

          {/* Continue Reading Callout */}
          {hasValidProgress && readingProgress && (
            <div className="mt-6 flex flex-col gap-4 rounded-lg border border-[var(--border)] border-l-2 border-l-[var(--accent)] bg-[var(--background)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-[var(--accent)]">
                  Đang đọc dở
                </p>
                <p className="mt-1 truncate font-serif text-[17px] font-medium text-[var(--foreground)]">
                  {readingProgress.chapterIndex != null ? `Chương ${readingProgress.chapterIndex}: ` : ""}
                  {readingProgress.chapterTitle}
                </p>
                <p className="mt-0.5 text-[12px] text-[var(--foreground-muted)] tabular-nums">
                  Cập nhật {new Date(readingProgress.timestamp).toLocaleDateString("vi-VN")}
                </p>
              </div>
              <Link
                href={`/story/${story.id}/chapter/${readingProgress.chapterId}`}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-[13px] font-medium text-[var(--accent-foreground)] transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--accent-hover)] active:scale-[0.98]"
              >
                Đọc tiếp
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
          )}
        </section>

        {/* Chapters Section */}
        <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
          <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] px-5 py-4 sm:px-6">
            <div className="flex items-baseline gap-2">
              <h2 className="font-serif text-[20px] font-medium text-[var(--foreground)]">
                Mục lục
              </h2>
              <span className="text-[13px] text-[var(--foreground-muted)] tabular-nums">
                {chapters.length} chương
              </span>
            </div>
            <button
              type="button"
              onClick={openCreateChapterModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--foreground)] px-3 text-[13px] font-medium text-[var(--surface)] transition-[opacity,transform] duration-150 ease-[var(--ease-out)] hover:opacity-90 active:scale-[0.98]"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 5v14m7-7H5" />
              </svg>
              Thêm chương
            </button>
          </div>

          {chapters.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <h3 className="font-serif text-[18px] font-medium text-[var(--foreground)]">
                Chưa có chương nào
              </h3>
              <p className="mt-1 text-[14px] text-[var(--foreground-secondary)]">
                Nhấn “Thêm chương” để thêm nội dung đầu tiên
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {chapters.map((c, index) => {
                const isReading = readingProgress?.chapterId === c.id;
                return (
                  <li
                    key={c.id}
                    className={`group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--background)] sm:px-6 ${
                      isReading ? "bg-[var(--accent-soft)]/50" : ""
                    }`}
                  >
                    <Link
                      href={`/story/${story.id}/chapter/${c.id}`}
                      className="flex min-w-0 flex-1 items-baseline gap-4 py-0.5"
                    >
                      <span className="w-8 shrink-0 text-right text-[13px] text-[var(--foreground-muted)] tabular-nums">
                        {c.index ?? index + 1}
                      </span>
                      <span className="min-w-0 flex-1 text-[15px] text-[var(--foreground)] transition-colors group-hover:text-[var(--accent)] break-words line-clamp-2">
                        {c.title}
                        {isReading && (
                          <span className="ml-2 inline-block align-middle text-[12px] font-medium text-[var(--accent)]">
                            Đang đọc
                          </span>
                        )}
                      </span>
                    </Link>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditChapterModal(c)}
                        aria-label={`Sửa chương ${c.title}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[var(--foreground-secondary)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)]"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                        <span className="hidden sm:inline">Sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteChapter(c.id)}
                        aria-label={`Xóa chương ${c.title}`}
                        className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-[var(--foreground-muted)] transition-colors hover:bg-[var(--negative-soft)] hover:text-[var(--negative)]"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        <span className="hidden sm:inline">Xóa</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      {/* Story Edit Modal */}
      {isStoryModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sửa thông tin truyện"
          className="animate-fadeIn fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={closeStoryModal}
        >
          <div
            className="animate-riseIn relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-[var(--shadow-md)] sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-serif text-[24px] font-medium leading-tight text-[var(--foreground)]">
                  Sửa thông tin truyện
                </h2>
                <p className="mt-1 text-[13px] text-[var(--foreground-secondary)]">
                  Cập nhật tiêu đề, tác giả và nguồn truyện
                </p>
              </div>
              <button
                type="button"
                onClick={closeStoryModal}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)]"
                aria-label="Đóng"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[var(--foreground)]">
                  Tiêu đề <span className="text-[var(--negative)]">*</span>
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="Nhập tiêu đề truyện"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 text-[14px] text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[var(--foreground)]">Tác giả</label>
                <input
                  type="text"
                  value={authorInput}
                  onChange={(e) => setAuthorInput(e.target.value)}
                  placeholder="Nhập tên tác giả"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 text-[14px] text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[var(--foreground)]">Link tác giả</label>
                <input
                  type="url"
                  value={authorLinkInput}
                  onChange={(e) => setAuthorLinkInput(e.target.value)}
                  placeholder="https://..."
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 text-[14px] text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[var(--foreground)]">Nguồn</label>
                <input
                  type="text"
                  value={sourceInput}
                  onChange={(e) => setSourceInput(e.target.value)}
                  placeholder="Nhập nguồn truyện"
                  className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 text-[14px] text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            {actionError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-3 py-2 text-[13px] text-[var(--negative)]"
              >
                {actionError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeStoryModal}
                className="h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-raised)]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={saveStory}
                disabled={!titleInput.trim()}
                className="h-10 rounded-lg bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--accent-foreground)] transition-[background-color,opacity,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chapter Modal */}
      {isChapterModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={chapterMode === "create" ? "Thêm chương mới" : "Sửa chương"}
          className="animate-fadeIn fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => closeChapterModal()}
        >
          <div
            className="animate-riseIn relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 shadow-[var(--shadow-md)] sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="font-serif text-[24px] font-medium leading-tight text-[var(--foreground)]">
                  {chapterMode === "create" ? "Thêm chương mới" : "Sửa chương"}
                </h2>
                <p className="mt-1 text-[13px] text-[var(--foreground-secondary)]">
                  {chapterMode === "create" ? "Nhập tiêu đề và nội dung chương" : "Cập nhật nội dung chương"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => closeChapterModal()}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)]"
                aria-label="Đóng"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_120px]">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--foreground)]">
                    Tiêu đề <span className="text-[var(--negative)]">*</span>
                  </label>
                  <input
                    type="text"
                    value={chapterTitle}
                    onChange={(e) => setChapterTitle(e.target.value)}
                    placeholder="Ví dụ: Khởi đầu mới"
                    className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 text-[14px] text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--foreground)]">
                    Số thứ tự
                  </label>
                  <input
                    type="number"
                    value={chapterIndex}
                    onChange={(e) => setChapterIndex(e.target.value)}
                    placeholder="Tự động"
                    className="h-10 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 text-[14px] tabular-nums text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[var(--foreground)]">
                  Nội dung <span className="text-[var(--negative)]">*</span>
                </label>
                <textarea
                  value={chapterContent}
                  onChange={(e) => setChapterContent(e.target.value)}
                  placeholder="Nhập nội dung chương truyện"
                  rows={12}
                  className="w-full resize-y rounded-lg border border-[var(--border-strong)] bg-[var(--background)] px-3 py-3 font-serif text-[15px] leading-relaxed text-[var(--foreground)] placeholder-[var(--foreground-muted)] transition-colors focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
            </div>

            {actionError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-[var(--negative)]/25 bg-[var(--negative-soft)] px-3 py-2 text-[13px] text-[var(--negative)]"
              >
                {actionError}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => closeChapterModal()}
                className="h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-raised)]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={chapterMode === "create" ? createChapter : updateChapter}
                disabled={!chapterTitle.trim() || !chapterContent.trim() || isSubmitting}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-[14px] font-medium text-[var(--accent-foreground)] transition-[background-color,opacity,transform] duration-150 ease-[var(--ease-out)] hover:bg-[var(--accent-hover)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent-foreground)]/30 border-t-[var(--accent-foreground)]" />
                    Đang lưu
                  </>
                ) : chapterMode === "create" ? (
                  "Thêm chương"
                ) : (
                  "Lưu thay đổi"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickScrollButtons />
    </div>
  );
}
