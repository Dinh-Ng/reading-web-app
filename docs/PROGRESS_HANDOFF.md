# PROGRESS HANDOFF — `reading-app`

## 1. Snapshot Hệ thống & Git
- **Cập nhật lần cuối:** 2026-12-17 18:10 (+07:00)
- **Git Branch & Commit mới nhất:** `master` (đồng bộ với `origin/master`) — `5c07390` (`Fix streak`)
  - 5 commit gần nhất: `5c07390` Fix streak · `76d72d7` feat: add dirty state confirmation dialog when closing chapter modal · `e5c6d4a` feat: add QuickScrollButtons component to story detail page · `44e54c9` Fix streak · `bc13e64` Fix streak
- **Uncommitted Changes:**
  - Modified: `src/components/AuthButton.tsx` (chuyển `setPersistence(auth, browserLocalPersistence)` vào `useEffect` để `signInWithPopup` chạy trực tiếp trong user gesture call stack; thêm log `[Auth] starting signInWithPopup` / `[Auth] failed`), `docs/PROGRESS_HANDOFF.md`
- **Lưu ý môi trường:** Next.js `16.0.10` (App Router + React Compiler via `babel-plugin-react-compiler`), Tailwind CSS v4, Yarn 3.8.7 (PnP).

## 2. Data Schema & Client Storage
- **TypeScript Interfaces:**
  ```ts
  // src/types/story.ts
  export type Story = {
    id: string;
    title: string;
    createdBy?: string;
    createdAt?: unknown;
    updatedAt?: unknown;
    author?: string;
    authorLink?: string;
    source?: string;
  };

  export type Chapter = {
    id: string;
    title: string;
    content: string;
    index?: number;
  };

  // src/types/reading-progress.ts
  export interface ReadingProgress {
    chapterId: string;
    chapterTitle: string;
    chapterIndex?: number;
    timestamp: number;
    scrollPosition?: number;
  }
  ```
- **Cấu trúc Firestore:**
  - Collection `stories`: Các field đang đọc/ghi gồm `title` (`string`), `createdBy` (`string` - Firebase UID), `createdAt` (`serverTimestamp()`), `updatedAt` (`serverTimestamp()` khi sửa truyện hoặc thêm/sửa/xóa chương), `author` (`string`, optional), `authorLink` (`string`, optional), `source` (`string`, optional).
  - Subcollection `stories/{storyId}/chapters`: Các field đang đọc/ghi gồm `title` (`string`), `content` (`string`), `index` (`number`, tự tăng `maxIndex + 1` khi tạo mới nếu bỏ trống).
  - Quy tắc phân quyền hiện tại: Repo **không có** `firestore.rules`, `firebase.json` hay file cấu hình bảo mật Firebase. Quyền quản lý hiện chỉ kiểm tra phía client (`canManage = !!userId && !!story && story.createdBy === userId`).
- **Client Storage Keys:**
  - `localStorage`:
    - `reading-progress-{storyId}` (`src/lib/reading-progress.ts`): JSON string của `ReadingProgress`, tự động xóa nếu quá 30 ngày (`MAX_AGE_DAYS = 30`).
    - `reading-font-size` (`src/components/ChapterContent.tsx`): String số nguyên (`14`–`26`, mặc định `18`).
  - `sessionStorage`:
    - `reading_app_home_scroll` (`src/lib/stories-cache.ts`): String số nguyên lưu `window.scrollY` của trang chủ.
  - In-memory SPA cache (`src/lib/stories-cache.ts`): Biến `memoryCache` (`{ stories: Story[], chapterCounts: Map<string, number>, timestamp: number }`).

