export interface PublicProfile {
  avatar_url: string | null;
  username: string;
  display_name: string;
  bio: string;
  created_at: string;
}

export interface CurrentUser extends Omit<
  PublicProfile,
  "username" | "avatar_url"
> {
  id: number;
  username: string | null;
  updated_at: string;
  onboarding_complete: boolean;
}
