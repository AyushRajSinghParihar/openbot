import type {
  AccountUsage,
  AgentPromptQuestion,
  AgentStatus,
  AttachmentSummary,
  ClientAgentSummary,
  ConversationMessage,
  ConversationSnapshot,
  UpdateAgentInput,
} from "@openbot/contracts/ipc";
import { SIDEBAR_UNASSIGNED_SECTION_ID } from "@openbot/contracts/ipc";
import type { AudienceSlug } from "@openbot/contracts/landing-preview-messages";
import {
  type UiConfirmBlock,
  uiBlockFallbackQuestions,
  uiBlockResponseFromAnswers,
} from "@openbot/contracts/ui-blocks";
import { sourceText } from "@openbot/i18n/source";
import productionLogoUrl from "../assets/openbot-logo-production.png";
import { STORY_AGENT_STATUS } from "./fixtures";
import type { LandingDemoStory, LandingFollowUp, LandingPromptAnswers, LandingSceneStep } from "./landing-demo-scripts";
import {
  LANDING_HOST_UPDATE,
  landingAttachment,
  landingConversationReads,
  landingLocalServer,
  landingRoutine,
  landingRuntimeSnapshot,
  landingUpdateStatus,
} from "./landing-fixtures";
import type { MockOpenBotOptions } from "./mock-openbot";

const VISITOR_EMAIL = "you@example.com";
const MINUTE_MS = 60_000;
const PHONE_FRAME_WIDTH = 640;

type CastId = "ada" | "linus" | "grace";
type Plan = "claude" | "codex";
type AgentModel = Required<Pick<UpdateAgentInput, "provider" | "model" | "reasoningEffort">>;

const CAST = {
  ada: { name: "Ada", avatarSeed: "landing-ada", avatarHue: 245 },
  linus: { name: "Linus", avatarSeed: "landing-linus", avatarHue: 150 },
  grace: { name: "Grace", avatarSeed: "landing-grace", avatarHue: 30 },
} as const;

const OPUS: AgentModel = { provider: "claude", model: "claude-opus-5-6", reasoningEffort: "high" };
const SONNET: AgentModel = { provider: "claude", model: "claude-sonnet-5-6", reasoningEffort: "medium" };
const ASTRA: AgentModel = { provider: "codex", model: "gpt-6.3-astra", reasoningEffort: "medium" };

const CONTEXT_TOKENS = { before: 18_400, after: 31_600 };

interface AudienceAgent {
  id: CastId;
  title: string;
  description: string;
  model: AgentModel;
  history: { ask: string; reply: string; files?: AttachmentSummary[] };
  routine?: { name: string; instruction: string; weekday: number; time: string };
  typedReply: LandingFollowUp;
}

interface AudienceDemo {
  section: string;
  lead: CastId;
  agents: readonly [AudienceAgent, AudienceAgent, AudienceAgent];
  steps: LandingSceneStep[];
}

const csv = (id: string, name: string, size: number) => landingAttachment(id, name, size, "text/csv");

const LAST_WEEK = csv("last-week", "last-week.csv", 2_048);
const CLIENT_REPORT = landingAttachment("client-report", "client-report.md", 1_536);
const REPORT_QUESTION: AgentPromptQuestion = {
  id: "report-review",
  header: "Your review",
  question: "The draft is ready. What should I do next?",
  isSecret: false,
  options: [
    { label: "Approve the report", description: "Save it as the final version." },
    { label: "Make it shorter", description: "Keep only the main points." },
  ],
};

function reportFollowUp(answers: LandingPromptAnswers): LandingFollowUp {
  const picked = answers[REPORT_QUESTION.id]?.[0] ?? "";
  if (picked === "Approve the report") {
    return {
      progress: "Saving client-report.md",
      answer: "Approved. The final version is in client-report.md, ready for you to send.",
    };
  }
  if (picked === "Make it shorter") {
    return {
      progress: "Editing client-report.md",
      answer:
        "Done. The report now has three short lines: more visits from search, a new ad to test, a guide to update.",
    };
  }
  if (!picked) {
    return {
      progress: "Keeping the draft",
      answer: "No problem. The draft in client-report.md is unchanged. It is still waiting for your review.",
    };
  }
  return {
    progress: "Editing client-report.md",
    answer: "Got it. I changed the draft in client-report.md. It is still waiting for your review.",
  };
}

