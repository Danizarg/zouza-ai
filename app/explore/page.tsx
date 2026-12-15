import { ExploreClient } from "@/components/search/explore-client";
import { getPublishedListings } from "@/lib/listings";

export default async function ExplorePage() {
  return <ExploreClient listings={await getPublishedListings()} />;
}
