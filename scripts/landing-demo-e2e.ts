import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AudienceSlug } from "@openbot/contracts/landing-preview-messages";
import { createOpenBotLogger } from "@openbot/logging";
import { type Browser, chromium, type FrameLocator, type Page } from "playwright-core";
import { freePort } from "./free-port";

const logger = createOpenBotLogger("landing-demo-e2e");

const ROOT = resolve(import.meta.dirname, "..");
const OUT = resolve(ROOT, ".openbot-build/landing-demo");
const option = (name: string) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const browserExecutable = option("browser-executable");
const givenOrigin = option("origin");

const TIME_ZONE = "Europe/Warsaw";
const IFRAME = 'iframe[title="Interactive OpenBot application preview"]';
const AGENTS = ["Atlas", "Scout", "Forge", "Pulse"] as const;
const QUESTION = "Which channels should the launch use?";
const AUTO_ANSWER = "Blog and changelog";
const SCENE_PROMPTS: Record<string, string> = {
  Scout: "Could anything steal our news on Friday?",
  Forge: "Show me the launch banner before it ships.",
  Pulse: "How did people react to the teaser?",
};
const SCENE_ANSWERS: Record<string, string> = {
  Scout: "Only one event is close, and it does not clash.",
  Forge: "Here is the banner from PR #418:",
  Pulse: "The teaser is doing well. Most replies ask about offline mode.",
};
const CHANNEL_LAST_LINE = "Nobody else launches on Friday morning. I will post here if that changes.";
const SCENE_ENDINGS: Record<string, string> = {
  Scout: "I will check again on Thursday evening and tell Atlas if anything moves.",
  Forge: "Approve the PR and I will merge it on Friday at 9:45.",
  Pulse: "I suggest that the X thread answers the offline question in the first post.",
};
const TYPED_MESSAGE = "Watch the replies about pricing too.";
const TYPED_REPLY = "Good call. I will watch the reactions to this and tell you if anything changes before Friday.";
const SCENE_TIMEOUT_MS = 40_000;
const AUDIENCE_IFRAME = 'iframe[title="The OpenBot app"]';

interface AudienceCase {
  slug: AudienceSlug;
  lead: string;
  others: readonly string[];
  model: string;
  prompt: string;
  ending: string;
  request: "review" | "email" | null;
  typed: string;
  typedReply: string;
}

const AUDIENCE_CASES: readonly AudienceCase[] = [
  {
    slug: "agencies",
    lead: "Ada",
    others: ["Grace", "Linus"],
    model: "Claude Opus 5.6",
    prompt: "Prepare Monday’s client report from these numbers.",
    ending: "Here is the draft. Grace checked it against your numbers.",
    request: "review",
    typed: "Add a line about the newsletter.",
    typedReply: "I changed the draft in client-report.md. It is still waiting for your review.",
  },
  {
    slug: "small-business",
    lead: "Ada",
    others: ["Linus", "Grace"],
    model: "Claude Opus 5.6",
    prompt: "Prepare the quote and an email. Do not send it without my approval.",
    ending: "The quote is ready. It uses the prices from your list.",
    request: "email",
    typed: "Change the paint to white.",
    typedReply: "I will change the quote and show it to you again. I send nothing without your approval.",
  },
  {
    slug: "founders",
    lead: "Grace",
    others: ["Linus", "Ada"],
    model: "Claude Opus 5.6",
    prompt: "Find out why and draft a reply.",
    ending: "Here is the reply. I have not sent it.",
    request: null,
    typed: "Make the reply shorter.",
    typedReply: "I will change the draft. You send the reply when you are happy with it.",
  },
  {
    slug: "ai-consultants",
    lead: "Linus",
    others: ["Ada", "Grace"],
    model: "GPT-6.3 Astra",
    prompt: "I switched you from Claude to ChatGPT.",
    ending: "Both wait for a person to approve them.",
    request: null,
    typed: "Also check the garden chairs.",
    typedReply: "I will use this for the order desk. A person still approves every message.",
  },
  {
    slug: "claude-chatgpt",
    lead: "Grace",
    others: ["Ada", "Linus"],
    model: "GPT-6.3 Astra",
    prompt: "Turn it into a routine and run it once.",
    ending: "The routine runs every weekday at 8:00 AM.",
    request: null,
    typed: "Put the open questions first.",
    typedReply: "I will use this in the next morning brief.",
  },
];
const APPROVE_OPTION = 'input[value="Approve the report"]:enabled';
const APPROVED_REPLY = "Approved. The final version is in client-report.md, ready for you to send.";
const SKIPPED_REPLY = "The draft in client-report.md is unchanged.";
const SENT_REPLY = "The email is on its way to your customer.";

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

