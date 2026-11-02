import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

// Mock framework boundaries while exercising the actual TypeScript modules.
function load(file, mocks = {}, globals = {}) {
  const exports = {};
  const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  runInNewContext(outputText, {
    exports,
    Response,
    AbortSignal,
    process,
    require: (name) =>
      name in mocks
        ? mocks[name]
        : name === "@/components/Common/Spinner"
          ? load("components/Common/Spinner.tsx")
          : name === "@/components/Common/LinkButton"
            ? load("components/Common/LinkButton.tsx", {
                "next/link": {
                  default: ({ children, ...props }) =>
                    React.createElement("a", props, children),
                },
              })
            : require(name),
    ...globals,
  });
  return exports;
}

const navigation = {
  redirect: (path) => {
    throw new Error(`redirect:${path}`);
  },
  notFound: () => {
    throw new Error("not-found");
  },
};

const profile = {
  id: 1,
  username: "alice",
  display_name: "Alice",
  bio: "Hello <script>world</script>",
  created_at: "2026-11-02T00:00:00Z",
  updated_at: "2026-11-02T00:00:00Z",
  onboarding_complete: true,
};

test("protected profile reads distinguish signed-out, incomplete, complete, and unavailable states", async () => {
  let response = () => Response.json(profile);
  const api = load("lib/server/profiles.ts", {
    "server-only": {},
    react: { cache: (fn) => fn },
    "next/navigation": navigation,
    "./django": { forwardToDjango: async () => response() },
  });
  response = () => Response.json({}, { status: 401 });
  assert.equal(await api.getCurrentProfile(), null);
  await assert.rejects(
    api.requireProfile("/settings/profile"),
    /redirect:\/sign-in\?redirect_url=%2Fsettings%2Fprofile/,
  );
  response = () =>
    Response.json({ ...profile, username: null, onboarding_complete: false });
  await assert.rejects(
    api.requireOnboardedProfile("/dashboard"),
    /redirect:\/onboarding/,
  );
  response = () => Response.json(profile);
  assert.equal(
    (await api.requireOnboardedProfile("/dashboard")).username,
    "alice",
  );
  response = () => Response.json({}, { status: 502 });
  await assert.rejects(
    api.requireProfile("/profile"),
    /Unable to load your profile/,
  );
});

test("public profile reads encode usernames, avoid caching, and preserve missing/error distinctions", async () => {
  let status = 200;
  const api = load(
    "lib/server/profiles.ts",
    {
      "server-only": {},
      react: { cache: (fn) => fn },
      "next/navigation": navigation,
      "./django": {},
    },
    {
      fetch: async (url, options) => {
        assert.ok(url.endsWith("/api/users/alice%2Ftest"));
        assert.equal(options.cache, "no-store");
        return Response.json(profile, { status });
      },
    },
  );
  assert.equal((await api.getPublicProfile("alice/test")).username, "alice");
  status = 404;
  await assert.rejects(api.getPublicProfile("alice/test"), /not-found/);
  status = 503;
  await assert.rejects(
    api.getPublicProfile("alice/test"),
    /Unable to load this profile/,
  );
});

test("profile saves preserve validation errors and handle expired sessions and outages", async () => {
  let response = () => Response.json(profile);
  const api = load(
    "lib/profile-form.ts",
    {},
    {
      fetch: async (path, options) => {
        assert.equal(path, "/api/me");
        assert.equal(options.method, "PATCH");
        assert.equal(options.headers["Content-Type"], "application/json");
        assert.equal(options.body, '{"bio":"Hello"}');
        return response();
      },
    },
  );
  const save = () => api.saveProfile("/api/me", "PATCH", { bio: "Hello" });
  assert.equal((await save()).profile.username, "alice");
  response = () => Response.json({ bio: ["Too long."] }, { status: 400 });
  assert.equal((await save()).errors.bio, "Too long.");
  response = () => Response.json({}, { status: 401 });
  assert.equal((await save()).signedOut, true);
  response = () => Response.json({}, { status: 502 });
  assert.match((await save()).errors.detail, /Try again/);
  response = () => {
    throw new Error("offline");
  };
  assert.match((await save()).errors.detail, /connection/);
});

