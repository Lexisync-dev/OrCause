import { ResourceState } from "@workflow/ui";

export default function Loading() {
  return (
    <ResourceState
      state="loading"
      title="Loading page…"
      className="min-h-52 justify-center border-0 bg-transparent"
    />
  );
}
