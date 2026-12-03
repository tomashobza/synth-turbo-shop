"use client";

import { Button, EmptyState } from "@turbo-shop/ui";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <EmptyState
      title="Something went wrong"
      description="Please try again in a moment."
      action={<Button onClick={() => reset()}>Try again</Button>}
    />
  );
}
