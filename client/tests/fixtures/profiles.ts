import type { CurrentUser, PublicProfile } from "@/lib/profiles";

export const profile: CurrentUser = {
  id: 1,
  username: "alice",
  display_name: "Alice",
  bio: "Hello <script>world</script>",
  created_at: "2026-11-02T00:00:00Z",
  updated_at: "2026-11-02T00:00:00Z",
  onboarding_complete: true,
};

export const publicProfile: PublicProfile = {
  username: "alice",
  display_name: profile.display_name,
  bio: profile.bio,
  created_at: profile.created_at,
  avatar_url: null,
};
