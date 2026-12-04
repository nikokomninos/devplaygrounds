import NotFound from "@/app/not-found";
import { shareMetadata } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Profile not found",
  "This profile is not available.",
  undefined,
  true,
);

export default NotFound;
