import hljs from "highlight.js/lib/core";
import cpp from "highlight.js/lib/languages/cpp";
import styles from "./SourcePreview.module.css";
hljs.registerLanguage("cpp", cpp);
interface SourcePreviewProps {
  source: string;
}
export default function SourcePreview({ source }: SourcePreviewProps) {
  // highlight.js escapes source before adding its own token spans.
  return (
    <code
      className={styles.source}
      dangerouslySetInnerHTML={{
        __html: hljs.highlight(source || "// Empty source", { language: "cpp" })
          .value,
      }}
    />
  );
}
