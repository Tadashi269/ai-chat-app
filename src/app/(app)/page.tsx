import { NewThread } from "@/components/new-thread";
import { searchConfigured } from "@/lib/search";

export default function HomePage() {
  return <NewThread canSearch={searchConfigured()} />;
}