test("onboarding redirects completed users and otherwise shows its form", async () => {
  let currentProfile = {
    ...profile,
    username: null,
    onboarding_complete: false,
  };
  const Form = () => null;
  const { default: Page } = load("app/(auth)/onboarding/page.tsx", {
    "next/navigation": navigation,
    "@/components/Profile/OnboardingForm": { default: Form },
    "@/lib/server/profiles": { requireProfile: async () => currentProfile },
  });
  const child = Page().props.children;
  assert.equal((await child.type(child.props)).type, Form);
  currentProfile = profile;
  await assert.rejects(child.type(child.props), /redirect:\/dashboard/);
});

test("public profile follows the requested order and offers editing only to its owner", async () => {
  let currentProfile = profile;
  const { default: Page } = load("app/(site)/users/[username]/page.tsx", {
    "next/link": {
      default: ({ children, ...props }) =>
        React.createElement("a", props, children),
    },
    "@/components/Profile/ProfileAvatar": load(
      "components/Profile/ProfileAvatar.tsx",
      {
        "@clerk/nextjs": { useUser: () => ({ user: null }) },
        "next/image": {
          default: (props) =>
            React.createElement("img", {
              src: props.src,
              alt: props.alt,
              width: props.width,
              height: props.height,
            }),
        },
      },
    ),
    "@/lib/server/profiles": {
      getPublicProfile: async () => profile,
      getCurrentProfile: async () => currentProfile,
    },
  });
  async function render() {
    const child = Page({ params: Promise.resolve({ username: "alice" }) }).props
      .children.props.children;
    return renderToStaticMarkup(await child.type(child.props));
  }
  let html = await render();
  assert.match(html, /Edit profile/);
  assert.match(html, />Alice<\/h1>/);
  assert.match(html, /@alice/);
  assert.ok(html.indexOf("avatar") < html.indexOf("<h1"));
  assert.ok(html.indexOf("<h1") < html.indexOf("Hello"));
  assert.ok(html.indexOf("Hello") < html.indexOf("Playgrounds"));
  assert.match(html, /&lt;script&gt;/);
  currentProfile = { ...profile, id: 2, username: "bob" };
  assert.doesNotMatch(await render(), /Edit profile/);
  currentProfile = null;
  assert.doesNotMatch(await render(), /Edit profile/);
});

test("forms render labeled fields, immutable usernames, and content limits", () => {
  for (const name of ["OnboardingForm", "ProfileForm"]) {
    const { default: Form } = load(`components/Profile/${name}.tsx`, {
      "next/navigation": { useRouter: () => ({}) },
      "next/link": {
        default: ({ children, ...props }) =>
          React.createElement("a", props, children),
      },
      "@/lib/profile-form": {},
      "@/components/Common/Input": load("components/Common/Input.tsx"),
      "@/components/Common/Button": load("components/Common/Button.tsx"),
      "@/components/Common/Textarea": load("components/Common/Textarea.tsx"),
    });
    const html = renderToStaticMarkup(React.createElement(Form, { profile }));
    assert.match(html, /<form/);
    assert.match(html, /<label/);
    assert.match(html, /type="submit"/);
    if (name === "OnboardingForm") {
      assert.match(html, /Choose your username/);
      assert.match(html, /max-w-sm/);
    } else {
      assert.match(html, /readOnly=""/i);
      assert.match(html, /maxLength="500"/);
      assert.match(html, /Hello &lt;script&gt;world&lt;\/script&gt;/);
    }
  }
});

