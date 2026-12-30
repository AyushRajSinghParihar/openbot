import { PlatformLogo, ProviderLogo, type ProviderLogoVariant } from "@openbot/brand";
import { Star } from "@openbot/ui/icons";
import { createSignal, For, onSettled, Show } from "solid-js";
import { landingAnalytics } from "../../lib/analytics";
import { AUDIENCE_TEXT, type AudienceExample, type AudiencePageContent } from "../../lib/audience-pages";
import { audiencePath } from "../../lib/audience-paths";
import { DOWNLOAD_PLATFORM_ORDER } from "../../lib/download-platforms";
import { GITHUB_STAR_COUNT } from "../../lib/github-stars";
import { LANDING_TEAM } from "../../lib/landing-content";
import { isMobileDevice } from "../../lib/mobile-apps";
import { createLandingReveal } from "../landing/createLandingReveal";
import { LandingAppPreview } from "../landing/LandingAppPreview";
import { LandingIcon } from "../landing/LandingIcon";
import { AudienceAvatar } from "./AudienceAvatar";
import { AudienceControl } from "./AudienceControl";
import { type AudienceDownload, AudienceDownloadButton } from "./AudienceDownload";
import { AudienceFooter } from "./AudienceFooter";
import { AudienceHeader } from "./AudienceHeader";
import { AudienceNextSteps } from "./AudienceNextSteps";
import { AudiencePhoneForm } from "./AudiencePhoneForm";
import { AUDIENCE_PHONE_ID, AudiencePhoneLink } from "./AudiencePhoneLink";
import { ExampleVisual } from "./ExampleVisual";
import "./AudiencePage.css";

const MODEL_LOGOS: readonly ProviderLogoVariant[] = ["claude", "codex", "antigravity", "grok"];
const AUDIENCE_AFTER_DEMO_ID = "after-demo";

type Device = "phone" | "computer";

interface DownloadProps {
  last: AudienceDownload | undefined;
  onDownload: (download: AudienceDownload) => void;
}

