import { describeJourneys } from "./install-journeys.ts";

// serverFunction is on because this page calls its API with sessionFetch.
describeJourneys("react-spa", { serverFunction: true });
