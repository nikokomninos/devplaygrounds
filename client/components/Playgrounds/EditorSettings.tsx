"use client";

import { cn } from "@/lib/utils";
import { editorThemes } from "@/lib/editor-themes";
import { useState } from "react";
import { AnimatePresence } from "motion/react";
import { Switch } from "@/components/ui/switch";
import { Icon } from "@iconify/react/offline";
import settingsIcon from "@iconify-icons/tabler/settings";
import {
  TooltipProvider,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import Dialog from "@/components/Common/Dialog";
import { Select, SelectItem } from "@/components/ui/select";
import {
  defaultPreferences,
  useEditorPreferences,
} from "@/lib/use-editor-preferences";

export default function EditorSettings() {
  const [open, setOpen] = useState(false);
  const { preferences, update } = useEditorPreferences();

  return (
    <>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Editor settings"
              onClick={() => setOpen(true)}
            >
              <Icon icon={settingsIcon} width={15} height={15} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Editor settings</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <AnimatePresence>
        {open && (
          <Dialog
            title="Editor settings"
            onDismiss={() => setOpen(false)}
            className="max-w-sm gap-4 p-5 [&>h2]:mb-0"
          >
            <div className="flex flex-col gap-3 text-xs">
              <label className="flex items-center justify-between gap-4">
                Theme
                <Select
                  aria-label="Editor theme"
                  value={preferences.theme}
                  onValueChange={(value) =>
                    update({ ...preferences, theme: value })
                  }
                >
                  {Object.entries(editorThemes).map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </Select>
              </label>
              <label className="flex items-center justify-between gap-4">
                Indent width
                <Select
                  aria-label="Indent width"
                  value={preferences.tabSize}
                  onValueChange={(value) =>
                    update({
                      ...preferences,
                      tabSize: Number(value) as 2 | 4 | 8,
                    })
                  }
                >
                  {[2, 4, 8].map((size) => (
                    <SelectItem key={size} value={String(size)}>
                      {size} spaces
                    </SelectItem>
                  ))}
                </Select>
              </label>
              {(
                [
                  ["lineNumbers", "Line numbers"],
                  ["relativeLineNumbers", "Relative line numbers"],
                  ["minimap", "Minimap"],
                ] as const
              ).map(([field, label]) =>
                field === "relativeLineNumbers" &&
                !preferences.lineNumbers ? null : (
                  <label
                    key={field}
                    className={cn(
                      "flex min-h-6 items-center justify-between gap-4 pointer-coarse:min-h-8",
                      field === "relativeLineNumbers" && "pl-4",
                    )}
                  >
                    {label}
                    <Switch
                      checked={preferences[field]}
                      onCheckedChange={(checked) =>
                        update({ ...preferences, [field]: checked })
                      }
                    />
                  </label>
                ),
              )}

              <label className="flex items-center justify-between gap-4">
                Font size
                <Select
                  aria-label="Font size"
                  value={preferences.fontSize}
                  onValueChange={(value) =>
                    update({
                      ...preferences,
                      fontSize: Number(value),
                    })
                  }
                >
                  {Array.from({ length: 13 }, (_, index) => index + 12).map(
                    (size) => (
                      <SelectItem key={size} value={String(size)}>
                        {size}px
                      </SelectItem>
                    ),
                  )}
                </Select>
              </label>
              {(
                [
                  ["wordWrap", "Word wrap"],
                  ["vim", "Vim mode"],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex min-h-6 items-center justify-between gap-4 pointer-coarse:min-h-8"
                >
                  {label}
                  <Switch
                    checked={preferences[field]}
                    onCheckedChange={(checked) =>
                      update({ ...preferences, [field]: checked })
                    }
                  />
                </label>
              ))}
              <Button
                variant="destructive"
                className="mt-2 self-end"
                onClick={() => update(defaultPreferences)}
              >
                Restore defaults
              </Button>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </>
  );
}