function waitForSite(child: ChildProcess, address: string): Promise<void> {
  return new Promise((done, fail) => {
    let output = "";
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes(address)) done();
    };
    child.stdout?.on("data", read);
    child.stderr?.on("data", read);
    child.once("exit", () => fail(new Error("The site's development server stopped before it listened.")));
  });
}

interface OpenedDemo {
  page: Page;
  app: FrameLocator;
  errors: string[];
}

async function openDemo(
  browser: Browser,
  origin: string,
  viewport: { width: number; height: number },
  reducedMotion: "reduce" | "no-preference",
  path = "/",
  iframe = IFRAME,
): Promise<OpenedDemo> {
  const context = await browser.newContext({ viewport, timezoneId: TIME_ZONE, reducedMotion, colorScheme: "dark" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(`${origin}${path}`);
  await page.locator(".landing-app-preview").scrollIntoViewIfNeeded();
  await page.locator('.landing-app-preview[data-preview-state="shown"]').waitFor({ timeout: SCENE_TIMEOUT_MS });
  const app = page.frameLocator(iframe);
  assert.equal(await app.locator(".app-loading").count(), 0, "A loading screen covers the shown demo.");
  return { page, app, errors };
}

const contextMeter = (app: FrameLocator) => app.locator('[aria-label^="Context "]').first();
const modelLabel = async (app: FrameLocator) =>
  (await app.getByRole("button", { name: /^Agent model: / }).getAttribute("aria-label")) ??
  (await app.getByRole("button", { name: /^Agent model: / }).textContent()) ??
  "";
const agentRow = (app: FrameLocator, name: string) =>
  app.getByRole("navigation", { name: "Chat list" }).getByRole("button", { name: new RegExp(`^${name}, `) });
const chatList = (app: FrameLocator) => app.getByRole("navigation", { name: "Chat list" });
const CHANNEL_ROW = /^launch, Friday launch\. /u;
const SECTIONS = ["Launch", "Research"] as const;
const launchPlan = (app: FrameLocator) =>
  app.getByRole("article", { name: "Message from Atlas" }).filter({
    has: app.getByRole("heading", { name: "Friday's launch plan" }),
  });

async function checkRoster(app: FrameLocator): Promise<string[]> {
  const rows = chatList(app).getByRole("button");
  await rows.first().waitFor();
  const names = (await rows.allTextContents()).map((text) => text.trim());
  for (const agent of AGENTS) assert.equal(await agentRow(app, agent).count(), 1, `${agent}: ${names}`);
  assert.equal(await chatList(app).getByRole("button", { name: CHANNEL_ROW }).count(), 1, names.join(" | "));
  for (const section of SECTIONS) {
    assert.equal(await chatList(app).getByRole("region", { name: section }).count(), 1, section);
  }
  assert.equal(await chatList(app).getByRole("region", { name: "People" }).count(), 0, names.join(" | "));
  assert.equal(await app.getByText("Oh My Pi").count(), 0);
  assert.equal(await app.getByText("New update available").count(), 0);
  assert.equal(await app.getByText(/^Your time zone is now/u).count(), 0);
  return names;
}

const visitorRequest = (app: FrameLocator, scene: AudienceCase) =>
  scene.request === "review"
    ? app.locator(APPROVE_OPTION)
    : app.getByRole("button", { name: "Send email", exact: true });

async function waitForSceneEnd(app: FrameLocator, scene: AudienceCase): Promise<void> {
  await app.getByRole("heading", { name: scene.lead, level: 1 }).waitFor({ timeout: SCENE_TIMEOUT_MS });
  await app.getByRole("article", { name: "Message from You" }).filter({ hasText: scene.prompt }).waitFor({
    timeout: SCENE_TIMEOUT_MS,
  });
  await app.getByLabel("Conversation", { exact: true }).getByText(scene.ending).waitFor({ timeout: SCENE_TIMEOUT_MS });
  if (scene.request) await visitorRequest(app, scene).waitFor({ timeout: SCENE_TIMEOUT_MS });
  else await app.getByRole("button", { name: "Send message" }).waitFor({ timeout: SCENE_TIMEOUT_MS });
  for (const agent of [scene.lead, ...scene.others]) assert.equal(await agentRow(app, agent).count(), 1, agent);
  for (const agent of AGENTS) assert.equal(await agentRow(app, agent).count(), 0, `${scene.slug}: ${agent}`);
  const model = await modelLabel(app);
  assert.ok(model.includes(scene.model), `${scene.slug}: ${model}`);
}

const composerOf = (app: FrameLocator, agent: string) =>
  app.getByRole("textbox", { name: new RegExp(`^(Type your answer|Message ${agent})`, "u") });

async function sendTyped(app: FrameLocator, agent: string, text: string): Promise<void> {
  const composer = composerOf(app, agent);
  await composer.fill(text);
  await composer.press("Enter");
}

async function checkAudienceScene(browser: Browser, origin: string, scene: AudienceCase): Promise<string[]> {
  const viewport = { width: 1440, height: 900 };
  const path = `/for/${scene.slug}`;
  const screenshots: string[] = [];
  const shoot = async (page: Page, state: string) => {
    const name = `audience-${scene.slug}-${state}.png`;
    await page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, name) });
    screenshots.push(name);
  };

  const played = await openDemo(browser, origin, viewport, "no-preference", path, AUDIENCE_IFRAME);
  await waitForSceneEnd(played.app, scene);
  await shoot(played.page, "end");
  if (scene.request) {
    const button = await visitorRequest(played.app, scene).boundingBox();
    const composer = await composerOf(played.app, scene.lead).boundingBox();
    assert.ok(
      button && composer && button.y + button.height <= composer.y,
      `${scene.slug}: The request is not in view.`,
    );
  }
  await sendTyped(played.app, scene.lead, scene.typed);
  await played.app
    .getByLabel("Conversation", { exact: true })
    .getByText(scene.typedReply)
    .waitFor({ timeout: SCENE_TIMEOUT_MS });
  await played.app.getByRole("button", { name: "Send message" }).waitFor({ timeout: SCENE_TIMEOUT_MS });
  assert.equal(await played.app.getByText(/Mock reply/u).count(), 0, scene.slug);
  if (scene.request) assert.equal(await visitorRequest(played.app, scene).count(), 0, scene.slug);
  await shoot(played.page, "typed-reply");
  assert.deepEqual(played.errors, [], scene.slug);
  await played.page.context().close();

  const still = await openDemo(browser, origin, viewport, "reduce", path, AUDIENCE_IFRAME);
  await waitForSceneEnd(still.app, scene);
  await shoot(still.page, "reduced-motion");
  if (scene.request) {
    const other = scene.others[0];
    assert.ok(other);
    await agentRow(still.app, other).click();
    await still.app.getByRole("heading", { name: other, level: 1 }).waitFor();
    const answers = still.app.getByRole("article", { name: `Message from ${other}` });
    const before = await answers.count();
    await sendTyped(still.app, other, scene.typed);
    await answers.nth(before).waitFor({ timeout: SCENE_TIMEOUT_MS });
    await still.app.getByRole("button", { name: "Send message" }).waitFor({ timeout: SCENE_TIMEOUT_MS });
    await agentRow(still.app, scene.lead).click();
    await still.app.getByRole("heading", { name: scene.lead, level: 1 }).waitFor();
    await visitorRequest(still.app, scene).press("Space");
    if (scene.request === "email") await still.app.getByRole("button", { name: "Confirm", exact: true }).press("Space");
    await still.app
      .getByLabel("Conversation", { exact: true })
      .getByText(scene.request === "review" ? APPROVED_REPLY : SENT_REPLY)
      .waitFor({ timeout: SCENE_TIMEOUT_MS });
    assert.equal(await visitorRequest(still.app, scene).count(), 0, scene.slug);
    await shoot(still.page, "approved");
  }
  assert.deepEqual(still.errors, [], scene.slug);
  await still.page.context().close();

  if (scene.request === "review") {
    const skipped = await openDemo(browser, origin, viewport, "reduce", path, AUDIENCE_IFRAME);
    await waitForSceneEnd(skipped.app, scene);
    await skipped.app.getByRole("button", { name: "Skip", exact: true }).click();
    await skipped.app
      .getByLabel("Conversation", { exact: true })
      .getByText(SKIPPED_REPLY)
      .waitFor({ timeout: SCENE_TIMEOUT_MS });
    assert.deepEqual(skipped.errors, [], scene.slug);
    await skipped.page.context().close();
  }
  return screenshots;
}