export function AudiencePage(props: { page: AudiencePageContent }) {
  const [device, setDevice] = createSignal<Device>();
  const [download, setDownload] = createSignal<AudienceDownload>();
  const [last, setLast] = createSignal<AudienceDownload>();
  const guide = () => download() !== undefined;

  onSettled(() => landingAnalytics.start(document, window.location.hostname, audiencePath(props.page.slug)));
  onSettled(() => {
    setDevice(isMobileDevice(navigator) ? "phone" : "computer");
  });

  const show = (next: AudienceDownload | undefined) => {
    if (next) setLast(next);
    setDownload(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <div class="landing-page audience-page" lang="en" data-audience={props.page.slug} data-device={device()}>
      <AudienceHeader guide={guide()} />
      <main>
        <Show when={download()} fallback={<AudienceContent page={props.page} last={last()} onDownload={show} />}>
          {(started) => (
            <AudienceNextSteps prompt={props.page.starterPrompt} download={started()} onBack={() => show(undefined)} />
          )}
        </Show>
      </main>
      <AudienceFooter />
    </div>
  );
}

function AudienceContent(props: { page: AudiencePageContent } & DownloadProps) {
  return (
    <>
      <AudienceHero page={props.page} last={props.last} onDownload={props.onDownload} />
      <AudienceTrust />
      <AudienceExamples page={props.page} />
      <AudienceSteps />
      <AudienceControl approval={props.page.approval} />
      <AudienceFaq />
      <AudienceClosing last={props.last} onDownload={props.onDownload} />
    </>
  );
}

function AudienceTeam() {
  return (
    <span class="audience-team" aria-hidden="true">
      <For each={LANDING_TEAM}>{(agent) => <AudienceAvatar agent={agent} followPointer />}</For>
    </span>
  );
}

function AudienceHero(props: { page: AudiencePageContent } & DownloadProps) {
  let action: HTMLDivElement | undefined;
  onSettled(() => {
    if (props.last) action?.querySelector("a")?.focus({ preventScroll: true });
  });

  return (
    <section class="audience-hero" aria-labelledby="audience-title">
      <h1 id="audience-title">{props.page.heading}</h1>
      <p class="audience-intro">{props.page.intro}</p>
      <div ref={action} id="download" class="audience-hero-action audience-for-computer">
        <AudienceDownloadButton last={props.last} onDownload={props.onDownload} />
      </div>
      <div id={AUDIENCE_PHONE_ID} class="audience-hero-action audience-for-phone">
        <AudienceTeam />
        <AudiencePhoneForm slug={props.page.slug} />
      </div>
      <p class="audience-price">{AUDIENCE_TEXT.priceNote}</p>
      <div class="audience-demo audience-for-computer">
        <a class="audience-skip" href={`#${AUDIENCE_AFTER_DEMO_ID}`}>
          {AUDIENCE_TEXT.demo.skip}
        </a>
        <AudienceTeam />
        <LandingAppPreview
          scene={props.page.slug}
          title={AUDIENCE_TEXT.demo.title}
          loadingLabel={AUDIENCE_TEXT.demo.loading}
        />
      </div>
    </section>
  );
}

function AudienceTrust() {
  return (
    <ul id={AUDIENCE_AFTER_DEMO_ID} class="audience-trust" tabindex="-1">
      <li>
        <span class="audience-logos">
          <For each={MODEL_LOGOS}>{(provider) => <ProviderLogo provider={provider} />}</For>
        </span>
        {AUDIENCE_TEXT.trust.models}
      </li>
      <li>
        <Star class="audience-trust-icon audience-star" aria-hidden="true" />
        {AUDIENCE_TEXT.trust.stars(GITHUB_STAR_COUNT)}
      </li>
      <li>
        <LandingIcon name="users" class="audience-trust-icon" />
        {AUDIENCE_TEXT.trust.people}
      </li>
    </ul>
  );
}

function AudienceExamples(props: { page: AudiencePageContent }) {
  return (
    <section class="audience-section" aria-labelledby="audience-examples-title">
      <h2 id="audience-examples-title">{AUDIENCE_TEXT.examplesHeading}</h2>
      <ul class="audience-examples">
        <For each={props.page.examples}>{(example) => <AudienceExampleCard example={example} />}</For>
      </ul>
    </section>
  );
}

function AudienceExampleCard(props: { example: AudienceExample }) {
  let stage: HTMLDivElement | undefined;
  const revealed = createLandingReveal(() => stage, { rootMargin: "0px 0px -15% 0px" });
  return (
    <li class="audience-example">
      <p class="audience-example-text">
        <strong>{props.example.title}</strong> {props.example.text}
      </p>
      <div ref={stage} class="audience-example-stage" data-revealed={revealed() ? "true" : "false"}>
        <ExampleVisual visual={props.example.visual} />
      </div>
    </li>
  );
}

function AudienceSteps() {
  const text = AUDIENCE_TEXT.steps;
  return (
    <section class="audience-section" aria-labelledby="audience-steps-title">
      <h2 id="audience-steps-title">{text.heading}</h2>
      <ol class="audience-steps">
        <li>
          <p class="audience-step-text">{text.items[0]}</p>
          <span class="audience-logos">
            <For each={DOWNLOAD_PLATFORM_ORDER}>{(platform) => <PlatformLogo platform={platform} solid />}</For>
          </span>
        </li>
        <li>
          <p class="audience-step-text">{text.items[1]}</p>
          <span class="audience-logos">
            <For each={MODEL_LOGOS}>{(provider) => <ProviderLogo provider={provider} />}</For>
          </span>
        </li>
        <li>
          <p class="audience-step-text">{text.items[2]}</p>
          <AudienceTeam />
        </li>
      </ol>
    </section>
  );
}

function AudienceFaq() {
  return (
    <section class="audience-section" aria-labelledby="audience-faq-title">
      <div class="landing-faq-layout">
        <h2 id="audience-faq-title" class="landing-faq-heading">
          {AUDIENCE_TEXT.faq.heading}
        </h2>
        <div class="landing-faq-body">
          <div class="compare-faq-list">
            <For each={AUDIENCE_TEXT.faq.items}>
              {(entry) => (
                <details class="compare-faq-item">
                  <summary class="compare-faq-question">
                    {entry.question}
                    <LandingIcon name="chevron-down" class="compare-faq-chevron" />
                  </summary>
                  <p class="compare-faq-answer">{entry.answer}</p>
                </details>
              )}
            </For>
          </div>
        </div>
      </div>
    </section>
  );
}

function AudienceClosing(props: DownloadProps) {
  return (
    <section class="audience-section audience-closing" aria-labelledby="audience-closing-title">
      <h2 id="audience-closing-title">{AUDIENCE_TEXT.closing.heading}</h2>
      <div class="audience-closing-action">
        <div class="audience-for-computer">
          <AudienceDownloadButton
            label={AUDIENCE_TEXT.closing.action}
            last={props.last}
            onDownload={props.onDownload}
          />
        </div>
        <AudiencePhoneLink
          label={AUDIENCE_TEXT.phone.submit}
          class="landing-button landing-button-primary landing-button-lg"
        />
      </div>
      <AudienceTeam />
    </section>
  );
}
