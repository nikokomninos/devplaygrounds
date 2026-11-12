"use client";

import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import SourcePreview from "./SourcePreview";

export default function MarkdownPreview({ value }: { value: string }) {
  return (
    <div className="leading-[1.75] [overflow-wrap:anywhere] [&_:is(h1,h2,h3,h4)]:mt-[1.5em] [&_:is(h1,h2,h3,h4)]:mb-[0.6em] [&_:is(h1,h2,h3,h4)]:leading-[1.3] [&_:is(h1,h2,h3,h4)]:font-semibold [&_:is(p,ul,ol,pre,blockquote)]:my-[0.8em] [&_:is(th,td)]:border [&_:is(th,td)]:border-border [&_:is(th,td)]:px-3 [&_:is(th,td)]:py-[0.4rem] [&_:is(th,td)]:text-left [&_:is(ul,ol)]:pl-6 [&_:not(pre)>code]:rounded-sm [&_:not(pre)>code]:bg-secondary [&_:not(pre)>code]:px-[0.3em] [&_:not(pre)>code]:py-[0.1em] [&_:not(pre)>code]:text-secondary-foreground [&_a]:underline [&_a]:underline-offset-[3px] [&_a]:transition-opacity [&_a]:duration-150 motion-reduce:[&_a]:transition-none [&_a:focus-visible]:opacity-85 [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-ring [&_a:hover]:opacity-85 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_code]:font-mono [&_code]:text-[0.875em] [&_h1]:text-[1.75rem] [&_h2]:text-[1.4rem] [&_h3]:text-[1.15rem] [&_hr]:my-6 [&_hr]:border-border [&_ol]:list-decimal [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-secondary [&_pre]:p-4 [&_pre]:text-secondary-foreground [&_table]:block [&_table]:max-w-full [&_table]:border-collapse [&_table]:overflow-x-auto [&_ul]:list-disc [&>:first-child]:mt-0">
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
