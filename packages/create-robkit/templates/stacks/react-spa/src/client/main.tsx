import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { appRouter } from "./router.tsx";
import "./styles.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error(
    `The page at ${location.href} has no #root element to draw in. index.html holds it.`,
  );
}

const router = appRouter();

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
