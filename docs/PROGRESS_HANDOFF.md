# PROGRESS HANDOFF — `reading-app`

## 1. Snapshot Hệ thống & Git
- **Cập nhật lần cuối:** 2026-12-25 01:32 (+07:00)
- **Git Branch & Commit mới nhất:** `master` (đồng bộ với `origin/master`) — `5c07390` (`Fix streak`)
  - 5 commit gần nhất: `5c07390` Fix streak · `76d72d7` feat: add dirty state confirmation dialog when closing chapter modal · `e5c6d4a` feat: add QuickScrollButtons component to story detail page · `44e54c9` Fix streak · `bc13e64` Fix streak
- **Uncommitted Changes:**
  - Deleted: `src/components/AuthButton.tsx` (gỡ hoàn toàn tính năng đăng nhập Google / Firebase Auth).
  - Modified:
    - `src/components/SiteHeader.tsx` (gỡ `HeaderRight`, đặt trực tiếp nút "+ Thêm truyện" ở góc phải header).
    - `src/lib/firebase.ts` (xóa import `firebase/auth`, `auth`, `googleProvider`; giữ nguyên singleton app và export `db`).
    - `src/app/page.tsx` (bỏ `auth`/`userId`/`onAuthStateChanged`, mở modal thêm truyện không cần đăng nhập, bỏ field `createdBy` khỏi payload `addDoc`, thêm bắt lỗi + hiển thị `submitError` khi ghi Firestore thất bại).
    - `src/app/story/[id]/page.tsx` (bỏ `auth`/`userId`/`onAuthStateChanged` và điều kiện `canManage`, luôn cho phép sửa/xóa truyện và thêm/sửa/xóa chương, thêm bắt lỗi + hiển thị `actionError` khi thao tác Firestore thất bại).
    - `docs/PROGRESS_HANDOFF.md`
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
- **Xác thực:** **Đã gỡ bỏ hoàn toàn Firebase Auth / đăng nhập Google.** File `src/components/AuthButton.tsx` đã bị xóa; `src/lib/firebase.ts` chỉ còn khởi tạo singleton Firebase App và export `db` (`getFirestore(app)`). Các thao tác CRUD truyện/chương hiện đang **tạm mở không xác thực phía client** (giữ nguyên `createdBy?: string` optional trong `src/types/story.ts` để tương thích dữ liệu cũ).
- **Header (`src/components/SiteHeader.tsx`):** Tự ẩn trên các route `/chapter/`. Đặt trực tiếp nút "+ Thêm truyện" ở góc phải thanh header, kích hoạt modal qua prop `onOpenAddStory`, custom event `open-add-story` (khi đang ở `/`) hoặc query `?openAddStory=true` (khi ở trang khác).
- **Trang chủ & Cache (`src/app/page.tsx`, `src/lib/stories-cache.ts`):** Fetch `stories` từ Firestore, đếm số chương từng truyện bằng `getCountFromServer` rồi lưu vào `memoryCache`. Hỗ trợ tìm kiếm theo `title`/`author`, sắp xếp `"default"` ("Tất cả") hoặc `"lastRead"` ("Mới đọc" theo `reading-progress-*`), lưu/khôi phục vị trí cuộn (`reading_app_home_scroll`), và modal tạo truyện mới không yêu cầu đăng nhập (không truyền `createdBy` vào payload `addDoc`; có bắt lỗi và hiển thị thông báo khi Firestore từ chối ghi như `permission-denied`).
- **Chi tiết truyện & CRUD (`src/app/story/[id]/page.tsx`):** Load `story` và toàn bộ subcollection `chapters` (sort theo `index` tăng dần, fallback `title`). Hiển thị tiến độ đọc gần nhất, `QuickScrollButtons`, và CRUD truyện/chương luôn khả dụng phía client (đã bỏ `canManage`), giữ nguyên hộp thoại xác nhận dirty state khi đóng modal chương (`isChapterDirty`). Đồng bộ cache qua `updateCachedStory`, `removeCachedStory`, `updateCachedChapterCount`, và có hiển thị/log lỗi rõ ràng nếu thao tác ghi/xóa Firestore ném lỗi (ví dụ `permission-denied`).
- **Trình đọc chương & Tiến độ (`src/app/story/[id]/chapter/[chapterId]/page.tsx`, `src/lib/reading-progress.ts`):** `SiteHeader` tự ẩn trên route `/chapter/`. Load `story`, `chapter` hiện tại, và tìm `prevChapter`/`nextChapter` bằng `where("index", "==", idx ± 1)` (fallback load toàn bộ `chapters` `orderBy("index", "asc")` nếu `index == null`). Lưu `ReadingProgress` khi mở chương, debounce `1000ms` khi cuộn và khi unmount; tự cuộn lại `scrollPosition` sau `500ms` nếu quay lại đúng `chapterId`. Render nội dung qua `ChapterContent` (hỗ trợ `**bold**`, `"dialogue"`, `##`, `>`, `---`/`***`/`___`) và `ReadingSettings` (`14–26px`).

