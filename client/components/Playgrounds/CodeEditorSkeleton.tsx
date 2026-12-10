"use client";

import { useEditorPreferences } from "@/lib/use-editor-preferences";

/** Fills the editor panel during import and Monaco initialization. */
export default function CodeEditorSkeleton() {
  const { preferences } = useEditorPreferences();

  return (
    <div
      role="status"
      aria-label="Loading code editor"
      className="h-full min-h-0 w-full flex-1 overflow-hidden bg-card text-card-foreground"
    >
      <span className="sr-only">Loading code editor</span>
      <div
        aria-hidden="true"
        className="animate-pulse py-2 pr-4 pl-3 motion-reduce:animate-none"
      >
        {[
          "w-2/3",
          "w-1/2",
          "w-3/4",
          "ml-4 w-1/2",
          "ml-4 w-2/3",
          "ml-8 w-1/3",
          "ml-4 w-1/2",
          "w-1/4",
          "w-3/4",
          "ml-4 w-1/2",
          "ml-4 w-1/3",
          "w-1/4",
        ].map((width, index) => (
          <div key={index} className="flex h-5 items-center gap-4">
            {preferences.lineNumbers && (
              <span className="w-8 shrink-0 text-right font-mono text-xs text-muted-foreground">
                {index + 1}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className={`h-2.5 max-w-lg rounded-sm bg-muted ${width}`} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