const agencies = (phone: boolean): AudienceDemo => ({
  section: "Client work",
  lead: "ada",
  agents: [
    {
      id: "ada",
      title: "Client reports",
      description: "Turns the numbers you give it into a one-page client report and waits for your review.",
      model: OPUS,
      history: {
        ask: "You prepare my client reports. One page each, in plain words.",
        reply: "Understood. One page, plain words, and every draft waits for your review.",
      },
      routine: {
        name: "Weekly client report",
        instruction: "Write a one-page draft of the client report from last week’s numbers and wait for my review.",
        weekday: 1,
        time: "09:00",
      },
      typedReply: {
        progress: "Reading client-report.md",
        answer: "Got it. I will put this in the draft and wait for your review before anything goes out.",
      },
    },
    {
      id: "grace",
      title: "Checks",
      description: "Checks facts, numbers, tone and links before a draft reaches you.",
      model: ASTRA,
      history: {
        ask: "Check the client article before I read it.",
        reply: "Checked. The facts match the sources, the tone fits, and I fixed one broken link.",
        files: [landingAttachment("client-article", "client-article.md", 4_608)],
      },
      typedReply: {
        progress: "Checking the draft",
        answer: "I will check this against the source files and tell you what does not match.",
      },
    },
    {
      id: "linus",
      title: "Writing",
      description: "Writes articles, posts and emails in the voice of each client.",
      model: SONNET,
      history: {
        ask: "Write a first draft of the client article from Ada’s research.",
        reply: "The first draft is ready. I kept the client’s tone and asked Grace to check the facts.",
        files: [landingAttachment("client-article", "client-article.md", 4_608)],
      },
      typedReply: {
        progress: "Writing a draft",
        answer: "On it. I will write a first draft and ask Grace to check it before you read it.",
      },
    },
  ],
  steps: [
    {
      at: 400,
      kind: "user",
      text: "Prepare Monday’s client report from these numbers. Write a one-page draft and wait for my review.",
      attachments: [LAST_WEEK],
    },
    { at: 1_300, kind: "progress", detail: "Reading last-week.csv" },
    { at: 2_700, kind: "commentary", text: "I have the numbers. Grace will check them before I write." },
    {
      at: 3_600,
      kind: "exchange",
      text: "@Grace please check last-week.csv. Is anything missing, and do the totals add up?",
      recipientAgentIds: ["grace"],
    },
    {
      at: 6_900,
      kind: "teammate-reply",
      agentId: "grace",
      summary: "Checked. Nothing is missing and the totals add up.",
      answer: "Checked last-week.csv for Ada. Nothing is missing and the totals add up.",
    },
    { at: 7_800, kind: "progress", detail: "Writing client-report.md" },
    {
      at: 9_200,
      kind: "answer",
      keepTurn: true,
      text: phone
        ? "The draft is in **client-report.md**. Grace checked the numbers."
        : [
            "Here is the draft. Grace checked it against your numbers.",
            "",
            "- **What changed:** Search brought more visits. Ads stayed flat.",
            "- **What worked:** The guide and the Tuesday email.",
            "- **Next week:** Test a new ad. Update the guide.",
          ].join("\n"),
      attachments: phone ? [] : [CLIENT_REPORT],
    },
    { at: 10_400, kind: "progress", detail: "Asking for your review" },
    { at: 11_500, kind: "review", questions: [REPORT_QUESTION], followUp: reportFollowUp },
  ],
});

const PRICE_LIST = csv("price-list", "price-list.csv", 3_072);
const QUOTE_DRAFT: AttachmentSummary = {
  ...landingAttachment("quote-draft", "quote-draft.pdf", 48_128, "application/pdf"),
  previewKind: "pdf",
};

