"use client";

import { useState } from "react";
import { useTheme } from "next-themes";
import { AnimatePresence } from "motion/react";

import { Icon } from "@iconify/react/offline";
import paletteIcon from "@iconify-icons/tabler/palette";
import DropdownMenu from "../Common/DropdownMenu";
import DropdownMenuElement from "../Common/DropdownMenuElement";

/**
 * Displays a dropdown menu for selecting the theme.
 * Opens when the palette button is clicked and closes when a theme is selected
 */
export default function ThemeMenu() {
  const [isClicked, setIsClicked] = useState<boolean>(false);
  const { setTheme } = useTheme();
  const themes: string[] = ["Light", "Dark", "System"];

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="Choose theme"
        aria-expanded={isClicked}
        className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-md transition-opacity duration-75 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none ${isClicked ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}
        onClick={() => setIsClicked((prev) => !prev)}
      >
        <Icon icon={paletteIcon} width={16} height={16} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {isClicked && (
          <div className="absolute top-full right-0 z-50 pt-2">
            <DropdownMenu>
              {themes.map((theme) => (
                <DropdownMenuElement
                  key={theme}
                  onClick={() => {
                    setTheme(theme.toLowerCase());
                    setIsClicked(false);
                  }}
                >
                  {theme}
                </DropdownMenuElement>
              ))}
            </DropdownMenu>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
