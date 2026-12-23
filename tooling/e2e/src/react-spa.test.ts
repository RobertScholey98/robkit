import { describeJourneys } from "./install-journeys.ts";

// The React SPA calls its API from its page with sessionFetch, so the server
// function journey runs too.
describeJourneys("react-spa", { serverFunction: true });
