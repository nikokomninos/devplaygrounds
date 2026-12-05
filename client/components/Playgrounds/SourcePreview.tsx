import hljs from "highlight.js/lib/core";
import python from "highlight.js/lib/languages/python";
import javascript from "highlight.js/lib/languages/javascript";
import cpp from "highlight.js/lib/languages/cpp";
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("plaintext", () => ({
  name: "Plain text",
  contains: [],
}));
hljs.registerLanguage("python", python);
hljs.registerLanguage("javascript", javascript);

interface SourcePreviewProps {
  source: string;
  language?: string;
}

export default function SourcePreview({
  source,
  language = "cpp",
}: SourcePreviewProps) {
  // highlight.js escapes source before adding its own token spans.
  return (
    <code
      className="text-foreground [&_.hljs-comment]:text-muted-foreground [&_:is(.hljs-keyword,.hljs-type,.hljs-meta)]:text-syntax-keyword [&_:is(.hljs-string,.hljs-number,.hljs-literal)]:text-syntax-value [&_:is(.hljs-title,.hljs-built_in)]:text-syntax-name"
      dangerouslySetInnerHTML={{
        __html: hljs.highlight(source, {
          language: hljs.getLanguage(language) ? language : "plaintext",
        }).value,
      }}
    />
  );
}
