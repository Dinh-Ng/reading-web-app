"use client";
import React, { ReactNode, useState, useEffect } from "react";
import ReadingSettings from "./ReadingSettings";
import FloatingSettingsButton from "./FloatingSettingsButton";

interface ChapterContentProps {
  content: string;
}

export default function ChapterContent({ content }: ChapterContentProps) {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [fontSize, setFontSize] = useState(18);

  useEffect(() => {
    const savedFontSize = localStorage.getItem("reading-font-size");
    if (savedFontSize) {
      const parsed = Number(savedFontSize);
      if (!isNaN(parsed) && parsed >= 14 && parsed <= 26) {
        setFontSize(parsed);
      }
    }
  }, []);

  const handleFontSizeChange = (size: number) => {
    setFontSize(size);
    localStorage.setItem("reading-font-size", size.toString());
  };

  const processInlineFormatting = (line: string) => {
    const parts: (string | ReactNode)[] = [];
    let currentIndex = 0;

    // Combined regex to find both **text** (bold) and "text" (dialogue)
    const formattingPattern = /(\*\*(.*?)\*\*)|("(.*?)")/g;
    let match;
    let lastIndex = 0;

    while ((match = formattingPattern.exec(line)) !== null) {
      if (match.index > lastIndex) {
        parts.push(line.substring(lastIndex, match.index));
      }

      if (match[1]) {
        parts.push(
          <strong key={`bold-${currentIndex++}`} className="font-semibold text-[var(--foreground)]">
            {match[2]}
          </strong>
        );
      } else if (match[3]) {
        parts.push(
          <span key={`dialogue-${currentIndex++}`} className="text-[var(--foreground)]">
            &ldquo;{match[4]}&rdquo;
          </span>
        );
      }

      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < line.length) {
      parts.push(line.substring(lastIndex));
    }

    return parts.length > 0 ? parts : line;
  };

  const parseContent = (text: string) => {
    if (!text) return null;
    const lines = text.split("\n");
    const elements: ReactNode[] = [];

    lines.forEach((rawLine, index) => {
      const line = rawLine.trim();

      if (line === "---" || line === "***" || line === "___") {
        elements.push(
          <div key={`divider-${index}`} className="my-10 flex items-center justify-center gap-3" aria-hidden="true">
            <span className="h-px w-12 bg-[var(--border-strong)]" />
            <span className="h-1 w-1 rounded-full bg-[var(--foreground-muted)]" />
            <span className="h-px w-12 bg-[var(--border-strong)]" />
          </div>
        );
        return;
      }

      if (line.startsWith("##")) {
        const headerText = line.replace(/^#+\s*/, "");
        elements.push(
          <h2 key={`h2-${index}`} className="mt-10 mb-4 font-serif text-[22px] font-medium leading-[1.3] text-[var(--foreground)]">
            {headerText}
          </h2>
        );
        return;
      }

      if (line.startsWith(">")) {
        const quoteText = line.replace(/^>\s*/, "");
        elements.push(
          <blockquote
            key={`quote-${index}`}
            className="my-6 border-l-2 border-[var(--accent)] pl-4 py-1 text-[var(--foreground-secondary)]"
          >
            {processInlineFormatting(quoteText)}
          </blockquote>
        );
        return;
      }

      if (line) {
        const processedLine = processInlineFormatting(rawLine.trim());
        elements.push(
          <p key={`p-${index}`} className="mb-6 text-left leading-[1.85] sm:text-justify">
            {processedLine}
          </p>
        );
      }
    });

    return elements;
  };

  return (
    <div className="relative">
      <article
        className="reading-content select-text text-[var(--foreground)]"
        style={{ fontSize: `${fontSize}px` }}
      >
        {parseContent(content)}
      </article>

      <FloatingSettingsButton onClick={() => setIsSettingsOpen(true)} />

      <ReadingSettings
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        fontSize={fontSize}
        onFontSizeChange={handleFontSizeChange}
      />
    </div>
  );
}