## 3. Trạng thái các Module chính
- **Xác thực (`src/components/AuthButton.tsx`):** Export component `HeaderRight` (nhúng trong `SiteHeader.tsx`). Cấu hình `setPersistence(auth, browserLocalPersistence)` trong `useEffect` khi mount (thay vì `await` ngay trước `signInWithPopup` làm mất user gesture khiến trình duyệt chặn popup). Trong `handleLogin`, gọi trực tiếp `signInWithPopup(auth, googleProvider)` trong call stack click, log `[Auth] starting signInWithPopup` và `[Auth] failed` kèm `code`/`message`, chỉ fallback sang `signInWithRedirect` khi gặp `auth/popup-blocked` hoặc `auth/operation-not-supported-in-this-environment`. Có guard `redirectCheckedRef` cho `getRedirectResult` tránh xử lý trùng khi React Strict Mode mount 2 lần, cập nhật `user` trực tiếp từ `result.user` và đồng bộ qua `onAuthStateChanged`, chống click đúp bằng `isSigningIn` / `isSigningOut`, và hiển thị lỗi rõ ràng ngay dưới nút auth mà không làm vỡ layout header. Giữ nguyên nút "Thêm truyện" (khi đã đăng nhập và có prop `onOpenAddStory`), avatar/tên user và nút Đăng xuất (`signOut`). `src/lib/firebase.ts` giữ nguyên singleton (`getApps().length > 0 ? getApp() : initializeApp(firebaseConfig)`).
- **Trang chủ & Cache (`src/app/page.tsx`, `src/lib/stories-cache.ts`):** Fetch `stories` từ Firestore, đếm số chương từng truyện bằng `getCountFromServer` rồi lưu vào `memoryCache`. Hỗ trợ tìm kiếm theo `title`/`author`, sắp xếp `"default"` ("Tất cả") hoặc `"lastRead"` ("Mới đọc" theo `reading-progress-*`), lưu/khôi phục vị trí cuộn (`reading_app_home_scroll`), và modal tạo truyện mới (kích hoạt qua event `open-add-story` hoặc query `?openAddStory=true`).
- **Chi tiết truyện & CRUD (`src/app/story/[id]/page.tsx`):** Load `story` và toàn bộ subcollection `chapters` (sort theo `index` tăng dần, fallback `title`). Hiển thị tiến độ đọc gần nhất, `QuickScrollButtons`, và CRUD truyện/chương cho chủ sở hữu (`canManage`), có hộp thoại xác nhận dirty state khi đóng modal chương (`isChapterDirty`). Đồng bộ cache qua `updateCachedStory`, `removeCachedStory`, `updateCachedChapterCount`.
- **Trình đọc chương & Tiến độ (`src/app/story/[id]/chapter/[chapterId]/page.tsx`, `src/lib/reading-progress.ts`):** `SiteHeader` tự ẩn trên route `/chapter/`. Load `story`, `chapter` hiện tại, và tìm `prevChapter`/`nextChapter` bằng `where("index", "==", idx ± 1)` (fallback load toàn bộ `chapters` `orderBy("index", "asc")` nếu `index == null`). Lưu `ReadingProgress` khi mở chương, debounce `1000ms` khi cuộn và khi unmount; tự cuộn lại `scrollPosition` sau `500ms` nếu quay lại đúng `chapterId`. Render nội dung qua `ChapterContent` (hỗ trợ `**bold**`, `"dialogue"`, `##`, `>`, `---`/`***`/`___`) và `ReadingSettings` (`14–26px`).

