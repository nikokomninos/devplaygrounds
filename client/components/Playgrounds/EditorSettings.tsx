"use client";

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
import Button from "@/components/Common/Button";
import Dialog from "@/components/Common/Dialog";
import Select from "@/components/Common/Select";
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
              <label className="flex min-h-11 items-center gap-2">
                <Switch
                  checked={preferences.wordWrap}
                  onCheckedChange={(checked) =>
                    update({ ...preferences, wordWrap: checked })
                  }
                />
                Word wrap
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <Switch
                  checked={preferences.vim}
                  onCheckedChange={(checked) =>
                    update({ ...preferences, vim: checked })
                  }
                />
                Vim mode
              </label>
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