const QUOTE_EMAIL: UiConfirmBlock = {
  type: "confirm",
  title: sourceText("status.agent.gmailSend.title"),
  fields: [
    { label: sourceText("status.agent.gmailSend.from"), value: VISITOR_EMAIL },
    { label: sourceText("status.agent.gmailSend.to"), value: "customer@example.com" },
    { label: sourceText("status.agent.gmailSend.subject"), value: "Your quote for the kitchen and the hall" },
  ],
  preview: [
    "```text",
    "Hi,",
    "The quote for the kitchen and the hall is ready.",
    "When is a good time to go through it with you?",
    "```",
  ].join("\n"),
  actions: [
    { id: "send", label: sourceText("status.agent.gmailSend.send"), style: "primary", confirm: true },
    { id: "cancel", label: sourceText("status.agent.gmailSend.cancel") },
  ],
};

const smallBusiness = (phone: boolean): AudienceDemo => ({
  section: "Office",
  lead: "ada",
  agents: [
    {
      id: "ada",
      title: "Quotes",
      description: "Prepares quotes from your price list. Nothing goes out without your approval.",
      model: OPUS,
      history: {
        ask: "You prepare my quotes. Always use my price list.",
        reply: "Understood. I use your price list, and I ask you before I send anything.",
      },
      typedReply: {
        progress: "Updating quote-draft.pdf",
        answer: "Got it. I will change the quote and show it to you again. I send nothing without your approval.",
      },
    },
    {
      id: "linus",
      title: "Follow-ups",
      description: "Lists the quotes without an answer and drafts a short message for each.",
      model: SONNET,
      history: {
        ask: "Which quotes are still waiting for an answer?",
        reply: "The garden fence and the office floor. I drafted a short message for each. Nothing is sent.",
        files: [landingAttachment("follow-ups", "follow-ups.md", 1_280)],
      },
      routine: {
        name: "Open quotes",
        instruction: "List the quotes without an answer and draft a short message for each. Do not send anything.",
        weekday: 1,
        time: "08:00",
      },
      typedReply: {
        progress: "Reading the open quotes",
        answer: "I will add this to the follow-up drafts. You can read each message before it goes out.",
      },
    },
    {
      id: "grace",
      title: "Inbox",
      description: "Sorts what needs you today and what can wait.",
      model: ASTRA,
      history: {
        ask: "What needs me today?",
        reply: "One thing: the delivery moved to today, so someone must be there. The rest can wait.",
      },
      typedReply: {
        progress: "Reading the inbox",
        answer: "Noted. I will look for this in the inbox and tell you if it needs you today.",
      },
    },
  ],
  steps: [
    {
      at: 400,
      kind: "user",
      text: "A customer asks: “Can you quote for repainting the kitchen and the hall?” Prepare the quote and an email. Do not send it without my approval.",
      attachments: [PRICE_LIST],
    },
    { at: 1_400, kind: "progress", detail: "Reading price-list.csv" },
    { at: 3_300, kind: "commentary", text: "Your price list covers everything in this request." },
    { at: 4_500, kind: "progress", detail: "Preparing quote-draft.pdf" },
    {
      at: 7_200,
      kind: "answer",
      keepTurn: true,
      text: phone
        ? "The quote is in **quote-draft.pdf**. It uses the prices from your list."
        : "The quote is ready. It uses the prices from your list.",
      attachments: phone ? [] : [QUOTE_DRAFT],
    },
    { at: 8_400, kind: "progress", detail: "Writing the email" },
    {
      at: 10_500,
      kind: "review",
      block: QUOTE_EMAIL,
      questions: uiBlockFallbackQuestions(QUOTE_EMAIL),
      followUp: (answers) =>
        uiBlockResponseFromAnswers(QUOTE_EMAIL, answers)?.actionId === "send"
          ? {
              progress: "Sending the email",
              answer:
                "The email is on its way to your customer. If there is no answer, Linus will draft a follow-up for you.",
            }
          : {
              progress: "Keeping the draft",
              answer: "Nothing was sent. The quote stays a draft. Tell me what to change.",
            },
    },
  ],
});