async function checkPageKeepsItsPlace(browser: Browser, origin: string): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const page = await context.newPage();
  await page.goto(`${origin}/for/agencies`);
  await page.locator(`${AUDIENCE_IFRAME}[src]`).waitFor({ timeout: SCENE_TIMEOUT_MS });
  const end = await page.evaluate(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" });
    return window.scrollY;
  });
  const app = page.frameLocator(AUDIENCE_IFRAME);
  await app.getByRole("tab", { selected: true }).first().waitFor({ timeout: SCENE_TIMEOUT_MS });
  await page.waitForTimeout(1_500);
  const position = await page.evaluate(() => window.scrollY);
  assert.ok(position >= end, `The demo moved the page from ${end} to ${position}.`);
  await context.close();
}

const port = givenOrigin ? 0 : await freePort();
const origin = givenOrigin ?? `http://127.0.0.1:${port}`;
const site = givenOrigin
  ? null
  : spawn(
      process.execPath,
      [
        resolve(ROOT, "scripts/run-development.ts"),
        "api",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
      ],
      { cwd: ROOT, env: { ...process.env, NO_COLOR: "1" }, stdio: ["ignore", "pipe", "pipe"] },
    );
let siteOutput = "";
site?.stdout?.on("data", (chunk: Buffer) => {
  siteOutput += chunk.toString();
});
site?.stderr?.on("data", (chunk: Buffer) => {
  siteOutput += chunk.toString();
});

