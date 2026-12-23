import { getRouteApi, Link } from "@tanstack/react-router";
import { PageCard } from "./layout.tsx";

const route = getRouteApi("/visits");

/** The viewer's latest visits, newest first, in the browser's time zone. */
export function LatestVisits() {
  const { latest } = route.useLoaderData();

  return (
    <PageCard
      heading="Your latest visits"
      footer={
        <Link to="/" className="underline underline-offset-4">
          Back
        </Link>
      }
    >
      {latest.length === 0 ? (
        <p>None yet.</p>
      ) : (
        <ol className="grid gap-1">
          {/* JSON has no dates, so each one arrives as ISO text. */}
          {latest.map((at) => (
            <li key={at}>
              <time dateTime={at}>{new Date(at).toLocaleString()}</time>
            </li>
          ))}
        </ol>
      )}
    </PageCard>
  );
}