const FOUNDERS: AudienceDemo = {
  section: "Product",
  lead: "grace",
  agents: [
    {
      id: "grace",
      title: "Support",
      description: "Reads customer messages, drafts replies and passes bugs to Linus.",
      model: OPUS,
      history: {
        ask: "You handle support. Draft the replies and pass bugs to Linus.",
        reply: "Understood. I draft, you send. Bugs go to Linus.",
      },
      typedReply: {
        progress: "Reading the customer messages",
        answer: "Got it. I will change the draft. You send the reply when you are happy with it.",
      },
    },
    {
      id: "linus",
      title: "Code",
      description: "Finds the cause of a bug, writes the fix and opens a pull request for your review.",
      model: ASTRA,
      history: {
        ask: "Fix the login on Safari.",
        reply: "The fix is in a pull request for you to review. The login now works on Safari, and the tests pass.",
      },
      typedReply: {
        progress: "Reading the code",
        answer: "On it. I will make the change in a branch and open a pull request for your review.",
      },
    },
    {
      id: "ada",
      title: "Changelog",
      description: "Collects what shipped and drafts the weekly product update.",
      model: SONNET,
      history: {
        ask: "Draft this week’s product update.",
        reply:
          "The draft is ready for your review: export to CSV is new, search opens faster, and login works on Safari.",
        files: [landingAttachment("changelog", "changelog.md", 1_792)],
      },
      routine: {
        name: "Weekly product update",
        instruction: "Collect what changed this week, draft a short post and wait for my review.",
        weekday: 5,
        time: "16:00",
      },
      typedReply: {
        progress: "Reading changelog.md",
        answer: "I will add this to Friday’s product update. The draft waits for your review.",
      },
    },
  ],
  steps: [
    {
      at: 400,
      kind: "user",
      text: "A customer wrote: “The export button does nothing.” Find out why and draft a reply.",
    },
    { at: 1_200, kind: "progress", detail: "Trying the export button" },
    { at: 2_700, kind: "commentary", text: "The customer is right. This is a bug, so I will pass it to Linus." },
    {
      at: 3_600,
      kind: "exchange",
      text: "@Linus the export button does nothing when you click it. Please find the cause and fix it.",
      recipientAgentIds: ["linus"],
    },
    { at: 4_600, kind: "progress", detail: "Waiting for Linus" },
    {
      at: 7_800,
      kind: "teammate-reply",
      agentId: "linus",
      summary: "Found it. The button was switched off and never switched on again. The fix is ready for review.",
      answer: [
        "The export button was switched off and never switched on again. The fix is in a pull request for review:",
        "",
        "```diff",
        "- <Button disabled>Export</Button>",
        "+ <Button onClick={exportFile}>Export</Button>",
        "```",
      ].join("\n"),
    },
    { at: 8_800, kind: "progress", detail: "Writing the reply" },
    {
      at: 10_100,
      kind: "answer",
      text: [
        "Linus found the bug. The fix waits for your review:",
        "",
        "```diff",
        "- <Button disabled>Export</Button>",
        "+ <Button onClick={exportFile}>Export</Button>",
        "```",
        "",
        "Here is the reply. I have not sent it.",
        "",
        "> Thanks for the report. The export button was switched off by mistake. We will tell you when the fix is live.",
      ].join("\n"),
    },
  ],
};

const ORDERS = csv("orders", "orders.csv", 5_120);

