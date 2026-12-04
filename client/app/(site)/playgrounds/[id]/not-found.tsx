import NotFound from "@/app/not-found";
import { shareMetadata } from "@/lib/share-metadata";

export const metadata = shareMetadata(
  "Playground not found",
  "This playground is not available.",
  undefined,
  true,
);

export default NotFound;
