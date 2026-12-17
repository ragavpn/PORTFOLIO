import { createBrowserRouter } from "react-router";
import Root from "./Root";

/**
 * Project pages are their own JS chunk, so the homepage doesn't parse ~all of
 * ProjectDetail on first load. Root prefetches this chunk in the background
 * right after the loading screen finishes, so opening a project never waits.
 */
export const loadProjectDetail = () => import("./components/ProjectDetail");

export const router = createBrowserRouter([
  {
    path: "/",
    Component: Root,
    children: [
      {
        path: ":slug",
        lazy: async () => ({ Component: (await loadProjectDetail()).default }),
      },
    ],
  },
]);
