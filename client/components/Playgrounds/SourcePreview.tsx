import hljs from "highlight.js/lib/core";
import cpp from "highlight.js/lib/languages/cpp";
hljs.registerLanguage("cpp", cpp);

interface SourcePreviewProps {
  source: string;
}

export default function SourcePreview({ source }: SourcePreviewProps) {
  // highlight.js escapes source before adding its own token spans.
  return (
    <code
      className="text-foreground [&_.hljs-comment]:text-muted-foreground [&_:is(.hljs-keyword,.hljs-type,.hljs-meta)]:text-syntax-keyword [&_:is(.hljs-string,.hljs-number,.hljs-literal)]:text-syntax-value [&_:is(.hljs-title,.hljs-built_in)]:text-syntax-name"
      dangerouslySetInnerHTML={{
        __html: hljs.highlight(source, { language: "cpp" }).value,
      }}
    />
  );
}
