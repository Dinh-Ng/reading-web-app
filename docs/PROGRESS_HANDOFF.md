# PROGRESS HANDOFF — `reading-app`

## 1. Snapshot Hệ thống & Git
- **Cập nhật lần cuối:** 2026-12-25 17:04 (+07:00)
- **Git Branch & Commit mới nhất:** `master` (đồng bộ với `origin/master`) — `7f634de` (`feat: sync font size state`)
  - 5 commit gần nhất: `7f634de` feat: sync font size state · `0c52785` refactor: optimize client-side rendering and hydration with requestAnimationFrame and Next.js router · `e18ea6c` Fix streak · `d462ae8` refactor: remove Supabase · `0f64df4` chore: upgrade project dependencies and update handoff docs
- **Uncommitted Changes (theo `git status` thực tế):**
  - Modified: `src/types/story.ts`, `src/lib/stories-cache.ts`, `src/app/page.tsx`, `src/app/story/[id]/page.tsx`, `src/app/story/[id]/chapter/[chapterId]/page.tsx`, `docs/PROGRESS_HANDOFF.md`
  - Không phát sinh `node_modules/` hay `package-lock.json`; `.pnp.cjs`/`.pnp.loader.mjs` do Yarn quản lý/gitignore và đã thêm vào `globalIgnores` của `eslint.config.mjs`.
- **Phiên bản các package chính sau nâng cấp:**
  - Core: `next` `^16.5.3` (từ `16.0.10`), `react` `^19.3.1` (từ `"latest"` / `19.2.1`), `react-dom` `^19.3.1` (từ `"latest"` / `19.2.1`), `babel-plugin-react-compiler` `1.0.0`, `@types/react` `^19.3.4`, `@types/react-dom` `^19.3.0`.
  - Styling/Lint/Tooling: `tailwindcss` `~4.2.4` (từ `4.1.17`), `@tailwindcss/postcss` `~4.2.4` (từ `4.1.17`), `eslint-config-next` `^16.5.3` (từ `"latest"` / `16.0.7`), `eslint` `^9.39.5` (từ `9.39.1`), `@types/node` `^20.19.43` (từ `20.19.25`), `typescript` `^5` (`5.9.3`).
  - Backend SDK: `firebase` `^13.5.1` (từ `12.6.0`).