## 4. Vấn đề tồn đọng & Nợ kỹ thuật (Known Issues & Tech Debt)
- **CRUD tạm mở không xác thực phía client & thiếu Firestore Rules:** Auth cũ đã bị gỡ và chưa có hệ thống auth thay thế. Nếu Firestore Security Rules trên Firebase Console vẫn yêu cầu `request.auth != null`, các thao tác thêm/sửa/xóa sẽ gặp lỗi `permission-denied` (đã hiển thị thông báo rõ cho người dùng).
- **N+1 Query đếm chương (`src/app/page.tsx`):** Khi `memoryCache` trống, fetch toàn bộ `stories` rồi gọi `Promise.all` với `getCountFromServer` cho từng truyện; chưa có phân trang.
- **Cache thiếu count khi tạo truyện mới (`src/app/page.tsx`):** `createStory` gọi lại `getDocs` và `setCachedStories(items, chapterCounts)` với `chapterCounts` cũ (chưa gán `0` cho truyện vừa tạo), khiến card mới hiển thị `"Đang tải..."` cho đến khi tải lại trang.
- **Điều hướng chương trước/sau dễ gãy (`src/app/story/[id]/chapter/[chapterId]/page.tsx`):** Query `where("index", "==", idx ± 1)` sẽ trả về `null` nếu các chương có `index` không liên tục (bị xóa hoặc nhập nhảy số).
- **Kết quả kiểm tra gần nhất & lỗi `build` sẵn có ngoài scope:**
  - Grep `firebase/auth|AuthButton|HeaderRight|signInWith|getRedirectResult|googleProvider` trong `src/`: **0 kết quả**.
  - `yarn tsc --noEmit`: **Pass (mã thoát 0, 0 errors)**.
  - `yarn eslint src/components/SiteHeader.tsx src/lib/firebase.ts src/app/page.tsx "src/app/story/[id]/page.tsx"`: **Pass (mã thoát 0, 0 errors, 1 warning pre-existing `@typescript-eslint/no-unused-vars` cho `_ts` ở `src/app/story/[id]/page.tsx:139`)**.
  - `yarn next build --webpack`: Compile & TypeScript pass (`✓ Compiled successfully in 2.7s`, `✓ Finished TypeScript in 1374.8ms`), thoát mã `1` ở bước prerender `/supabase-test` do lỗi sẵn có `Error: supabaseUrl is required.` (ngoài scope).
- **Mã thừa từ Supabase:** Tồn tại `src/lib/supabase.ts`, route `src/app/supabase-test/page.tsx` và package `@supabase/supabase-js` trong `package.json` dù ứng dụng dùng hoàn toàn Firebase.
- **Reload cứng khi xóa truyện (`src/app/story/[id]/page.tsx`):** `deleteStory` dùng `window.location.href = "/"` thay vì `router.push("/")`, làm mất `memoryCache`.

## 5. Hàng đợi Công việc (Task Queue)
- **Đang thực hiện (`[IN PROGRESS]`):**
  - *(Trống)*
- **Cần làm tiếp (`[TODO]`):**
  - *(Chờ Architect bổ sung specs)*
- **Đã hoàn thành (`[DONE]`):**
  - Gỡ hoàn toàn đăng nhập Google (Firebase Auth), tách nút "+ Thêm truyện" vào `src/components/SiteHeader.tsx`, mở CRUD truyện/chương không phụ thuộc đăng nhập ở `src/app/page.tsx` và `src/app/story/[id]/page.tsx`, dọn `src/lib/firebase.ts`, xóa `src/components/AuthButton.tsx` (giữ nguyên `createdBy?: string` optional trong `src/types/story.ts`).
  - `76d72d7`: Thêm xác nhận dirty state khi đóng modal thêm/sửa chương (`src/app/story/[id]/page.tsx`).
  - `e5c6d4a`: Thêm component `QuickScrollButtons` vào trang chi tiết truyện (`src/components/QuickScrollButtons.tsx`, `src/app/story/[id]/page.tsx`).
  - `5c07390`: Fix streak.

## 6. Giao thức đồng bộ (Agent Sync Protocol)
- **Quy tắc cho Antigravity:** Sau mỗi lần hoàn thành một task hoặc thay đổi cấu trúc file/schema, bắt buộc cập nhật lại Mục 1, Mục 3, Mục 4 và chuyển trạng thái task ở Mục 5 trong file `PROGRESS_HANDOFF.md` này trước khi kết thúc phiên làm việc.
- **Quy tắc nhận Spec:** Khi người dùng dán một khối `[TASK SPEC FROM ARCHITECT]`, hãy đọc kỹ phạm vi file, thực hiện đúng yêu cầu, kiểm tra lỗi TypeScript/ESLint (`yarn lint`), rồi cập nhật lại file này.
