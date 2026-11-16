/** Public discovery result contracts shared by Browse and search. */
import type { PlaygroundSummary } from "./playgrounds";
import type { PublicProfile } from "./profiles";

export interface DiscoveryPlayground extends PlaygroundSummary {
  author: { username: string; display_name: string; avatar_url: string | null };
  published_at: string;
  match: { field: string; text: string } | null;
}

export interface DiscoveryUser extends PublicProfile {
  published_playground_count: number;
}

export interface DiscoveryPage<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
}

export interface DiscoveryResults {
  playgrounds: DiscoveryPage<DiscoveryPlayground>;
  users: DiscoveryPage<DiscoveryUser>;
}