- **Lưu ý môi trường:** Next.js `16.5.3` (App Router + React Compiler via `babel-plugin-react-compiler`), Tailwind CSS `4.2.4`, Yarn `3.8.7` (PnP).
  - **Webpack vs Turbopack:** `yarn next build --webpack` **pass (mã thoát 0)** (`✓ Compiled successfully in 2.4s`, `✓ Finished TypeScript in 1166ms`, `✓ Generating static pages using 7 workers (4/4) in 168ms`). `yarn next build --turbopack` **vẫn lỗi** trên Yarn 3.8.7 PnP (`Error: Could not find the Next.js package (next/package.json)`), nên tiếp tục giữ cờ `--webpack` trong `package.json`.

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
    chapterCount?: number;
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
  - Collection `stories`: Các field đang đọc/ghi gồm `title` (`string`), `createdBy` (`string` - Firebase UID, giữ optional để tương thích dữ liệu cũ), `createdAt` (`serverTimestamp()`), `updatedAt` (`serverTimestamp()` khi sửa truyện hoặc thêm/sửa/xóa chương), `author` (`string`, optional), `authorLink` (`string`, optional), `source` (`string`, optional), `chapterCount` (`number`, optional/denormalized — tự backfill cho dữ liệu cũ và cập nhật nguyên tử khi thêm/xóa chương).
  - Subcollection `stories/{storyId}/chapters`: Các field đang đọc/ghi gồm `title` (`string`), `content` (`string`), `index` (`number`, tự tăng `maxIndex + 1` khi tạo mới nếu bỏ trống).
  - Quy tắc phân quyền hiện tại: Repo **không có** `firestore.rules`, `firebase.json` hay file cấu hình bảo mật Firebase. Các thao tác CRUD hiện đang **tạm mở không xác thực phía client** (đã gỡ bỏ Firebase Auth và bỏ kiểm tra `canManage`; giữ `createdBy?: string` optional để tương thích dữ liệu cũ).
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
- **Trang chủ & Cache (`src/app/page.tsx`, `src/lib/stories-cache.ts`):** Fetch `stories` từ Firestore và đọc trực tiếp `story.chapterCount` (0 lệnh `getCountFromServer` khi mọi truyện đã có số lượng hợp lệ). Với truyện cũ chưa có `chapterCount` hợp lệ (`hasValidChapterCount`), fallback gọi song song `getCountFromServer` và best-effort lazy backfill `updateDoc(..., { chapterCount })` bọc trong `try/catch` (`console.warn` nếu lỗi như `permission-denied`, không chặn render). `updateCachedChapterCount(storyId, count)` đồng bộ cả `memoryCache.chapterCounts` lẫn `chapterCount` trên phần tử tương ứng trong `memoryCache.stories`. Trong `createStory`, ghi kèm `chapterCount: 0` (không truyền `createdBy`), xây `newCounts` mới từ danh sách hiện có (tránh refetch toàn collection), ép `newCounts.set(docRef.id, 0)` và `chapterCount: 0` trên object mới trước khi cập nhật state + `setCachedStories`. Giữ nguyên tìm kiếm `title`/`author`, sắp xếp `"default"`/`"lastRead"`, khôi phục cuộn (`reading_app_home_scroll`) và thông báo lỗi `permission-denied`.
- **Chi tiết truyện & CRUD (`src/app/story/[id]/page.tsx`):** Load `story` và toàn bộ subcollection `chapters` (sort theo `index` tăng dần, fallback `title`). Nếu `story.chapterCount` thiếu hoặc lệch với `chapters.length`, thực hiện best-effort `updateDoc` để tự sửa (`try/catch`, `console.warn` nếu lỗi). Khi thêm/xóa chương, dùng `writeBatch(db)` để tạo/xóa chapter doc đồng thời cập nhật `{ chapterCount: nextCount, updatedAt: serverTimestamp() }` (`nextCount = chapters.length + 1` hoặc `Math.max(0, chapters.length - 1)`, không dùng `increment`); chỉ cập nhật state, `updateCachedStory` và `updateCachedChapterCount` sau khi `batch.commit()` thành công. Giữ nguyên `isChapterDirty`, `QuickScrollButtons`, `deleteStory` (`router.push("/")`) và thông báo lỗi `permission-denied`.
- **Trình đọc chương & Tiến độ (`src/app/story/[id]/chapter/[chapterId]/page.tsx`, `src/lib/reading-progress.ts`):** `SiteHeader` tự ẩn trên route `/chapter/`. Load `story`, `chapter` hiện tại, có cờ `cancelled` trong `useEffect` để tránh ghi đè state khi chuyển chương nhanh. Kiểm tra `typeof idx === "number" && Number.isFinite(idx)` (xử lý đúng `index === 0`); khi hợp lệ, tìm `prevChapter`/`nextChapter` bằng 2 truy vấn đơn trường song song (`where("index", "<", idx), orderBy("index", "desc"), limit(1)` và `where("index", ">", idx), orderBy("index", "asc"), limit(1)` — không cần composite index). Khi `index` không hữu hạn, fallback tải toàn bộ `chapters` và sort client-side khớp với `story/[id]/page.tsx`. Lưu `ReadingProgress` khi mở chương, debounce `1000ms` khi cuộn và khi unmount; tự cuộn lại `scrollPosition` sau `500ms` nếu quay lại đúng `chapterId`. Render nội dung qua `ChapterContent` (hỗ trợ `**bold**`, `"dialogue"`, `##`, `>`, `---`/`***`/`___`) và `ReadingSettings` (`14–26px`).

