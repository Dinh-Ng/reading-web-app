# Tổng quan Codebase: `reading-app` (Truyện Chữ)

Ứng dụng web đọc và quản lý truyện chữ trực tuyến xây dựng bằng **Next.js (App Router)**, **React**, **Tailwind CSS v4**, sử dụng **Firebase (Firestore & Auth)** làm backend chính và lưu tiến độ/cài đặt đọc ở phía client (`localStorage` / `sessionStorage`).

---

## 1. Cây thư mục (Directory Tree)

```text
.
├── package.json                                  # Khai báo dependencies, scripts và Yarn 3 (PnP)
├── next.config.ts                                # Cấu hình Next.js (bật reactCompiler: true)
├── tsconfig.json                                 # Cấu hình TypeScript và path alias `@/*` -> `./src/*`
├── eslint.config.mjs                             # Cấu hình ESLint (Next.js core-web-vitals / TypeScript)
├── postcss.config.mjs                            # Cấu hình PostCSS cho Tailwind CSS v4
├── yarn.lock                                     # Lockfile của Yarn Berry (3.8.7)
├── .pnp.cjs / .pnp.loader.mjs                    # Runtime loader của Yarn Plug'n'Play
├── README.md / LICENSE                           # Tài liệu dự án và giấy phép
├── public/                                       # Tài nguyên tĩnh mặc định (SVG icons)
└── src/
    ├── app/                                      # Next.js App Router (routes & layouts)
    │   ├── layout.tsx                            # Root layout: font Inter, metadata, SiteHeader
    │   ├── globals.css                           # CSS toàn cục & cấu hình Tailwind CSS v4
    │   ├── favicon.ico                           # Icon trang web
    │   ├── page.tsx                              # Trang chủ (`/`): danh sách truyện, tìm kiếm, lọc, modal thêm truyện
    │   ├── story/
    │   │   └── [id]/
    │   │       ├── page.tsx                      # Trang chi tiết truyện (`/story/[id]`): danh sách chương, CRUD truyện/chương
    │   │       └── chapter/
    │   │           └── [chapterId]/
    │   │               └── page.tsx              # Trang đọc chương (`/story/[id]/chapter/[chapterId]`): nội dung, chuyển chương, lưu tiến độ
    │   └── supabase-test/
    │       └── page.tsx                          # Trang kiểm tra kết nối Supabase (`/supabase-test`)
    ├── components/                               # Các UI Client Components dùng chung
    │   ├── SiteHeader.tsx                        # Thanh điều hướng trên cùng (tự ẩn ở trang `/chapter/`)
    │   ├── AuthButton.tsx                        # Nút đăng nhập/đăng xuất Google (Firebase Auth) & nút "+ Thêm truyện"
    │   ├── ChapterContent.tsx                    # Render nội dung chương (format hội thoại/in đậm) + cỡ chữ
    │   ├── ReadingSettings.tsx                   # Popup cài đặt giao diện/cỡ chữ khi đọc
    │   ├── FloatingSettingsButton.tsx            # Nút nổi góc dưới phải để mở ReadingSettings
    │   └── QuickScrollButtons.tsx                # Nút cuộn nhanh lên đầu/xuống cuối trang
    ├── lib/                                      # Tầng dịch vụ, cấu hình SDK & tiện ích lưu trữ
    │   ├── firebase.ts                           # Khởi tạo Firebase App, Firestore (`db`), Auth (`auth`), GoogleAuthProvider
    │   ├── supabase.ts                           # Khởi tạo Supabase client (`supabase`)
    │   ├── stories-cache.ts                      # Cache danh sách truyện/số chương trong RAM & vị trí cuộn trong sessionStorage
    │   └── reading-progress.ts                   # Lưu/đọc/xóa tiến độ đọc từng truyện vào localStorage (TTL 30 ngày)
    └── types/                                    # Định nghĩa kiểu dữ liệu TypeScript
        ├── story.ts                              # Kiểu `Story` và `Chapter`
        └── reading-progress.ts                   # Kiểu `ReadingProgress`
```

---

## 2. Tech Stack & Dependencies

- **Ngôn ngữ:** TypeScript (`^5`)
- **Framework chính:** Next.js `16.0.10` (App Router, bật `reactCompiler: true` kèm `babel-plugin-react-compiler: 1.0.0`), React `latest` (`@types/react ^19`)
- **UI / Styling:** Tailwind CSS v4 (`tailwindcss ^4`, `@tailwindcss/postcss ^4`)
- **Quản lý State & Cache:**
  - React local state (`useState`, `useEffect`, `useMemo`)
  - In-memory cache (`src/lib/stories-cache.ts`) cho danh sách truyện và `sessionStorage` cho vị trí cuộn trang chủ
  - `localStorage` cho tiến độ đọc (`src/lib/reading-progress.ts`) và cỡ chữ (`reading-font-size` trong `ChapterContent.tsx`)
- **Database / Backend / Auth:**
  - **Firebase (`^12.6.0`):** Cloud Firestore (lưu `stories` và subcollection `chapters`) & Firebase Authentication (Google Sign-In)
  - **Supabase (`@supabase/supabase-js ^2.90.1`):** Đã khởi tạo client ở `src/lib/supabase.ts` và có route test `/supabase-test`, hiện chưa dùng cho luồng dữ liệu truyện chính
- **Package Manager:** Yarn `3.8.7` (Plug'n'Play)

### Scripts (`package.json`)
- `yarn dev`: Chạy development server (`next dev`)
- `yarn build`: Build production (`next build`)
- `yarn start`: Chạy server production (`next start`)
- `yarn lint`: Kiểm tra lint (`eslint`)

---

## 3. Kiến trúc & Luồng hoạt động chính

### Entry Points
- `src/app/layout.tsx`: Layout gốc, tải font `Inter`, thiết lập `<html lang="vi">`, bọc toàn bộ ứng dụng với `<SiteHeader />`.
- `src/app/globals.css`: Stylesheet gốc.
- `next.config.ts`: Bật React Compiler.
- **Router:** Next.js App Router tự động ánh xạ các thư mục trong `src/app/`.

### Routes / Pages & API Endpoints
| Route | File | Vai trò |
| :--- | :--- | :--- |
| `/` | `src/app/page.tsx` | Trang chủ: danh sách truyện, tìm kiếm theo tên/tác giả, lọc ("Tất cả" / "Mới đọc"), modal thêm truyện mới. |
| `/story/[id]` | `src/app/story/[id]/page.tsx` | Chi tiết truyện: metadata truyện, nút đọc tiếp, danh sách chương, modal sửa/xóa truyện và thêm/sửa chương. |
| `/story/[id]/chapter/[chapterId]` | `src/app/story/[id]/chapter/[chapterId]/page.tsx` | Trình đọc chương: hiển thị nội dung (`ChapterContent`), điều hướng chương trước/sau, tự lưu tiến độ đọc (ẩn `SiteHeader`). |
| `/supabase-test` | `src/app/supabase-test/page.tsx` | Kiểm tra cấu hình env và khởi tạo kết nối Supabase (`supabase.auth.getSession()`). |

- **API Endpoints:** Dự án **không có** Next.js API Routes (`src/app/api/*`). Mọi thao tác đọc/ghi dữ liệu được thực hiện trực tiếp từ Client Components qua Firebase SDK.

### Luồng dữ liệu chính
1. **Đọc & Ghi dữ liệu (Firestore):**
   - Dữ liệu lưu trên Firestore theo cấu trúc: collection `stories/{storyId}` và subcollection `stories/{storyId}/chapters/{chapterId}`.
   - Trang chủ fetch toàn bộ `stories` + đếm số chương bằng `getCountFromServer`, sau đó lưu vào RAM (`stories-cache.ts`) để tránh fetch lại khi điều hướng client-side.
2. **Xác thực người dùng (Firebase Auth):**
   - `AuthButton.tsx` xử lý đăng nhập Google bằng `signInWithRedirect` + `getRedirectResult` và theo dõi phiên qua `onAuthStateChanged`.
   - Khi đã đăng nhập (`userId !== null`), người dùng được phép thêm truyện mới và tạo/chỉnh sửa/xóa truyện & chương.
3. **Tiến độ đọc & Cài đặt cá nhân (Client Storage):**
   - Khi mở và cuộn ở trang đọc chương, `reading-progress.ts` lưu `{ chapterId, chapterTitle, chapterIndex, timestamp, scrollPosition }` vào `localStorage` dưới key `reading-progress-<storyId>` (tự động hết hạn sau 30 ngày).
   - Cỡ chữ đọc truyện được lưu vào `localStorage` dưới key `reading-font-size`.

---

## 4. Biến môi trường (Environment Variables)

Hiện chưa có file `.env.example` trong workspace. Dựa trên các tham chiếu `process.env.*` trong mã nguồn (`src/lib/firebase.ts`, `src/lib/supabase.ts`, `src/app/supabase-test/page.tsx`), ứng dụng sử dụng các biến sau:

| Tên biến | Mục đích sử dụng |
| :--- | :--- |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | API key của project Firebase |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Domain xác thực cho Firebase Auth |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | ID của project Firebase |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Storage bucket của Firebase |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Sender ID cho Firebase Messaging |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | App ID của ứng dụng Firebase |
| `NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID` | Measurement ID cho Firebase Analytics (tùy chọn) |
| `NEXT_PUBLIC_SUPABASE_URL` | URL của project Supabase (dùng trong `supabase.ts` & `/supabase-test`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anonymous key của Supabase (dùng trong `supabase.ts` & `/supabase-test`) |
