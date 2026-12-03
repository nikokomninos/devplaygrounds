import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { test as base, expect } from "@playwright/test";

const exec = promisify(execFile);
const cwd = resolve(__dirname, "../../..");

// Seed only disposable local records; never mutate a developer's profile.
export async function django(code: string) {
  await exec(
    "docker",
    [
      "compose",
      "-f",
      "docker-compose.dev.yml",
      "exec",
      "-T",
      "backend",
      "python",
      "manage.py",
      "shell",
      "-c",
      code,
    ],
    { cwd },
  );
}

export const test = base.extend<{ publicUsername: string }>({
  publicUsername: async ({}, provide) => {
    const username = `e2e_${randomUUID().replaceAll("-", "").slice(0, 20)}`;
    await django(
      `from api.models import User; User.objects.create(clerk_user_id='${username}', username='${username}', display_name='Browser Test', bio='Hello <script>world</script>')`,
    );

    try {
      await provide(username);
    } finally {
      await django(
        `from api.models import User; User.objects.filter(clerk_user_id='${username}').delete()`,
      );
    }
  },
});

export { expect };