## 4. Vấn đề tồn đọng & Nợ kỹ thuật (Known Issues & Tech Debt)
- **CRUD tạm mở không xác thực phía client & thiếu Firestore Rules:** Auth cũ đã bị gỡ và chưa có hệ thống auth thay thế. Nếu Firestore Security Rules trên Firebase Console vẫn yêu cầu `request.auth != null`, các thao tác thêm/sửa/xóa sẽ gặp lỗi `permission-denied` (đã hiển thị thông báo rõ cho người dùng). Phân trang danh sách truyện tạm hoãn để bảo toàn search `title`/`author` và sort `"Mới đọc"` client-side.
- **Lưu ý trường hợp trùng `index` chương:** Truy vấn điều hướng chương trước/sau dùng `<` / `>` đơn trường (để không cần composite index) nên sẽ bỏ qua nếu nhiều chương có chính xác cùng một giá trị `index`.
- **Các package giữ lại ở nhánh cũ do tương thích (sau task nâng cấp dependency):**
  - `tailwindcss` / `@tailwindcss/postcss` giữ ở `~4.2.4` (không lên `4.3.5`): `@tailwindcss/node@4.3.5` truyền option `conditions` vào `require()`, gây lỗi trên Yarn 3.8.7 PnP (`Error: Some options passed to require() aren't supported by PnP yet (conditions)`).
  - `typescript` giữ ở `^5` (`5.9.3`, không lên `7.1.2` / `6.0.3`): `eslint-config-next@16.5.3` khai báo `peerDependencies: { typescript: ">=4.8.4 <6.1.0" }`.
  - `eslint` giữ ở `^9.39.5` (không lên `10.17.0`): `eslint-plugin-react@^7.37.0` và `eslint-plugin-import@^2.32.0` bên trong `eslint-config-next@16.5.3` chỉ khai báo hỗ trợ tới `eslint` `^9`.
  - `@types/node` giữ ở `^20.19.43` (không lên `26.6.12`): khớp với `next@16.5.3` `engines.node >=20.9.0`.
  - `baseline-browser-mapping`: dependency gián tiếp — `next@16.5.3` đã kéo `2.11.46` (mới nhất), còn `browserslist@4.28.0` vẫn kéo `2.8.31` nên `yarn lint` vẫn in cảnh báo dữ liệu cũ; không thêm trực tiếp vào `package.json`.
- **Kết quả kiểm tra gần nhất:**
  - `yarn next build --webpack`: **Pass (mã thoát 0)** — `✓ Compiled successfully in 2.4s`, `✓ Finished TypeScript in 1166ms`, `✓ Collecting page data using 7 workers in 381ms`, `✓ Generating static pages using 7 workers (4/4) in 168ms`, `✓ Collecting build traces in 493ms`, `✓ Finalizing page optimization in 493ms` (routes: `/`, `/_not-found`, `/story/[id]`, `/story/[id]/chapter/[chapterId]`).
  - `yarn tsc --noEmit`: **Pass (mã thoát 0, 0 errors)**.
  - `yarn lint`: **Pass (mã thoát 0, 0 errors, 0 warnings)** — không thêm `eslint-disable` (chỉ còn cảnh báo dữ liệu cũ từ `baseline-browser-mapping` của `browserslist`).
  - `yarn next build --turbopack`: **Exit 1** — vẫn lỗi Yarn 3.8.7 PnP (`Error: Could not find the Next.js package (next/package.json)`).

## 5. Hàng đợi Công việc (Task Queue)
- **Đang thực hiện (`[IN PROGRESS]`):**
  - *(Trống)*
- **Cần làm tiếp (`[TODO]`):**
  - *(Trống)*
