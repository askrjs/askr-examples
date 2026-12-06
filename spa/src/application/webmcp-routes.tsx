import { createRouteRegistry, lazy, Link, route } from "@askrjs/askr/router";
import { PageHeader } from "@askrjs/themes/components";
import { OperationsLayout } from "./layout.js";

function WebMcpOverview() {
  return (
    <OperationsLayout>
      <PageHeader title="Operations activity tools" />
      <Link href="/webmcp/activity">Open the activity tools</Link>
    </OperationsLayout>
  );
}

export const webMcpRegistry = createRouteRegistry(() => {
  route("/webmcp", WebMcpOverview);
  route(
    "/webmcp/activity",
    lazy(() => import("./activity.js").then(({ ActivityPage }) => ActivityPage)),
  );
});