## 4. Vấn đề tồn đọng & Nợ kỹ thuật (Known Issues & Tech Debt)
- **N+1 Query đếm chương (`src/app/page.tsx`):** Khi `memoryCache` trống, fetch toàn bộ `stories` rồi gọi `Promise.all` với `getCountFromServer` cho từng truyện; chưa có phân trang.
- **Cache thiếu count khi tạo truyện mới (`src/app/page.tsx`):** `createStory` gọi lại `getDocs` và `setCachedStories(items, chapterCounts)` với `chapterCounts` cũ (chưa gán `0` cho truyện vừa tạo), khiến card mới hiển thị `"Đang tải..."` cho đến khi tải lại trang.
- **Điều hướng chương trước/sau dễ gãy (`src/app/story/[id]/chapter/[chapterId]/page.tsx`):** Query `where("index", "==", idx ± 1)` sẽ trả về `null` nếu các chương có `index` không liên tục (bị xóa hoặc nhập nhảy số).
- **Lỗi `yarn lint` và `yarn build` sẵn có ngoài scope:**
  - `yarn lint` báo 4 lỗi pre-existing ở các file ngoài scope (`src/app/supabase-test/page.tsx`: `@typescript-eslint/no-explicit-any`; `src/components/ChapterContent.tsx`: `react-hooks/set-state-in-effect` và `react/no-unescaped-entities`). Riêng `yarn eslint src/components/AuthButton.tsx` đạt 0 errors (1 warning pre-existing `@next/next/no-img-element`), `yarn tsc --noEmit` đạt 0 errors.
  - `yarn build` (Next.js 16.0.10 Turbopack) thất bại với lỗi cấu hình workspace root/PnP sẵn có (`We couldn't find the Next.js package (next/package.json) from the project directory: .../src/app`). Khi chạy `yarn next build --webpack` (giữ nguyên Yarn 3.8.7 PnP), bước compile + TypeScript (`✓ Compiled successfully in 4.3s`, `✓ Finished TypeScript in 1458.1ms`) pass, nhưng lệnh vẫn thoát với mã `1` ở bước prerender `/supabase-test` do `Error: supabaseUrl is required` (thiếu env `NEXT_PUBLIC_SUPABASE_URL` / code thừa ở `src/app/supabase-test/page.tsx`). Do đó chưa thêm `--webpack` vào `package.json`.
- **Thiếu bảo mật phía server (Firestore Rules):** Không có `firestore.rules` trong repo; mọi kiểm tra quyền sở hữu (`createdBy === userId`) hiện chỉ thực hiện ở client.
- **Mã thừa từ Supabase:** Tồn tại `src/lib/supabase.ts`, route `src/app/supabase-test/page.tsx` và package `@supabase/supabase-js` trong `package.json` dù ứng dụng dùng hoàn toàn Firebase.
- **Reload cứng khi xóa truyện (`src/app/story/[id]/page.tsx`):** `deleteStory` dùng `window.location.href = "/"` thay vì `router.push("/")`, làm mất `memoryCache`.

## 5. Hàng đợi Công việc (Task Queue)
- **Đang thực hiện (`[IN PROGRESS]`):**
  - *(Trống)*
- **Cần làm tiếp (`[TODO]`):**
  - *(Chờ Architect bổ sung specs)*
- **Đã hoàn thành (`[DONE]`):**
  - Sửa luồng đăng nhập Google trong `src/components/AuthButton.tsx` (chuyển sang `signInWithPopup` + `browserLocalPersistence`, fallback `signInWithRedirect` khi bị chặn popup, xử lý lỗi rõ ràng và guard `getRedirectResult`). Nguyên nhân code cũ: dùng `signInWithRedirect` làm luồng chính (dễ mất session khi trình duyệt chặn third-party storage/cookies), chưa gọi `setPersistence(auth, browserLocalPersistence)`, không guard `getRedirectResult` trước React Strict Mode, và nuốt lỗi không hiển thị ra UI.
  - `76d72d7`: Thêm xác nhận dirty state khi đóng modal thêm/sửa chương (`src/app/story/[id]/page.tsx`).
  - `e5c6d4a`: Thêm component `QuickScrollButtons` vào trang chi tiết truyện (`src/components/QuickScrollButtons.tsx`, `src/app/story/[id]/page.tsx`).
  - `5c07390`: Fix streak.

## 6. Giao thức đồng bộ (Agent Sync Protocol)
- **Quy tắc cho Antigravity:** Sau mỗi lần hoàn thành một task hoặc thay đổi cấu trúc file/schema, bắt buộc cập nhật lại Mục 1, Mục 3, Mục 4 và chuyển trạng thái task ở Mục 5 trong file `PROGRESS_HANDOFF.md` này trước khi kết thúc phiên làm việc.
- **Quy tắc nhận Spec:** Khi người dùng dán một khối `[TASK SPEC FROM ARCHITECT]`, hãy đọc kỹ phạm vi file, thực hiện đúng yêu cầu, kiểm tra lỗi TypeScript/ESLint (`yarn lint`), rồi cập nhật lại file này.
