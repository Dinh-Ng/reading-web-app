"use client";
import React from "react";

interface ReadingSettingsProps {
  isOpen: boolean;
  onClose: () => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
}

export default function ReadingSettings({
  isOpen,
  onClose,
  fontSize,
  onFontSizeChange,
}: ReadingSettingsProps) {
  const handleReset = () => {
    onFontSizeChange(18);
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="animate-fadeIn fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Settings Popover */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cài đặt giao diện đọc truyện"
        className="animate-riseIn fixed bottom-20 left-4 right-4 z-50 ml-auto max-w-sm sm:bottom-20 sm:left-auto sm:right-6 sm:w-80"
      >
        <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-[var(--shadow-md)]">
          {/* Header */}
          <div className="mb-5 flex items-center justify-between">
            <h3 className="text-[15px] font-medium text-[var(--foreground)]">
              Cài đặt đọc
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--foreground-muted)] transition-colors hover:bg-[var(--surface-raised)] hover:text-[var(--foreground)]"
              aria-label="Đóng bảng cài đặt"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Font Size Control */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label htmlFor="font-size-slider" className="text-[13px] font-medium text-[var(--foreground-secondary)]">
                Cỡ chữ
              </label>
              <span className="text-[13px] font-medium text-[var(--foreground)] tabular-nums">
                {fontSize}px
              </span>
            </div>

            {/* Preset Buttons */}
            <div className="grid grid-cols-4 gap-2">
              {[15, 18, 20, 22].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => onFontSizeChange(size)}
                  className={`h-9 rounded-lg border text-[13px] font-medium tabular-nums transition-colors ${
                    fontSize === size
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--background)] text-[var(--foreground-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>

            {/* Slider */}
            <div className="pt-1">
              <input
                id="font-size-slider"
                type="range"
                min="14"
                max="26"
                step="1"
                value={fontSize}
                onChange={(e) => onFontSizeChange(Number(e.target.value))}
                className="reading-slider cursor-pointer"
                aria-valuemin={14}
                aria-valuemax={26}
                aria-valuenow={fontSize}
                aria-label="Thanh trượt kích thước chữ"
              />
              <div className="mt-2 flex justify-between text-[12px] text-[var(--foreground-muted)] tabular-nums">
                <span>14px</span>
                <span>18px</span>
                <span>26px</span>
              </div>
            </div>

            {/* Preview Box */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--background)] p-4">
              <p className="mb-2 text-[12px] text-[var(--foreground-muted)]">
                Xem trước
              </p>
              <p
                className="reading-content line-clamp-3 leading-[1.7] text-[var(--foreground)]"
                style={{ fontSize: `${fontSize}px` }}
              >
                Đêm trăng sáng tỏ, gió thổi nhè nhẹ qua từng tán lá. Đây là đoạn văn mẫu hiển thị cỡ chữ thực tế.
              </p>
            </div>

            {/* Reset Button */}
            <button
              type="button"
              onClick={handleReset}
              className="h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] text-[13px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-raised)]"
            >
              Đặt lại mặc định (18px)
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