const AI_CONSULTANTS: AudienceDemo = {
  section: "Client process",
  lead: "linus",
  agents: [
    {
      id: "linus",
      title: "Order desk",
      description: "Reads the orders, finds the ones that need a person and drafts the messages.",
      model: OPUS,
      history: {
        ask: "You run the order desk. A person approves every message.",
        reply: "Understood. I read the orders and draft the messages. A person approves each one.",
      },
      typedReply: {
        progress: "Reading orders.csv",
        answer: "Got it. I will use this for the order desk. A person still approves every message.",
      },
    },
    {
      id: "ada",
      title: "Weekly summary",
      description: "Collects the week’s orders and writes the summary.",
      model: SONNET,
      history: {
        ask: "Collect the week’s orders and write the summary.",
        reply: "The summary is ready. It lists the finished orders, the open ones and what needs a decision.",
        files: [landingAttachment("weekly-summary", "weekly-summary.docx", 18_432)],
      },
      routine: {
        name: "Weekly summary",
        instruction: "Collect the week’s orders and write the summary.",
        weekday: 4,
        time: "08:00",
      },
      typedReply: {
        progress: "Reading the orders",
        answer: "I will add this to the weekly summary and show you the draft.",
      },
    },
    {
      id: "grace",
      title: "Customer questions",
      description: "Drafts answers to customer questions from the client’s own documents.",
      model: ASTRA,
      history: {
        ask: "Draft an answer: can I change my delivery date?",
        reply: "The draft is ready. It uses the delivery rules from the client’s handbook and waits for approval.",
      },
      typedReply: {
        progress: "Reading the handbook",
        answer: "I will draft an answer from the client’s documents. A person approves it before it goes out.",
      },
    },
  ],
  steps: [
    {
      at: 400,
      kind: "user",
      text: "Which of today’s orders need a person?",
      attachments: [ORDERS],
    },
    { at: 1_000, kind: "progress", detail: "Reading orders.csv" },
    {
      at: 2_400,
      kind: "answer",
      text: [
        "Two orders need a person:",
        "",
        "- **Garden table:** the delivery address is missing.",
        "- **Wool rug:** the customer asked for another size.",
      ].join("\n"),
    },
    { at: 4_600, kind: "model", model: ASTRA },
    {
      at: 7_000,
      kind: "user",
      text: "I switched you from Claude to ChatGPT. Continue: draft a message for each order.",
    },
    { at: 7_800, kind: "progress", detail: "Writing messages.md" },
    {
      at: 9_800,
      kind: "answer",
      text: [
        "I still have your instructions, orders.csv and this conversation. Here are the two drafts:",
        "",
        "- **Garden table:** “Hi, which address should we deliver the table to?”",
        "- **Wool rug:** “Hi, we can change the size. Which one would you like?”",
        "",
        "Both wait for a person to approve them.",
      ].join("\n"),
      attachments: [landingAttachment("messages", "messages.md", 1_024)],
    },
  ],
};

const RESEARCH = landingAttachment("research", "research.md", 2_304);
const MORNING_PROMPT = "Summarize what is new since yesterday.";

