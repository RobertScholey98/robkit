import { describeJourneys } from "./install-journeys.ts";

// The React SPA calls its API from its page with sessionFetch.
describeJourneys("react-spa", { serverFunction: true });
