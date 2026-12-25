# PROGRESS HANDOFF — `reading-app`

## 1. Snapshot Hệ thống & Git
- **Cập nhật lần cuối:** 2026-12-25 16:32 (+07:00)
- **Git Branch & Commit mới nhất:** `master` (đồng bộ với `origin/master`) — `0f64df4` (`chore: upgrade project dependencies and update handoff docs`)
  - 5 commit gần nhất: `0f64df4` chore: upgrade project dependencies and update handoff docs · `5c07390` Fix streak · `76d72d7` feat: add dirty state confirmation dialog when closing chapter modal · `e5c6d4a` feat: add QuickScrollButtons component to story detail page · `44e54c9` Fix streak
- **Uncommitted Changes (theo `git status` thực tế):**
  - Modified: `src/components/ChapterContent.tsx`, `docs/PROGRESS_HANDOFF.md`
  - Không phát sinh `node_modules/` hay `package-lock.json`; `.pnp.cjs`/`.pnp.loader.mjs` do Yarn quản lý/gitignore và đã thêm vào `globalIgnores` của `eslint.config.mjs`.
- **Phiên bản các package chính sau nâng cấp:**
  - Core: `next` `^16.5.3` (từ `16.0.10`), `react` `^19.3.1` (từ `"latest"` / `19.2.1`), `react-dom` `^19.3.1` (từ `"latest"` / `19.2.1`), `babel-plugin-react-compiler` `1.0.0`, `@types/react` `^19.3.4`, `@types/react-dom` `^19.3.0`.
  - Styling/Lint/Tooling: `tailwindcss` `~4.2.4` (từ `4.1.17`), `@tailwindcss/postcss` `~4.2.4` (từ `4.1.17`), `eslint-config-next` `^16.5.3` (từ `"latest"` / `16.0.7`), `eslint` `^9.39.5` (từ `9.39.1`), `@types/node` `^20.19.43` (từ `20.19.25`), `typescript` `^5` (`5.9.3`).
  - Backend SDK: `firebase` `^13.5.1` (từ `12.6.0`).
- **Lưu ý môi trường:** Next.js `16.5.3` (App Router + React Compiler via `babel-plugin-react-compiler`), Tailwind CSS `4.2.4`, Yarn `3.8.7` (PnP).
  - **Webpack vs Turbopack:** `yarn next build --webpack` **pass (mã thoát 0)** (`✓ Compiled successfully in 2.0s`, `✓ Finished TypeScript in 908ms`, `✓ Generating static pages using 7 workers (4/4) in 259ms`). `yarn next build --turbopack` **vẫn lỗi** trên Yarn 3.8.7 PnP (`Error: Could not find the Next.js package (next/package.json)`), nên tiếp tục giữ cờ `--webpack` trong `package.json`.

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
- **Trang chủ & Cache (`src/app/page.tsx`, `src/lib/stories-cache.ts`):** Fetch `stories` từ Firestore, đếm số chương từng truyện bằng `getCountFromServer` rồi lưu vào `memoryCache`. Hỗ trợ tìm kiếm theo `title`/`author`, sắp xếp `"default"` ("Tất cả") hoặc `"lastRead"` ("Mới đọc" theo `reading-progress-*`), lưu/khôi phục vị trí cuộn (`reading_app_home_scroll`), và modal tạo truyện mới không yêu cầu đăng nhập (không truyền `createdBy` vào payload `addDoc`; có bắt lỗi và hiển thị thông báo khi Firestore từ chối ghi như `permission-denied`).
- **Chi tiết truyện & CRUD (`src/app/story/[id]/page.tsx`):** Load `story` và toàn bộ subcollection `chapters` (sort theo `index` tăng dần, fallback `title`). Hiển thị tiến độ đọc gần nhất, `QuickScrollButtons`, và CRUD truyện/chương luôn khả dụng phía client (đã bỏ `canManage`), giữ nguyên hộp thoại xác nhận dirty state khi đóng modal chương (`isChapterDirty`). Đồng bộ cache qua `updateCachedStory`, `removeCachedStory`, `updateCachedChapterCount`, và có hiển thị/log lỗi rõ ràng nếu thao tác ghi/xóa Firestore ném lỗi (ví dụ `permission-denied`).
- **Trình đọc chương & Tiến độ (`src/app/story/[id]/chapter/[chapterId]/page.tsx`, `src/lib/reading-progress.ts`):** `SiteHeader` tự ẩn trên route `/chapter/`. Load `story`, `chapter` hiện tại, và tìm `prevChapter`/`nextChapter` bằng `where("index", "==", idx ± 1)` (fallback load toàn bộ `chapters` `orderBy("index", "asc")` nếu `index == null`). Lưu `ReadingProgress` khi mở chương, debounce `1000ms` khi cuộn và khi unmount; tự cuộn lại `scrollPosition` sau `500ms` nếu quay lại đúng `chapterId`. Render nội dung qua `ChapterContent` (hỗ trợ `**bold**`, `"dialogue"`, `##`, `>`, `---`/`***`/`___`) và `ReadingSettings` (`14–26px`).

