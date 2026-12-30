import { ProviderLogo, type ProviderLogoVariant } from "@openbot/brand";
import { prefersReducedMotion } from "@openbot/ui/utils";
import type { JSX } from "@solidjs/web";
import { createEffect, createSignal, createUniqueId, For, onSettled, Show } from "solid-js";
import { AUDIENCE_TEXT, type AudienceApproval, type AudiencePageContent } from "../../lib/audience-pages";
import { type DownloadPlatform, detectDownloadPlatform } from "../../lib/download-platforms";
import { createLandingReveal } from "../landing/createLandingReveal";
import { LandingIcon } from "../landing/LandingIcon";
import { AudienceInstaller } from "./AudienceInstaller";
import "./AudienceSteps.css";

const STEP_SHOWN_MS = 3_200;
const LAST_STEP = AUDIENCE_TEXT.steps.items.length - 1;
const PLANS: readonly { provider: ProviderLogoVariant; name: string }[] = [
  { provider: "claude", name: "Claude" },
  { provider: "codex", name: "ChatGPT" },
  { provider: "antigravity", name: "Gemini" },
  { provider: "grok", name: "Grok" },
];

const KEY_TARGETS: Record<string, (step: number) => number> = {
  ArrowDown: (step) => (step === LAST_STEP ? 0 : step + 1),
  ArrowRight: (step) => (step === LAST_STEP ? 0 : step + 1),
  ArrowUp: (step) => (step === 0 ? LAST_STEP : step - 1),
  ArrowLeft: (step) => (step === 0 ? LAST_STEP : step - 1),
  Home: () => 0,
  End: () => LAST_STEP,
};

export function AudienceSteps(props: { page: AudiencePageContent }) {
  const id = createUniqueId();
  const text = AUDIENCE_TEXT.steps;
  const [active, setActive] = createSignal(0);
  const [platform, setPlatform] = createSignal<DownloadPlatform>("macos");
  let stage: HTMLDivElement | undefined;
  let tabs: HTMLDivElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chosen = false;
  const revealed = createLandingReveal(() => stage, { rootMargin: "0px 0px -35% 0px" });

  onSettled(() => {
    const detected = detectDownloadPlatform(navigator);
    if (detected) setPlatform(detected);
  });

  function play(step: number): void {
    timer = setTimeout(() => {
      setActive(step);
      if (step < LAST_STEP) play(step + 1);
    }, STEP_SHOWN_MS);
  }

  createEffect(revealed, (visible) => {
    if (visible && !chosen && !prefersReducedMotion()) play(1);
    return () => clearTimeout(timer);
  });

  function choose(step: number): void {
    chosen = true;
    clearTimeout(timer);
    setActive(step);
  }

  function handleKeyDown(event: KeyboardEvent): void {
    const target = KEY_TARGETS[event.key];
    if (!target) return;
    event.preventDefault();
    const step = target(active());
    choose(step);
    tabs?.querySelectorAll<HTMLElement>("[role='tab']")[step]?.focus();
  }

  return (
    <section class="audience-section" aria-labelledby="audience-steps-title">
      <h2 id="audience-steps-title">{text.heading}</h2>
      <div class="audience-steps">
        <div
          ref={tabs}
          class="audience-steps-list"
          role="tablist"
          aria-orientation="vertical"
          aria-labelledby="audience-steps-title"
          onKeyDown={handleKeyDown}
        >
          <For each={text.items}>
            {(item, index) => (
              <button
                type="button"
                class="audience-step"
                role="tab"
                id={`${id}-tab-${index()}`}
                aria-controls={`${id}-panel-${index()}`}
                aria-selected={active() === index() ? "true" : "false"}
                tabindex={active() === index() ? 0 : -1}
                onClick={() => choose(index())}
              >
                <span class="audience-step-number">{index() + 1}</span>
                {item}
              </button>
            )}
          </For>
        </div>
        <div
          ref={stage}
          class="audience-steps-stage"
          data-revealed={revealed() ? "true" : "false"}
          style={{ "--audience-beam": props.page.beam }}
        >
          <StepPanel id={id} step={0} active={active()}>
            <div class="audience-step-installer">
              <AudienceInstaller platform={platform()} />
            </div>
          </StepPanel>
          <StepPanel id={id} step={1} active={active()}>
            <PlansPicture />
          </StepPanel>
          <StepPanel id={id} step={2} active={active()}>
            <PromptPicture prompt={props.page.starterPrompt} />
          </StepPanel>
          <StepPanel id={id} step={3} active={active()}>
            <WorkPicture approval={props.page.approval} />
          </StepPanel>
        </div>
      </div>
    </section>
  );
}

function StepPanel(props: { id: string; step: number; active: number; children: JSX.Element }) {
  return (
    <div
      class="audience-step-panel"
      role="tabpanel"
      id={`${props.id}-panel-${props.step}`}
      aria-labelledby={`${props.id}-tab-${props.step}`}
      data-active={props.active === props.step ? "true" : "false"}
    >
      {props.children}
    </div>
  );
}

function PlansPicture() {
  const text = AUDIENCE_TEXT.steps.picture;
  return (
    <div class="audience-step-plans">
      <p>{text.plans}</p>
      <ul>
        <For each={PLANS}>
          {(plan, index) => (
            <li class="audience-step-plan">
              <ProviderLogo provider={plan.provider} class="audience-step-plan-logo" />
              <span>{plan.name}</span>
              <Show when={index() === 0} fallback={<span class="audience-step-connect">{text.connect}</span>}>
                <span class="audience-step-connected">
                  <LandingIcon name="check" class="audience-step-check" />
                  {text.connected}
                </span>
              </Show>
            </li>
          )}
        </For>
      </ul>
    </div>
  );
}

function PromptPicture(props: { prompt: string }) {
  return (
    <div class="audience-step-composer">
      <p>
        <For each={props.prompt.split(" ")}>
          {(word, index) => (
            <>
              <span style={{ "--audience-word": index() }}>{word}</span>{" "}
            </>
          )}
        </For>
      </p>
      <span class="audience-step-send">
        <LandingIcon name="arrow-right" class="audience-step-arrow" />
      </span>
    </div>
  );
}

function WorkPicture(props: { approval: AudienceApproval }) {
  return (
    <div class="audience-step-work">
      <ul>
        <For each={props.approval.steps}>
          {(step, index) => (
            <li style={{ "--audience-work": index() }}>
              <span class="audience-step-done">
                <LandingIcon name="check" class="audience-step-check" />
              </span>
              {step}
            </li>
          )}
        </For>
      </ul>
      <div class="audience-step-paper">
        <strong>{props.approval.subject}</strong>
        <p>{props.approval.draft}</p>
      </div>
    </div>
  );
}