test("Dashboard navigation is visible only when signed in on desktop and mobile", () => {
  let signedIn = false;
  const Entry = ({ children, href }) =>
    React.createElement("a", { href }, children);
  const { default: DashboardLink } = load(
    "components/Navigation/DashboardLink.tsx",
    {
      "@clerk/nextjs": {
        Show: ({ children, when }) =>
          signedIn && when === "signed-in" ? children : null,
      },
      "./MobileNavEntry": { default: Entry },
      "./TopNavEntry": { default: Entry },
    },
  );
  for (const mobile of [false, true]) {
    signedIn = false;
    assert.equal(
      renderToStaticMarkup(React.createElement(DashboardLink, { mobile })),
      "",
    );
    signedIn = true;
    assert.match(
      renderToStaticMarkup(React.createElement(DashboardLink, { mobile })),
      /href="\/dashboard">Dashboard/,
    );
  }
});

test("shared buttons default to non-submitting and preserve explicit form attributes", () => {
  const { default: Button } = load("components/Common/Button.tsx");
  const html = renderToStaticMarkup(
    React.createElement(Button, null, "Continue"),
  );
  assert.match(html, /type="button"/);
  assert.doesNotMatch(html, /ring-/);
  for (const variant of ["neutral", "constructive", "destructive"]) {
    const action = renderToStaticMarkup(
      React.createElement(
        Button,
        {
          variant,
          type: "submit",
          disabled: true,
          name: "action",
          value: "save",
        },
        "Save",
      ),
    );
    assert.match(action, /type="submit"/);
    assert.match(action, /disabled=""/);
    assert.match(action, /name="action"/);
    assert.doesNotMatch(action, /variant="/);
  }
});

test("avatars use live Clerk photos for their owner and public photos for visitors", () => {
  const { default: Avatar } = load("components/Profile/ProfileAvatar.tsx", {
    "@clerk/nextjs": {
      useUser: () => ({
        user: { hasImage: true, imageUrl: "https://img.clerk.com/live" },
      }),
    },
    "next/image": {
      default: (props) =>
        React.createElement("img", { src: props.src, alt: props.alt }),
    },
  });
  const render = (isOwner, imageUrl) =>
    renderToStaticMarkup(
      React.createElement(Avatar, { username: "alice", isOwner, imageUrl }),
    );
  assert.match(
    render(true, "https://img.clerk.com/old"),
    /src="https:\/\/img.clerk.com\/live"/,
  );
  assert.match(
    render(false, "https://img.clerk.com/public"),
    /src="https:\/\/img.clerk.com\/public"/,
  );
  assert.doesNotMatch(render(false, null), /<img/);
});

test("profile saving redirects only after success and can save again when restored", async () => {
  const navigations = [];
  const pendingStates = [];
  let hookIndex = 0;
  let result = { errors: { bio: "Too long." } };
  const { default: Form } = load("components/Profile/ProfileForm.tsx", {
    react: {
      useState: (initial) => {
        const index = hookIndex++;
        return [
          initial,
          (value) => {
            if (index === 0) pendingStates.push(value);
          },
        ];
      },
      useRef: () => ({ current: false }),
    },
    "next/navigation": {
      useRouter: () => ({
        replace: (url) => navigations.push(url),
        refresh: () => navigations.push("refresh"),
      }),
    },
    "next/link": { default: () => null },
    "@/components/Common/Button": { default: () => null },
    "@/components/Common/Input": { default: () => null },
    "@/components/Common/Textarea": { default: () => null },
    "@/lib/profile-form": { saveProfile: async () => result },
  });
  const submit = Form({ profile }).props.onSubmit;
  await submit({ preventDefault() {} });
  assert.deepEqual(navigations, []);
  result = { profile, errors: {} };
  await submit({ preventDefault() {} });
  assert.deepEqual(navigations, ["/users/alice", "refresh"]);
  assert.equal(pendingStates.at(-1), false);
  // Reuse the same mounted form, as Next.js does when restoring a cached page.
  await submit({ preventDefault() {} });
  assert.deepEqual(navigations, [
    "/users/alice",
    "refresh",
    "/users/alice",
    "refresh",
  ]);
  assert.equal(pendingStates.at(-1), false);
});
