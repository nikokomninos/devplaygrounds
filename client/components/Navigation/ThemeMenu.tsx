"use client";
import { useTheme } from "next-themes";
import { Icon } from "@iconify/react/offline";
import paletteIcon from "@iconify-icons/tabler/palette";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

export default function ThemeMenu() {
  const { setTheme } = useTheme();

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Choose theme"
          className="text-muted-foreground data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
        >
          <Icon icon={paletteIcon} width={15} height={15} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {["Light", "Dark", "System"].map((theme) => (
          <DropdownMenuItem
            key={theme}
            onSelect={() => setTheme(theme.toLowerCase())}
          >
            {theme}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
