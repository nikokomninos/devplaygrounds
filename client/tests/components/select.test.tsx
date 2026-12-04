import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { Select, SelectItem } from "@/components/ui/select";

test("exploring options leaves the value unchanged until committed", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <Select aria-label="Scope" value="all" onValueChange={change}>
      <SelectItem value="all">All</SelectItem>
      <SelectItem value="title">Title</SelectItem>
    </Select>,
  );
  await user.click(screen.getByRole("combobox", { name: "Scope" }));
  const list = screen.getByRole("listbox");
  await user.keyboard("{ArrowDown}");
  expect(change).not.toHaveBeenCalled();
  await user.click(within(list).getByRole("option", { name: "Title" }));
  expect(change).toHaveBeenCalledWith("title");
});

test("Escape cancels exploration and returns focus to the trigger", async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(
    <Select aria-label="Scope" value="all" onValueChange={change}>
      <SelectItem value="all">All</SelectItem>
      <SelectItem value="title">Title</SelectItem>
    </Select>,
  );
  const trigger = screen.getByRole("combobox", { name: "Scope" });
  await user.click(trigger);
  await user.keyboard("{End}{Escape}");
  expect(change).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(trigger).toHaveFocus());
});
