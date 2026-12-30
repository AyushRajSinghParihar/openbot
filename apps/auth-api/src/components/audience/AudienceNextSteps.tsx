import { AppLogo, PlatformLogo, ProviderLogo, type ProviderLogoVariant } from "@openbot/brand";
import { createSignal, createUniqueId, For, lazy, Match, onCleanup, onSettled, Show, Switch } from "solid-js";
import { AUDIENCE_TEXT } from "../../lib/audience-pages";
import { GRACE } from "../../lib/landing-content";
import { EXTERNAL_LINK_REL, OPENBOT_DOWNLOAD_PAGE_LINKS } from "../../lib/landing-links";
import { LandingIcon } from "../landing/LandingIcon";
import type { AudienceDownload } from "./AudienceDownload";
import "./AudienceNextSteps.css";

const AgentAvatar = lazy(() =>
  import("@openbot/ui/features/agents/AgentAvatar").then((module) => ({ default: module.AgentAvatar })),
);

const PLAN_PROVIDERS = ["claude", "codex", "antigravity", "grok"] as const satisfies readonly ProviderLogoVariant[];

const COPIED_MS = 2_000;

type CopyState = "idle" | "copied" | "failed";

async function copyText(text: string, element: HTMLElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const selection = window.getSelection();
    selection?.selectAllChildren(element);
    const copied = document.execCommand("copy");
    if (copied) selection?.removeAllRanges();
    return copied;
  }
}

export function AudienceNextSteps(props: { prompt: string; download: AudienceDownload; onBack: () => void }) {
  const headingId = createUniqueId();
  const text = AUDIENCE_TEXT.next;
  let heading: HTMLHeadingElement | undefined;

  onSettled(() => {
    heading?.focus({ preventScroll: true });
  });

  return (
    <section class="audience-next" aria-labelledby={headingId} data-platform={props.download.platform}>
      <header class="audience-next-header">
        <h1 ref={heading} id={headingId} tabindex="-1">
          {text.heading}
        </h1>
        <p>
          {text.retryNote}{" "}
          <a href={props.download.href} data-download-retry="true">
            {text.retry}
          </a>
        </p>
      </header>

      <ol class="audience-next-steps">
        <li class="audience-next-step" data-step="install">
          <div class="audience-next-picture" aria-hidden="true">
            <InstallerPicture platform={props.download.platform} />
          </div>
          <div class="audience-next-copy">
            <StepTitle number={1} text={text.steps[0]} />
            <p>
              {text.installer[props.download.platform].note}
              <Show when={props.download.platform === "linux"}>
                {" "}
                <a href={OPENBOT_DOWNLOAD_PAGE_LINKS.linux} target="_blank" rel={EXTERNAL_LINK_REL}>
                  {text.installer.linux.guide}
                </a>
              </Show>
            </p>
          </div>
        </li>
        <li class="audience-next-step" data-step="plan">
          <div class="audience-next-picture" aria-hidden="true">
            <div class="audience-next-plans">
              <For each={PLAN_PROVIDERS}>
                {(provider) => (
                  <span data-provider={provider}>
                    <ProviderLogo provider={provider} />
                  </span>
                )}
              </For>
            </div>
          </div>
          <div class="audience-next-copy">
            <StepTitle number={2} text={text.steps[1]} />
            <p>{text.planNote}</p>
          </div>
        </li>
        <li class="audience-next-step" data-step="message">
          <StepTitle number={3} text={text.steps[2]} />
          <FirstMessage prompt={props.prompt} />
        </li>
      </ol>

      <button type="button" class="audience-next-back" onClick={() => props.onBack()}>
        <LandingIcon name="chevron-down" />
        {text.back}
      </button>
    </section>
  );
}

function StepTitle(props: { number: number; text: string }) {
  return (
    <h2 class="audience-next-title">
      <span class="audience-next-number">{props.number}</span>
      {props.text}
    </h2>
  );
}