function claudeChatgpt(now: Date): AudienceDemo {
  return {
    section: "My team",
    lead: "grace",
    agents: [
      {
        id: "grace",
        title: "Planning",
        description: "Writes your morning brief and keeps the day in order.",
        model: SONNET,
        history: {
          ask: "You plan my day. Keep it short.",
          reply: "Understood. I will keep it short and put what needs you first.",
        },
        typedReply: {
          progress: "Updating the morning brief",
          answer: "Got it. I will use this in the next morning brief.",
        },
      },
      {
        id: "ada",
        title: "Research",
        description: "Collects sources and notes and shares them with the team.",
        model: OPUS,
        history: {
          ask: "Collect ideas for the next newsletter.",
          reply: "Done. The ideas and the sources are in newsletter-ideas.md. Linus can write from it.",
          files: [landingAttachment("newsletter-ideas", "newsletter-ideas.md", 3_328)],
        },
        typedReply: {
          progress: "Looking for sources",
          answer: "I will look into this and share a file with the sources, so Grace and Linus can use it.",
        },
      },
      {
        id: "linus",
        title: "Writing",
        description: "Turns the research into drafts.",
        model: SONNET,
        history: {
          ask: "Write the newsletter from Ada’s ideas.",
          reply: "The draft is ready. I wrote it from Ada’s file, so you did not have to copy anything.",
          files: [landingAttachment("newsletter-draft", "newsletter-draft.md", 3_840)],
        },
        typedReply: {
          progress: "Writing a draft",
          answer: "On it. I will write a draft and share the file with you and the team.",
        },
      },
    ],
    steps: [
      {
        at: 900,
        kind: "status",
        status: agentStatus(["claude", "codex"]),
        usage: accountUsage(now, ["claude", "codex"]),
      },
      { at: 1_700, kind: "model", model: ASTRA },
      {
        at: 2_100,
        kind: "user",
        text: `I connected my ChatGPT plan and moved you to it. Every weekday morning I type: “${MORNING_PROMPT}” Turn it into a routine and run it once.`,
      },
      { at: 2_600, kind: "progress", detail: "Creating the routine" },
      {
        at: 4_000,
        kind: "routine",
        name: "Morning brief",
        instruction: MORNING_PROMPT,
        schedule: { kind: "weekdays", time: "08:00" },
      },
      {
        at: 5_000,
        kind: "exchange",
        text: "@Ada please collect what is new since yesterday and share the file with me.",
        recipientAgentIds: ["ada"],
      },
      {
        at: 7_900,
        kind: "teammate-reply",
        agentId: "ada",
        summary: "Done. Everything new since yesterday is in research.md.",
        answer: "Everything new since yesterday is in research.md. I shared it with Grace.",
        attachments: [RESEARCH],
      },
      { at: 8_800, kind: "progress", detail: "Reading research.md" },
      {
        at: 10_000,
        kind: "answer",
        text: [
          "The routine runs every weekday at 8:00 AM. Here is the first brief, from Ada’s file:",
          "",
          "- **New:** Linus finished the newsletter draft.",
          "- **Needs you:** Pick a title for it.",
          "- **Can wait:** Two ideas for the next issue.",
        ].join("\n"),
        attachments: [landingAttachment("morning-brief", "morning-brief.md", 1_152), RESEARCH],
      },
    ],
  };
}

function agentStatus(connected: readonly Plan[]): AgentStatus {
  const row = (id: Plan, version: string) => ({
    id,
    state: connected.includes(id) ? ("available" as const) : ("sign-in-required" as const),
    version,
    message: null,
    email: connected.includes(id) ? VISITOR_EMAIL : null,
  });
  return {
    ...STORY_AGENT_STATUS,
    auth: { kind: "chatgpt", email: VISITOR_EMAIL },
    providers: [row("claude", "2.1.231"), row("codex", "0.144.1")],
  };
}

function accountUsage(now: Date, connected: readonly Plan[]): AccountUsage {
  const resetsIn = (hours: number) => Math.round((now.getTime() + hours * 60 * MINUTE_MS) / 1_000);
  return {
    limits: connected.map((id) => ({
      id,
      primary: { usedPercent: id === "claude" ? 12 : 4, windowDurationMins: 300, resetsAt: resetsIn(4) },
      secondary: { usedPercent: id === "claude" ? 9 : 2, windowDurationMins: 10_080, resetsAt: resetsIn(120) },
    })),
  };
}

function audienceDemo(slug: AudienceSlug, now: Date, phone: boolean): AudienceDemo {
  switch (slug) {
    case "agencies":
      return agencies(phone);
    case "small-business":
      return smallBusiness(phone);
    case "founders":
      return FOUNDERS;
    case "ai-consultants":
      return AI_CONSULTANTS;
    case "claude-chatgpt":
      return claudeChatgpt(now);
  }
}

function historyMessages(
  { id, history }: AudienceAgent,
  minutesAgo: number,
  at: (minutesAgo: number) => string,
): ConversationMessage[] {
  return [
    {
      id: `audience-${id}-ask`,
      author: "user",
      source: "user",
      text: history.ask,
      createdAt: at(minutesAgo + 1),
      status: "completed",
    },
    {
      id: `audience-${id}-reply`,
      author: "assistant",
      source: "assistant",
      itemType: "final_answer",
      text: history.reply,
      createdAt: at(minutesAgo),
      status: "completed",
      ...(history.files ? { attachments: history.files } : {}),
    },
  ];
}

