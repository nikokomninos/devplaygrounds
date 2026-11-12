import { metadataParts } from "@/lib/metadata-format";

export default function MetadataText({ value }: { value: string }) {
  return (
    <>
      {metadataParts(value).map((part, index) =>
        part.code ? (
          <code
            key={index}
            className="rounded-sm bg-secondary px-1 font-mono text-[0.9em] [overflow-wrap:anywhere] whitespace-pre-wrap text-secondary-foreground"
          >
            {part.text}
          </code>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
