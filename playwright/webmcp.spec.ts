import { webMcpBrowser } from "@askrjs/askr/testing";
import { expect, test } from "@playwright/test";

test.use({
  launchOptions: {
    args: ["--enable-features=WebMCP,WebMCPTesting"],
    executablePath: process.env.ASKR_WEBMCP_CHROME_PATH,
  },
});

test("should signal browser readiness while a lazy route module is still loading", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const context = (
      document as Document & {
        modelContext?: { waitForToolsUntil?: (ready: Promise<unknown>) => void };
      }
    ).modelContext;
    if (!context?.waitForToolsUntil) return;
    const wait = context.waitForToolsUntil.bind(context);
    const pending = document.documentElement;
    const track = (change: number) => {
      const root = pending ?? document.documentElement;
      const count = Number(root.getAttribute("data-test-webmcp-pending") ?? 0);
      root.setAttribute("data-test-webmcp-pending", String(count + change));
    };
    context.waitForToolsUntil = (ready) => {
      track(1);
      void ready.then(
        () => track(-1),
        () => track(-1),
      );
      wait(ready);
    };
  });
  await page.goto("http://127.0.0.1:4000/webmcp");
  const root = page.locator("html");
  await expect(page.getByRole("heading", { name: "Operations activity tools" })).toBeVisible();
  const supportsReadiness = await page.evaluate(() => {
    const context = (document as Document & { modelContext?: { waitForToolsUntil?: unknown } })
      .modelContext;
    return typeof context?.waitForToolsUntil === "function";
  });
  test.skip(!supportsReadiness, "Browser tool readiness requires Chromium 160 or later.");
  await expect(root).toHaveAttribute("data-test-webmcp-pending", "0");

  const gate = Promise.withResolvers<void>();
  await page.route("**/assets/activity-*.js", async (route) => {
    await gate.promise;
    await route.continue();
  });
  try {
    await page.getByRole("link", { name: "Open the activity tools", exact: true }).click();
    await expect(root).toHaveAttribute("data-test-webmcp-pending", "1");
    await expect(page.getByRole("heading", { name: "Operations activity tools" })).toBeVisible();
  } finally {
    gate.resolve();
  }
  await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();
  await expect(root).toHaveAttribute("data-test-webmcp-pending", "0");
  await expect
    .poll(async () => (await webMcpBrowser(page).list()).map(({ name }) => name))
    .toContain("search_activity");
});

test("should expose a cold lazy-route tool to Chrome DevTools' agent interface", async ({
  page,
}) => {
  const session = await page.context().newCDPSession(page);
  const added = Promise.withResolvers<{ toolId: string; frameId: string }>();
  session.on("WebMCP.toolsAdded", ({ tools }) => {
    const search = tools.find(({ name }) => name === "search_activity");
    if (search) added.resolve(search);
  });
  await session.send("WebMCP.enable");
  await page.goto("http://127.0.0.1:4000/webmcp/activity");
  const { frameId, toolId } = await added.promise;
  const response = Promise.withResolvers<unknown>();
  session.once("WebMCP.toolResponded", response.resolve);
  const { invocationId } = await session.send("WebMCP.invokeTool", {
    frameId,
    ...(toolId ? { toolId } : { toolName: "search_activity" }),
    input: { query: "policy" },
  });
  await expect(response.promise).resolves.toMatchObject({
    invocationId,
    status: "Completed",
    output: { events: ["Access policy published"] },
  });
});

test("should discover and invoke tools in the lazy activity route, with review and cancellation", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4000/webmcp");
  const agent = webMcpBrowser(page);
  expect(await agent.list()).toEqual([]);
  await page.getByRole("link", { name: "Open the activity tools", exact: true }).click();
  await expect
    .poll(async () => (await agent.list()).map(({ name }) => name).sort())
    .toEqual(["filter_activity", "search_activity"]);
  expect(await agent.inspectForm('form[toolname="filter_activity"]')).toMatchObject({
    status: "discovered",
    parameters: ["query"],
    fields: [{ name: "query", status: "exposed" }],
  });

  const results = page.getByTestId("activity-list").getByRole("listitem");
  await expect(agent.invoke("search_activity", { query: "policy" })).resolves.toEqual({
    events: ["Access policy published"],
  });
  await expect(results).toHaveCount(1);
  const query = page.getByLabel("Activity search");
  const reviewed = agent.invoke("filter_activity", { query: "runbook" });
  void reviewed.catch(() => undefined);
  await expect(query).toHaveValue("runbook");
  await expect(results.first()).toContainText("Access policy published");
  await page.getByRole("button", { name: "Apply search" }).click();
  await expect(reviewed).resolves.toEqual({ events: ["Runbook verification finished"] });

  const controller = new AbortController();
  const canceled = agent.invoke(
    "filter_activity",
    { query: "deployment" },
    { signal: controller.signal },
  );
  void canceled.catch(() => undefined);
  await expect(query).toHaveValue("deployment");
  controller.abort();
  await expect(canceled).rejects.toHaveProperty("name", "AbortError");
  await expect(results.first()).toContainText("Runbook verification finished");

  await page.getByRole("link", { name: "Back to the tools overview", exact: true }).click();
  await expect.poll(() => agent.list()).toEqual([]);
});
