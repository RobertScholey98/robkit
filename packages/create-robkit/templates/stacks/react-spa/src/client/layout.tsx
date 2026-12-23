import { Button } from "@internal/ui/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@internal/ui/components/ui/card";
import { Link, Outlet, useRouter } from "@tanstack/react-router";
import type { ReactNode } from "react";

/** What every page sits in. */
export function Layout() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/50 p-6">
      <Outlet />
    </main>
  );
}

/** One page's card: its heading, what it says, and what to do next. */
export function PageCard({
  heading,
  children,
  footer,
}: {
  heading: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <h1 className="font-heading text-base leading-snug font-medium">
          {heading}
        </h1>
      </CardHeader>
      <CardContent className="grid gap-1 text-muted-foreground">
        {children}
      </CardContent>
      <CardFooter className="gap-4">{footer}</CardFooter>
    </Card>
  );
}

/** Shows while a page's loader takes more than a second. */
export function Loading() {
  return (
    <p role="status" className="text-muted-foreground">
      Loading…
    </p>
  );
}

/** Shows when a page's loader fails, and runs it again when asked. */
export function Failed() {
  const router = useRouter();
  return (
    <PageCard
      heading="Something went wrong"
      footer={
        <Button type="button" onClick={() => void router.invalidate()}>
          Try again
        </Button>
      }
    >
      <p role="alert">Couldn't load this page.</p>
    </PageCard>
  );
}

/** Shows at an address no route has. */
export function NotFound() {
  return (
    <PageCard
      heading="Page not found"
      footer={
        <Link to="/" className="underline underline-offset-4">
          Go home
        </Link>
      }
    >
      <p>There's no page at this address.</p>
    </PageCard>
  );
}
