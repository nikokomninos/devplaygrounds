"use client";

import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import SourcePreview from "./SourcePreview";
import styles from "./MarkdownPreview.module.css";

export default function MarkdownPreview({ value }: { value: string }) {
  return (
    <div className={styles.markdown}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        disallowedElements={["img"]}
        urlTransform={(value) => {
          try {
            const url = new URL(
              value,
              typeof window === "undefined"
                ? "http://localhost/"
                : window.location.origin + "/",
            );
            return ["http:", "https:"].includes(url.protocol) ? url.href : "";
          } catch {
            return "";
          }
        }}
        components={{
          code: ({ className, children }) =>
            /(?:^|\s)language-(?:cpp|c\+\+)(?:$|\s)/.test(className ?? "") ? (
              <SourcePreview source={String(children ?? "")} />
            ) : (
              <code className={className}>{children}</code>
            ),
          a: ({ href, children }) =>
            href ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
        }}
      >
        {value}
      </Markdown>
    </div>
  );
}
