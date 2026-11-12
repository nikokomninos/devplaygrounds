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
import { NativeSelect as Select } from "@/components/ui/native-select";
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
          <Dialog title="Editor settings" onDismiss={() => setOpen(false)}>
            <div className="flex flex-col gap-4 text-xs">
              <label className="flex items-center justify-between gap-4">
                Theme
                <Select
                  aria-label="Editor theme"
                  value={preferences.theme}
                  onChange={(event) =>
                    update({ ...preferences, theme: event.target.value })
                  }
                >
                  {Object.entries(editorThemes).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="flex items-center justify-between gap-4">
                Indent width
                <Select
                  aria-label="Indent width"
                  value={preferences.tabSize}
                  onChange={(event) =>
                    update({
                      ...preferences,
                      tabSize: Number(event.target.value) as 2 | 4 | 8,
                    })
                  }
                >
                  {[2, 4, 8].map((size) => (
                    <option key={size} value={size}>
                      {size} spaces
                    </option>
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
                      "flex min-h-11 items-center gap-2",
                      field === "relativeLineNumbers" && "pl-4",
                    )}
                  >
                    <Switch
                      checked={preferences[field]}
                      onCheckedChange={(checked) =>
                        update({ ...preferences, [field]: checked })
                      }
                    />
                    {label}
                  </label>
                ),
              )}

              <label className="flex items-center justify-between gap-4">
                Font size
                <Select
                  aria-label="Font size"
                  value={preferences.fontSize}
                  onChange={(event) =>
                    update({
                      ...preferences,
                      fontSize: Number(event.target.value),
                    })
                  }
                >
                  {Array.from({ length: 13 }, (_, index) => index + 12).map(
                    (size) => (
                      <option key={size} value={size}>
                        {size}px
                      </option>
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
                <label key={field} className="flex min-h-11 items-center gap-2">
                  <Switch
                    checked={preferences[field]}
                    onCheckedChange={(checked) =>
                      update({ ...preferences, [field]: checked })
                    }
                  />
                  {label}
                </label>
              ))}
              <Button onClick={() => update(defaultPreferences)}>
                Restore defaults
              </Button>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </>
  );
}
