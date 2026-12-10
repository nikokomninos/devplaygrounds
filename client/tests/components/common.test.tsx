import { createRef } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { Button } from "@/components/ui/button";
import ProfileAvatar from "@/components/Profile/ProfileAvatar";
import DashboardLink from "@/components/Navigation/DashboardLink";

const clerk = vi.hoisted(() => ({
  user: { hasImage: true, imageUrl: "https://img.clerk.com/live" },
}));

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ user: clerk.user }),
  useAuth: () => ({ isLoaded: false }),
}));

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

test("buttons default to non-submitting and preserve form attributes for every variant", () => {
  const { rerender } = render(<Button>Continue</Button>);
  expect(screen.getByRole("button")).toHaveAttribute("type", "button");

  for (const variant of ["default", "constructive", "destructive"] as const) {
    rerender(
      <Button
        variant={variant}
        type="submit"
        disabled
        name="action"
        value="save"
      >
        Save
      </Button>,
    );

    const button = screen.getByRole("button");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("type", "submit");
    expect(button).toHaveAttribute("name", "action");
    expect(button).not.toHaveAttribute("variant");
  }
});

test("avatars use the owner's live photo, visitors' public photo, and an error fallback", () => {
  const { container, rerender } = render(
    <ProfileAvatar
      username="alice"
      isOwner
      imageUrl="https://img.clerk.com/old"
    />,
  );

  expect(container.querySelector("img")).toHaveAttribute(
    "src",
    "https://img.clerk.com/live",
  );

  rerender(
    <ProfileAvatar
      username="alice"
      isOwner={false}
      imageUrl="https://img.clerk.com/public"
    />,
  );

  const image = container.querySelector("img")!;
  expect(image).toHaveAttribute("src", "https://img.clerk.com/public");
  fireEvent.error(image);
  expect(container.querySelector("img")).toBeNull();
  expect(screen.getByRole("img", { name: "alice's avatar" })).toBeVisible();
  rerender(<ProfileAvatar username="alice" isOwner={false} imageUrl={null} />);
  expect(container.querySelector("img")).toBeNull();
});

test.each([false, true])(
  "dashboard navigation respects sign-in state (mobile=%s)",
  async (mobile) => {
    const { rerender } = render(
      <DashboardLink mobile={mobile} initialSignedIn={false} />,
    );

    expect(
      screen.queryByRole("link", { name: "Dashboard" }),
    ).not.toBeInTheDocument();

    rerender(<DashboardLink mobile={mobile} initialSignedIn={true} />);
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Dashboard" })).toBeVisible(),
    );

    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
  },
);

test("React 19 ref props reach native controls and slotted buttons", () => {
  const input = createRef<HTMLInputElement>();
  const textarea = createRef<HTMLTextAreaElement>();
  const button = createRef<HTMLButtonElement>();
  render(
    <>
      <Input ref={input} aria-label="Name" />
      <Textarea ref={textarea} aria-label="Notes" />
      <Button asChild ref={button}>
        <button>Slotted action</button>
      </Button>
    </>,
  );

  expect(input.current).toBe(screen.getByLabelText("Name"));
  expect(textarea.current).toBe(screen.getByLabelText("Notes"));
  expect(button.current).toBe(
    screen.getByRole("button", { name: "Slotted action" }),
  );

  input.current?.focus();
  expect(input.current).toHaveFocus();
});

test.each(["compact", "small", "default"] as const)(
  "%s avatar loading keeps its identity and finishes the pulse on load or failure",
  async (size) => {
    const view = render(
      <ProfileAvatar
        username="alice"
        isOwner={false}
        imageUrl="https://img.clerk.com/first"
        size={size}
      />,
    );
    const avatar = screen.getByRole("img", { name: "alice's avatar" });
    expect(avatar).toHaveAttribute("aria-busy", "true");
    expect(avatar).toHaveClass("animate-pulse", "motion-reduce:animate-none");
    expect(
      screen.getByRole("status", { name: "Loading avatar" }),
    ).toHaveTextContent("Loading alice's avatar");

    fireEvent.load(view.container.querySelector("img")!);

    await waitFor(() => expect(avatar).toHaveAttribute("aria-busy", "false"));
    expect(avatar).not.toHaveClass("animate-pulse");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(view.container.querySelector("img")).toHaveClass(
      "opacity-100",
      "duration-150",
    );

    view.rerender(
      <ProfileAvatar
        username="alice"
        isOwner={false}
        imageUrl="https://img.clerk.com/second"
        size={size}
      />,
    );
    expect(avatar).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByRole("status", { name: "Loading avatar" }),
    ).toBeInTheDocument();
    fireEvent.error(view.container.querySelector("img")!);

    expect(view.container.querySelector("img")).toBeNull();
    await waitFor(() => expect(avatar).toHaveAttribute("aria-busy", "false"));
    expect(avatar).not.toHaveClass("animate-pulse");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(avatar.querySelector("svg")).toBeInTheDocument();

    view.rerender(
      <ProfileAvatar
        username="alice"
        isOwner={false}
        imageUrl={null}
        size={size}
      />,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(avatar.querySelector("svg")).toBeInTheDocument();
  },
);

test("owner photo changes restart loading and removing the live photo keeps the icon", async () => {
  const original = clerk.user;

  try {
    const view = render(
      <ProfileAvatar
        username="alice"
        isOwner
        imageUrl="https://img.clerk.com/public"
      />,
    );
    fireEvent.load(view.container.querySelector("img")!);
    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument(),
    );
    clerk.user = { hasImage: true, imageUrl: "https://img.clerk.com/updated" };
    view.rerender(
      <ProfileAvatar
        username="alice"
        isOwner
        imageUrl="https://img.clerk.com/public"
      />,
    );

    expect(view.container.querySelector("img")).toHaveAttribute(
      "src",
      clerk.user.imageUrl,
    );
    expect(
      screen.getByRole("status", { name: "Loading avatar" }),
    ).toBeInTheDocument();
    fireEvent.load(view.container.querySelector("img")!);
    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument(),
    );

    clerk.user = { hasImage: false, imageUrl: "" };
    view.rerender(
      <ProfileAvatar
        username="alice"
        isOwner
        imageUrl="https://img.clerk.com/public"
      />,
    );
    expect(view.container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "alice's avatar" }).querySelector("svg"),
    ).toBeInTheDocument();
  } finally {
    clerk.user = original;
  }
});
