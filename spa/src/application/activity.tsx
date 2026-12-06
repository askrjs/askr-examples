import { derive, state } from "@askrjs/askr";
import { For, Show } from "@askrjs/askr/control";
import { webMcpSubmit, webMcpTool } from "@askrjs/askr/webmcp";
import { Link } from "@askrjs/askr/router";
import { FilterIcon } from "@askrjs/lucide";
import { schema } from "@askrjs/schema";
import {
  Badge,
  Block,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Label,
  PageHeader,
  Stack,
} from "@askrjs/themes/components";
import { activityEvents, type ActivityKind } from "./data.js";
import { OperationsLayout } from "./layout.js";

type ActivityFilter = "all" | ActivityKind;
const searchInput = schema.object({ query: schema.string() });

function searchActivity(kind: ActivityFilter, query: string) {
  const term = query.trim().toLowerCase();
  return activityEvents.filter(
    (event) =>
      (kind === "all" || event.kind === kind) &&
      `${event.title} ${event.detail}`.toLowerCase().includes(term),
  );
}

export function ActivityPage() {
  const [filter, setFilter] = state<ActivityFilter>("all");
  const [query, setQuery] = state("");
  const visibleEvents = derive(() => searchActivity(filter(), query()));
  const search = (text: string) => {
    setQuery(text);
    return { events: searchActivity(filter(), text).map(({ title }) => title) };
  };
  webMcpTool({
    name: "search_activity",
    description: "Search recent operations activity in the selected activity category.",
    input: searchInput,
    annotations: { readOnlyHint: true },
    execute: ({ query }) => search(query),
  });
  const filters: ActivityFilter[] = ["all", "deployment", "access", "policy"];

  return (
    <OperationsLayout>
      <PageHeader
        title="Recent activity"
        description="Use local reactive state to focus the deterministic event stream."
        actions={<Link href="/webmcp">Back to the tools overview</Link>}
      />
      <Block direction="row" gap="sm" wrap role="group" aria-label="Filter activity">
        <FilterIcon aria-hidden="true" />
        <For each={filters} by={(value) => value}>
          {(value) => (
            <Button
              variant={filter() === value ? "primary" : "outline"}
              aria-pressed={filter() === value ? "true" : "false"}
              onPress={() => setFilter(value)}
            >
              {value === "all" ? "All activity" : value}
            </Button>
          )}
        </For>
      </Block>
      <form
        toolname="filter_activity"
        tooldescription="Prefill an activity search for user review."
        onSubmit={webMcpSubmit((event) => {
          const form = event.currentTarget as HTMLFormElement;
          return search(String(new FormData(form).get("query") ?? ""));
        })}
      >
        <Label for="activity-query">Activity search</Label>
        <Block direction="row" gap="sm" wrap>
          <Input id="activity-query" name="query" value={query()} />
          <Button type="submit">Apply search</Button>
        </Block>
      </form>
      <Show
        when={() => visibleEvents().length > 0}
        fallback={
          <EmptyState title="No matching activity" description="Choose another activity filter." />
        }
      >
        <Stack as="ol" gap="md" padding="0" data-testid="activity-list" aria-live="polite">
          <For each={() => visibleEvents()} by={(event) => event.id}>
            {(event) => (
              <Block as="li" data-kind={event.kind}>
                <Card>
                  <CardContent>
                    <Block rowFrom="sm" justify="between" gap="md">
                      <Stack gap="sm">
                        <Block direction="row" gap="sm" align="center">
                          <Badge>{event.kind}</Badge>
                          <strong>{event.title}</strong>
                        </Block>
                        <p>{event.detail}</p>
                      </Stack>
                      <time>{event.time}</time>
                    </Block>
                  </CardContent>
                </Card>
              </Block>
            )}
          </For>
        </Stack>
      </Show>
    </OperationsLayout>
  );
}