- **Đã hoàn thành (`[DONE]`):**
  - Sửa 3 vấn đề dữ liệu & điều hướng (`chapterCount` denormalized, khử N+1 query `getCountFromServer`, sửa cache `createStory`, và sửa điều hướng chương trước/sau không phụ thuộc `idx ± 1`): cập nhật `src/types/story.ts`, `src/lib/stories-cache.ts`, `src/app/page.tsx`, `src/app/story/[id]/page.tsx`, `src/app/story/[id]/chapter/[chapterId]/page.tsx`. `yarn lint` pass (`0 errors, 0 warnings`), `yarn tsc --noEmit` pass (`0 errors`), `yarn next build --webpack` pass (mã thoát `0`).
  - Sửa dứt điểm lỗi ESLint cuối cùng tại `src/components/ChapterContent.tsx:19:9` (`react-hooks/set-state-in-effect`): chuyển việc đọc `localStorage` (`reading-font-size`, khoảng `14`–`26`, mặc định `18`) sang `useSyncExternalStore` với `getFontSizeServerSnapshot` trả về `18`, `getFontSizeSnapshot` bọc `try/catch`, và `subscribeFontSize` lắng nghe cả event `storage` (đồng bộ giữa các tab) lẫn custom event `reading-font-size-change` (đồng bộ tức thì trong cùng tab). `yarn lint` pass (`0 errors, 0 warnings`), `yarn tsc --noEmit` pass (`0 errors`), `yarn next build --webpack` pass (mã thoát `0`).
  - Sửa toàn bộ lỗi ESLint trong phạm vi cho phép (`src/app/page.tsx`: 4 errors; `src/app/story/[id]/page.tsx`: 1 error + đổi `window.location.href = "/"` sang `router.push("/")` để giữ `memoryCache` và hết warning `@next/next/no-location-assign-relative-destination`; `eslint.config.mjs`: thêm `.pnp.cjs`, `.pnp.loader.mjs` vào `globalIgnores` để hết 14 warnings nhiễu). `yarn lint` giảm từ `21 problems (6 errors, 15 warnings)` xuống `1 problem (1 error, 0 warnings)` (chỉ còn `src/components/ChapterContent.tsx:19:9` ngoài scope).
  - Xóa hoàn toàn mã nguồn và dependency thừa của Supabase (`src/lib/supabase.ts`, `src/app/supabase-test/page.tsx`, thư mục `src/app/supabase-test/`, `@supabase/supabase-js` via `yarn remove`); `yarn next build --webpack` và `yarn tsc --noEmit` đều pass mã thoát `0`; đồng bộ lại `docs/PROGRESS_HANDOFF.md` (kể cả xóa mô tả `canManage` cũ).
  - Nâng cấp dependency theo 3 nhóm bằng Yarn 3.8.7 (PnP): `next` `16.0.10 -> ^16.5.3`, `react`/`react-dom` `"latest" (19.2.1) -> ^19.3.1`, `@types/react` `19.2.7 -> ^19.3.4`, `@types/react-dom` `19.2.3 -> ^19.3.0`, `tailwindcss`/`@tailwindcss/postcss` `4.1.17 -> ~4.2.4` (tránh lỗi PnP `conditions` ở `4.3.5`), `eslint-config-next` `"latest" (16.0.7) -> ^16.5.3`, `eslint` `9.39.1 -> ^9.39.5` (giữ nhánh 9 do peer dep plugin), `@types/node` `20.19.25 -> ^20.19.43`, `firebase` `12.6.0 -> ^13.5.1`; giữ `typescript` `^5` (`5.9.3`) và bỏ qua `@supabase/supabase-js`.
  - Gỡ hoàn toàn đăng nhập Google (Firebase Auth), tách nút "+ Thêm truyện" vào `src/components/SiteHeader.tsx`, mở CRUD truyện/chương không phụ thuộc đăng nhập ở `src/app/page.tsx` và `src/app/story/[id]/page.tsx`, dọn `src/lib/firebase.ts`, xóa `src/components/AuthButton.tsx` (giữ nguyên `createdBy?: string` optional trong `src/types/story.ts`).
  - `76d72d7`: Thêm xác nhận dirty state khi đóng modal thêm/sửa chương (`src/app/story/[id]/page.tsx`).
  - `e5c6d4a`: Thêm component `QuickScrollButtons` vào trang chi tiết truyện (`src/components/QuickScrollButtons.tsx`, `src/app/story/[id]/page.tsx`).
  - `5c07390`: Fix streak.

## 6. Giao thức đồng bộ (Agent Sync Protocol)
- **Quy tắc cho Antigravity:** Sau mỗi lần hoàn thành một task hoặc thay đổi cấu trúc file/schema, bắt buộc cập nhật lại Mục 1, Mục 3, Mục 4 và chuyển trạng thái task ở Mục 5 trong file `PROGRESS_HANDOFF.md` này trước khi kết thúc phiên làm việc.
- **Quy tắc nhận Spec:** Khi người dùng dán một khối `[TASK SPEC FROM ARCHITECT]`, hãy đọc kỹ phạm vi file, thực hiện đúng yêu cầu, kiểm tra lỗi TypeScript/ESLint (`yarn lint`), rồi cập nhật lại file này.