try {
  if (site) await waitForSite(site, origin);
  const browser = await chromium.launch(
    browserExecutable ? { executablePath: browserExecutable } : { channel: "chrome" },
  );
  try {
    const desktop = await openDemo(browser, origin, { width: 1440, height: 900 }, "no-preference");
    const { app } = desktop;
    const roster = await checkRoster(app);
    const contextBefore = (await contextMeter(app).getAttribute("aria-label")) ?? "";

    const choices = app.getByRole("group", { name: QUESTION });
    await choices.waitFor({ timeout: SCENE_TIMEOUT_MS });
    await desktop.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "desktop-question.png") });
    for (const channel of ["LinkedIn", "Product Hunt"]) {
      const choice = choices.locator(`input[value="${channel}"]`);
      await choice.press("Space");
      assert.equal(await choice.isChecked(), true, channel);
    }
    await app.getByRole("button", { name: "Done", exact: true }).press("Enter");
    const sent = app.getByRole("region", { name: "Answers sent" });
    for (const channel of ["LinkedIn", "Product Hunt"]) await sent.getByText(channel).waitFor();

    const plan = launchPlan(app);
    await plan.waitFor({ timeout: SCENE_TIMEOUT_MS });
    const reactions = plan.getByRole("group", { name: /^Reactions: / });
    await reactions.waitFor({ timeout: SCENE_TIMEOUT_MS });
    const reactionLabel = (await reactions.getAttribute("aria-label")) ?? "";
    const channels = await plan.getByRole("row").allTextContents();
    assert.ok(
      channels.some((row) => row.startsWith("LinkedIn")),
      channels.join(" | "),
    );
    assert.ok(
      channels.some((row) => row.startsWith("Product Hunt") && row.includes("—")),
      channels.join(" | "),
    );
    assert.ok(!channels.some((row) => row.startsWith("Newsletter")), channels.join(" | "));
    await app.getByRole("button", { name: "Send message" }).waitFor();
    await app.locator(`[aria-label^="Context "]:not([aria-label="${contextBefore}"])`).waitFor();
    const contextAfter = (await contextMeter(app).getAttribute("aria-label")) ?? "";
    const unread: Record<string, boolean> = {};
    for (const agent of AGENTS.slice(1)) {
      unread[agent] = (await agentRow(app, agent).getAttribute("aria-label"))?.includes("1 new reply") === true;
    }
    assert.deepEqual(unread, { Scout: true, Forge: true, Pulse: true });
    const models: Record<string, string> = { Atlas: await modelLabel(app) };
    assert.ok(models.Atlas?.includes("Claude Opus 5.6"), models.Atlas);
    await desktop.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "desktop-autoplay-end.png") });

    for (const agent of AGENTS.slice(1)) {
      await agentRow(app, agent).click();
      await app.getByRole("heading", { name: agent, level: 1 }).waitFor();
      const prompt = SCENE_PROMPTS[agent];
      const answer = SCENE_ANSWERS[agent];
      assert.ok(prompt && answer);
      await app.getByRole("article", { name: "Message from You" }).filter({ hasText: prompt }).waitFor();
      await app.getByLabel("Conversation", { exact: true }).getByText(answer).waitFor({ timeout: SCENE_TIMEOUT_MS });
      models[agent] = await modelLabel(app);
      await desktop.page
        .locator(".landing-app-preview")
        .screenshot({ path: resolve(OUT, `desktop-${agent.toLowerCase()}.png`) });
    }
    assert.equal(new Set(Object.values(models)).size, AGENTS.length, JSON.stringify(models));

    await app.getByRole("button", { name: "Send message" }).waitFor();
    const composer = app.getByRole("textbox", { name: "Message Pulse" });
    await composer.fill(TYPED_MESSAGE);
    await composer.press("Enter");
    await app.getByLabel("Conversation", { exact: true }).getByText(TYPED_REPLY).waitFor({ timeout: SCENE_TIMEOUT_MS });
    await app.getByRole("button", { name: "Send message" }).waitFor();
    assert.equal(await app.getByText(/Mock reply/u).count(), 0);
    await desktop.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "desktop-typed-reply.png") });

    const leftUnread: Record<string, string> = {};
    for (const agent of ["Scout", "Forge"]) {
      leftUnread[agent] =
        (await agentRow(app, agent).getAttribute("aria-label"))?.match(/\d+ new repl(y|ies)/u)?.[0] ?? "none";
      await agentRow(app, agent).click();
      await app.getByRole("heading", { name: agent, level: 1 }).waitFor();
      const ending = SCENE_ENDINGS[agent];
      assert.ok(ending);
      await app.getByLabel("Conversation", { exact: true }).getByText(ending).waitFor();
      assert.equal(await app.getByLabel("Conversation", { exact: true }).getByText(ending).count(), 1, agent);
      assert.equal(await app.getByRole("button", { name: "Stop agent" }).count(), 0, agent);
    }

    await chatList(app).getByRole("button", { name: CHANNEL_ROW }).click();
    await app.getByLabel("Conversation", { exact: true }).getByText(CHANNEL_LAST_LINE).waitFor();
    await desktop.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "desktop-channel.png") });
    assert.deepEqual(desktop.errors, []);
    await desktop.page.context().close();

    const early = await openDemo(browser, origin, { width: 1440, height: 900 }, "no-preference");
    await early.app.getByRole("button", { name: /^Friday's launch, split across the team\./u }).waitFor({
      timeout: SCENE_TIMEOUT_MS,
    });
    await agentRow(early.app, "Scout").click();
    await early.app.getByRole("heading", { name: "Scout", level: 1 }).waitFor();
    await chatList(early.app)
      .getByRole("button", { name: /^Atlas, .*new repl/u })
      .waitFor();
    await early.app
      .getByLabel("Conversation", { exact: true })
      .getByText(SCENE_ANSWERS.Scout ?? "")
      .waitFor({ timeout: SCENE_TIMEOUT_MS });
    await agentRow(early.app, "Atlas").click();
    await launchPlan(early.app)
      .getByRole("group", { name: /^Reactions: / })
      .waitFor();
    await early.app.getByRole("region", { name: "Answers sent" }).getByText(AUTO_ANSWER).waitFor();
    assert.equal(await early.app.getByRole("button", { name: "Done", exact: true }).count(), 0);
    assert.equal(await early.app.getByRole("button", { name: "Stop agent" }).count(), 0);
    await early.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "desktop-left-mid-scene.png") });
    for (let opening = 1; opening <= 2; opening += 1) {
      await early.app
        .getByRole("navigation", { name: "Pages" })
        .getByRole("button", { name: "Settings", exact: true })
        .click();
      await early.app.getByRole("heading", { name: "General", exact: true, level: 2 }).waitFor();
      if (opening === 1)
        await early.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "desktop-settings.png") });
      await early.app.getByRole("button", { name: "Close", exact: true }).first().click();
      await early.app.getByRole("heading", { name: "Atlas", level: 1 }).waitFor();
    }
    assert.deepEqual(early.errors, []);
    await early.page.context().close();

    const below = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
    const belowPage = await below.newPage();
    await belowPage.goto(`${origin}/#teams`);
    await belowPage.waitForFunction(() => {
      const top = document.querySelector("#teams")?.getBoundingClientRect().top;
      return document.readyState === "complete" && top !== undefined && top >= 0 && top < window.innerHeight;
    });
    assert.equal(
      await belowPage.locator(IFRAME).getAttribute("src"),
      null,
      "The demo loads before it is near the screen.",
    );
    await belowPage.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await belowPage.locator('.landing-app-preview[data-preview-state="shown"]').waitFor({ timeout: SCENE_TIMEOUT_MS });
    await below.close();

    const mobile = await openDemo(browser, origin, { width: 390, height: 844 }, "no-preference");
    await mobile.app
      .getByRole("region", { name: "Answers sent" })
      .getByText(AUTO_ANSWER)
      .waitFor({ timeout: SCENE_TIMEOUT_MS });
    await launchPlan(mobile.app)
      .getByRole("group", { name: /^Reactions: / })
      .waitFor({ timeout: SCENE_TIMEOUT_MS });
    await mobile.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "mobile-autoplay-end.png") });
    await mobile.page.screenshot({ path: resolve(OUT, "mobile-page.png") });
    await mobile.app
      .getByRole("navigation", { name: "Pages" })
      .getByRole("button", { name: "Agents", exact: true })
      .click();
    const mobileAgents: { agent: string; x: number; y: number }[] = [];
    for (const agent of AGENTS) {
      const row = agentRow(mobile.app, agent);
      await row.waitFor();
      const box = await row.boundingBox();
      assert.ok(box && box.width > 0, `${agent} is not in the phone agent list.`);
      mobileAgents.push({ agent, x: Math.round(box.x), y: Math.round(box.y) });
    }
    await mobile.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "mobile-agents.png") });
    assert.deepEqual(mobile.errors, []);
    await mobile.page.context().close();

    const still = await openDemo(browser, origin, { width: 1440, height: 900 }, "reduce");
    const stillRoster = await checkRoster(still.app);
    const stillPlan = launchPlan(still.app);
    await stillPlan.getByRole("group", { name: /^Reactions: / }).waitFor();
    await still.app.getByRole("region", { name: "Answers sent" }).getByText(AUTO_ANSWER).waitFor();
    assert.equal(await still.app.getByRole("button", { name: "Done", exact: true }).count(), 0);
    assert.equal(await still.app.getByRole("button", { name: "Stop agent" }).count(), 0);
    await still.page.locator(".landing-app-preview").screenshot({ path: resolve(OUT, "desktop-reduced-motion.png") });
    assert.deepEqual(still.errors, []);
    await still.page.context().close();

    await checkPageKeepsItsPlace(browser, origin);
    const audienceScreenshots: Record<string, string[]> = {};
    for (const scene of AUDIENCE_CASES) {
      audienceScreenshots[scene.slug] = await checkAudienceScene(browser, origin, scene);
    }

    const report = {
      ok: true,
      timeZone: TIME_ZONE,
      roster,
      reducedMotionRoster: stillRoster,
      models,
      visitorAnswer: "LinkedIn, Product Hunt",
      launchPlanRows: channels,
      reactions: reactionLabel,
      context: { before: contextBefore, after: contextAfter },
      unread,
      unreadAfterLeavingMidStream: leftUnread,
      mobileAgents,
      audienceScreenshots,
      screenshots: [
        "desktop-question.png",
        "desktop-autoplay-end.png",
        "desktop-scout.png",
        "desktop-forge.png",
        "desktop-pulse.png",
        "desktop-typed-reply.png",
        "desktop-channel.png",
        "desktop-left-mid-scene.png",
        "desktop-settings.png",
        "mobile-autoplay-end.png",
        "mobile-page.png",
        "mobile-agents.png",
        "desktop-reduced-motion.png",
      ],
    };
    assert.notEqual(contextAfter, contextBefore);
    writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    logger.info(`Passed. Report: ${resolve(OUT, "report.json")}`);
  } finally {
    await browser.close();
  }
} catch (error) {
  if (site) writeFileSync(resolve(OUT, "site-output.log"), siteOutput);
  throw error;
} finally {
  if (site) {
    const exited = new Promise<void>((done) =>
      site.exitCode === null && site.signalCode === null ? site.once("exit", () => done()) : done(),
    );
    site.kill("SIGTERM");
    await exited;
  }
}
