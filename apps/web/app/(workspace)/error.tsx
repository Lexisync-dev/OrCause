"use client";
import { Button, ResourceState } from "@workflow/ui";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <ResourceState
      state="error"
      title="Could not display this page"
      description="Check the latest saved state before repeating an action."
    >
      <Button variant="outline" onClick={reset}>
        Try again
      </Button>
    </ResourceState>
  );
}