function FirstMessage(props: { prompt: string }) {
  const text = AUDIENCE_TEXT.next;
  const [state, setState] = createSignal<CopyState>("idle");
  let message: HTMLParagraphElement | undefined;
  let reset: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(reset));

  async function copy(): Promise<void> {
    if (!message) return;
    clearTimeout(reset);
    const copied = await copyText(props.prompt, message);
    setState(copied ? "copied" : "failed");
    if (copied) reset = setTimeout(() => setState("idle"), COPIED_MS);
  }

  return (
    <div class="audience-next-chat">
      <div class="audience-next-face" aria-hidden="true">
        <AgentAvatar seed={GRACE.avatarSeed} hue={GRACE.avatarHue} motion="hover" followPointer />
      </div>
      <div class="audience-next-message">
        <h3>{text.promptLabel}</h3>
        <p ref={message} class="audience-next-prompt">
          {props.prompt}
        </p>
        <div class="audience-next-actions">
          <p class="audience-next-feedback" role="status" data-state={state()}>
            {state() === "copied" ? text.copied : state() === "failed" ? text.copyFailed : ""}
          </p>
          <button type="button" class="audience-next-copy-button" data-state={state()} onClick={copy}>
            <span class="audience-next-copy-icons" aria-hidden="true">
              <LandingIcon name="copy" />
              <LandingIcon name="check" />
            </span>
            {state() === "copied" ? text.copied : text.copy}
          </button>
        </div>
      </div>
    </div>
  );
}

function InstallerPicture(props: { platform: AudienceDownload["platform"] }) {
  const text = AUDIENCE_TEXT.next.picture;
  return (
    <Switch>
      <Match when={props.platform === "macos"}>
        <div class="audience-next-window" data-kind="mac">
          <span class="audience-next-lights">
            <i />
            <i />
            <i />
          </span>
          <div class="audience-next-drag">
            <span class="audience-next-app">
              <AppLogo variant="production" />
              {text.app}
            </span>
            <svg class="audience-next-arrow" viewBox="0 0 64 20" fill="none" aria-hidden="true">
              <path d="M3 15C18 3 40 3 56 12" />
              <path d="M49 13.5 57.5 12.8 54 5" />
            </svg>
            <span class="audience-next-app">
              <svg class="audience-next-folder" viewBox="0 0 56 56" fill="none" aria-hidden="true">
                <path
                  class="audience-next-folder-back"
                  d="M4 15a6 6 0 0 1 6-6h11.5a6 6 0 0 1 4.6 2.1l2.4 2.9H46a6 6 0 0 1 6 6v20H4Z"
                />
                <rect class="audience-next-folder-front" x="4" y="18" width="48" height="30" rx="6" />
                <path class="audience-next-folder-mark" d="M28 25.5 20.8 40M28 25.5 35.2 40M19 36h18" />
              </svg>
              {text.applications}
            </span>
          </div>
        </div>
      </Match>
      <Match when={props.platform === "windows"}>
        <div class="audience-next-window" data-kind="windows">
          <div class="audience-next-titlebar">
            <PlatformLogo platform="windows" />
            {text.setup}
            <svg viewBox="0 0 10 10" fill="none" aria-hidden="true">
              <path d="m1 1 8 8M9 1 1 9" />
            </svg>
          </div>
          <div class="audience-next-setup">
            <AppLogo variant="production" />
            <div>
              <span>{text.installing}</span>
              <span class="audience-next-progress" />
            </div>
          </div>
        </div>
      </Match>
      <Match when={props.platform === "linux"}>
        <div class="audience-next-window" data-kind="linux">
          <div class="audience-next-file">
            <AppLogo variant="production" />
            {text.file}
          </div>
          <div class="audience-next-permission">
            {text.permission}
            <span class="audience-next-switch" />
          </div>
        </div>
      </Match>
    </Switch>
  );
}