## 4. Vấn đề tồn đọng & Nợ kỹ thuật (Known Issues & Tech Debt)
- **CRUD tạm mở không xác thực phía client & thiếu Firestore Rules:** Auth cũ đã bị gỡ và chưa có hệ thống auth thay thế. Nếu Firestore Security Rules trên Firebase Console vẫn yêu cầu `request.auth != null`, các thao tác thêm/sửa/xóa sẽ gặp lỗi `permission-denied` (đã hiển thị thông báo rõ cho người dùng).
- **N+1 Query đếm chương (`src/app/page.tsx`):** Khi `memoryCache` trống, fetch toàn bộ `stories` rồi gọi `Promise.all` với `getCountFromServer` cho từng truyện; chưa có phân trang.
- **Cache thiếu count khi tạo truyện mới (`src/app/page.tsx`):** `createStory` gọi lại `getDocs` và `setCachedStories(items, chapterCounts)` với `chapterCounts` cũ (chưa gán `0` cho truyện vừa tạo), khiến card mới hiển thị `"Đang tải..."` cho đến khi tải lại trang.
- **Điều hướng chương trước/sau dễ gãy (`src/app/story/[id]/chapter/[chapterId]/page.tsx`):** Query `where("index", "==", idx ± 1)` sẽ trả về `null` nếu các chương có `index` không liên tục (bị xóa hoặc nhập nhảy số).
- **Các package giữ lại ở nhánh cũ do tương thích (sau task nâng cấp dependency):**
  - `tailwindcss` / `@tailwindcss/postcss` giữ ở `~4.2.4` (không lên `4.3.5`): `@tailwindcss/node@4.3.5` truyền option `conditions` vào `require()`, gây lỗi trên Yarn 3.8.7 PnP (`Error: Some options passed to require() aren't supported by PnP yet (conditions)`).
  - `typescript` giữ ở `^5` (`5.9.3`, không lên `7.1.2` / `6.0.3`): `eslint-config-next@16.5.3` khai báo `peerDependencies: { typescript: ">=4.8.4 <6.1.0" }`.
  - `eslint` giữ ở `^9.39.5` (không lên `10.17.0`): `eslint-plugin-react@^7.37.0` và `eslint-plugin-import@^2.32.0` bên trong `eslint-config-next@16.5.3` chỉ khai báo hỗ trợ tới `eslint` `^9`.
  - `@types/node` giữ ở `^20.19.43` (không lên `26.6.12`): khớp với `next@16.5.3` `engines.node >=20.9.0`.
  - `baseline-browser-mapping`: dependency gián tiếp — `next@16.5.3` đã kéo `2.11.46` (mới nhất), còn `browserslist@4.28.0` vẫn kéo `2.8.31` nên `yarn lint` vẫn in cảnh báo dữ liệu cũ; không thêm trực tiếp vào `package.json`.
- **Kết quả kiểm tra gần nhất:**
  - `yarn next build --webpack`: **Pass (mã thoát 0)** — `✓ Compiled successfully in 2.0s`, `✓ Finished TypeScript in 908ms`, `✓ Collecting page data using 7 workers in 376ms`, `✓ Generating static pages using 7 workers (4/4) in 259ms`, `✓ Collecting build traces in 420ms`, `✓ Finalizing page optimization in 420ms` (routes: `/`, `/_not-found`, `/story/[id]`, `/story/[id]/chapter/[chapterId]`).
  - `yarn tsc --noEmit`: **Pass (mã thoát 0, 0 errors)**.
  - `yarn lint`: **Pass (mã thoát 0, 0 errors, 0 warnings)** — đã xử lý dứt điểm lỗi cuối tại `src/components/ChapterContent.tsx:19:9` (`react-hooks/set-state-in-effect`) bằng `useSyncExternalStore` mà không dùng `eslint-disable` (chỉ còn cảnh báo dữ liệu cũ từ `baseline-browser-mapping` của `browserslist`).
  - `yarn next build --turbopack`: **Exit 1** — vẫn lỗi Yarn 3.8.7 PnP (`Error: Could not find the Next.js package (next/package.json)`).

## 5. Hàng đợi Công việc (Task Queue)
- **Đang thực hiện (`[IN PROGRESS]`):**
  - *(Trống)*
- **Cần làm tiếp (`[TODO]`):**
  - *(Trống)*
- **Đã hoàn thành (`[DONE]`):**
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
