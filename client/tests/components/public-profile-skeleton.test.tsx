import { render, screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import PublicProfileSkeleton, {
  PublicProfileContent,
} from "@/components/Profile/PublicProfileSkeleton";

test("profile loading announces one status and keeps placeholder controls decorative", () => {
  render(<PublicProfileSkeleton />);

  const status = screen.getByRole("status", { name: "Loading public profile" });
  expect(status).toHaveTextContent("Loading public profile");
  expect(screen.getAllByRole("status")).toHaveLength(1);
  expect(status.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

test("loaded profile content replaces the loading status and remains visible on updates", async () => {
  const view = render(<PublicProfileSkeleton />);
  view.rerender(
    <PublicProfileContent>
      <h1>Public author</h1>
      <p>No published playgrounds on this page.</p>
    </PublicProfileContent>,
  );

  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.getByRole("heading", { name: "Public author" }),
    ).toBeVisible(),
  );
  expect(
    screen.getByText("No published playgrounds on this page."),
  ).toBeVisible();

  view.rerender(
    <PublicProfileContent>
      <h1>Updated author</h1>
    </PublicProfileContent>,
  );

  expect(screen.getByRole("heading", { name: "Updated author" })).toBeVisible();
});
