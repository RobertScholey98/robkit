import { Button } from "@internal/ui/components/ui/button";
import { getRouteApi, Link, useRouter } from "@tanstack/react-router";
import { parseResponse } from "hono/client";
import { useState } from "react";
import { api } from "./api.ts";
import { PageCard } from "./layout.tsx";

const route = getRouteApi("/");

/**
 * The home page. Shows who is asking and their visit count.
 *
 * "Visit again" records a visit:
 * - while sending, the button is off
 * - if it fails, an error shows and the count stays
 */
export function Home() {
  const { kind, viewerId, visits } = route.useLoaderData();
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function visitAgain() {
    setSending(true);
    try {
      await parseResponse(api.visits.$post());
      setFailed(false);
      // Runs the loader again, so the page shows what the server now has.
      await router.invalidate();
    } catch (cause) {
      console.error(cause);
      setFailed(true);
    } finally {
      setSending(false);
    }
  }

  return (
    <PageCard
      heading={headingFor(kind)}
      footer={
        <>
          <Button
            type="button"
            disabled={sending}
            onClick={() => void visitAgain()}
          >
            Visit again
          </Button>
          <Link to="/visits" className="underline underline-offset-4">
            Your latest visits
          </Link>
        </>
      }
    >
      <p>
        Viewer id:{" "}
        <code data-testid="viewer-id" className="text-foreground">
          {viewerId}
        </code>
      </p>
      <p data-testid="visits">{`Visits: ${String(visits)}`}</p>
      {failed && (
        <p role="alert" className="text-destructive">
          Couldn't record your visit. Try again.
        </p>
      )}
    </PageCard>
  );
}

function headingFor(kind: "owner" | "guest" | "nobody"): string {
  switch (kind) {
    case "owner":
      return "Signed in as the owner";
    case "guest":
      return "Signed in as a guest";
    case "nobody":
      return "Not signed in";
  }
}