function minutesUntil(now: Date, weekday: number, time: string): number {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  next.setDate(next.getDate() + ((weekday - next.getDay() + 7) % 7));
  if (next <= now) next.setDate(next.getDate() + 7);
  return (next.getTime() - now.getTime()) / MINUTE_MS;
}

const LAST_ACTIVE_MINUTES = [24, 47, 68] as const;

export function createAudienceDemo(
  slug: AudienceSlug,
  now: Date,
): { options: MockOpenBotOptions; story: LandingDemoStory } {
  const demo = audienceDemo(slug, now, window.innerWidth < PHONE_FRAME_WIDTH);
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * MINUTE_MS).toISOString();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const minutesOf = (index: number) => LAST_ACTIVE_MINUTES[index] ?? 90;
  const agents = demo.agents.map(
    (agent, index): ClientAgentSummary => ({
      id: agent.id,
      ...CAST[agent.id],
      ...agent.model,
      title: agent.title,
      description: agent.description,
      preview: agent.history.reply,
      notifications: true,
      threadId: `thread-${agent.id}`,
      workspacePath: `/mock/OpenBot/Agents/${agent.id}`,
      updatedAt: at(minutesOf(index)),
      avatarUrl: null,
    }),
  );
  const snapshots: Record<string, ConversationSnapshot> = Object.fromEntries(
    demo.agents.map((agent, index) => [
      agent.id,
      {
        agentId: agent.id,
        threadId: `thread-${agent.id}`,
        activeTurnId: null,
        revision: 1,
        messages: historyMessages(agent, minutesOf(index), at),
      },
    ]),
  );
  const connected: readonly Plan[] = slug === "claude-chatgpt" ? ["claude"] : ["claude", "codex"];
  const sectionId = "section-audience";
  const agentIds = demo.agents.map((agent) => agent.id);
  return {
    options: {
      authState: { status: "signed_in", user: { id: "user-1", email: VISITOR_EMAIL, name: "You", avatarUrl: null } },
      agentStatus: agentStatus(connected),
      usage: accountUsage(now, connected),
      sentMessageStats: { firstSentAt: null, sentCount: 0 },
      updateStatus: landingUpdateStatus(at),
      storyForeignAgent: false,
      agents,
      snapshots,
      conversationReads: landingConversationReads(snapshots),
      runtimeSnapshot: landingRuntimeSnapshot(
        agents,
        Object.fromEntries(agentIds.map((id) => [id, CONTEXT_TOKENS.before])),
      ),
      servers: [landingLocalServer({ name: "My agents", active: true, logoUrl: productionLogoUrl })],
      directThreads: [],
      directSnapshots: {},
      presence: { serverId: "local", updatedAt: at(0), members: [] },
      channels: [],
      sidebarLayout: {
        revision: 1,
        sections: [{ id: sectionId, name: demo.section }],
        order: [sectionId, SIDEBAR_UNASSIGNED_SECTION_ID],
        agentAssignments: Object.fromEntries(agentIds.map((id) => [id, sectionId])),
        agentOrder: agentIds,
      },
      browserTabs: [],
      browserControlState: { sessions: [] },
      remoteDesktopSessions: [],
      hostUpdate: LANDING_HOST_UPDATE,
      routines: Object.fromEntries(
        demo.agents.map(({ id, routine }) => [
          id,
          routine
            ? [
                landingRoutine(at, timezone, id, `audience-routine-${id}`, {
                  name: routine.name,
                  instruction: routine.instruction,
                  active: true,
                  schedule: { kind: "weekly", weekday: routine.weekday, time: routine.time },
                  nextRunInMinutes: minutesUntil(now, routine.weekday, routine.time),
                }),
              ]
            : [],
        ]),
      ),
      routineRuns: {},
    },
    story: {
      leadAgentId: demo.lead,
      scenes: { [demo.lead]: { agentId: demo.lead, steps: demo.steps } },
      typedReplies: Object.fromEntries(demo.agents.map((agent) => [agent.id, agent.typedReply])),
      directScripts: {},
      contextTokens: Object.fromEntries(agentIds.map((id) => [id, CONTEXT_TOKENS])),
    },
  };
}
