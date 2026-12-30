import { createEffect, createSignal, onSettled, Show } from "solid-js";
import { AUDIENCE_TEXT, type AudiencePageContent } from "../../lib/audience-pages";
import { watchNearViewport } from "../content/watchNearViewport";
import { createLandingReveal } from "../landing/createLandingReveal";
import { LandingBeam } from "../landing/LandingBeam";
import { type AudienceDownload, AudienceDownloadButton } from "./AudienceDownload";
import { AudiencePhoneLink } from "./AudiencePhoneLink";
import "./AudienceClosing.css";

export function AudienceClosing(props: {
  page: AudiencePageContent;
  last: AudienceDownload | undefined;
  onDownload: (download: AudienceDownload) => void;
}) {
  const text = AUDIENCE_TEXT.closing;
  let section: HTMLElement | undefined;
  let action: HTMLDivElement | undefined;
  let message: HTMLDivElement | undefined;
  let begin = () => {};
  const started = new Promise<void>((resolve) => {
    begin = resolve;
  });
  const [near, setNear] = createSignal(false);
  const [lit, setLit] = createSignal(false);
  const inView = createLandingReveal(() => message, { rootMargin: "0px 0px -12% 0px" });

  onSettled(() => (section ? watchNearViewport(section, () => setNear(true)) : undefined));
  createEffect(inView, (visible) => {
    if (visible) begin();
  });

  const button = () =>
    [...(action?.querySelectorAll<HTMLElement>(".audience-download-split, .landing-button") ?? [])].find(
      (element) => element.offsetWidth > 0,
    );

  return (
    <section ref={section} class="audience-closing" aria-labelledby="audience-closing-title">
      <h2 id="audience-closing-title" class="audience-closing-title">
        {props.page.closing}
      </h2>
      <div class="audience-closing-stage">
        <Show when={near()}>
          <LandingBeam
            surface={() => message}
            source={button}
            beamPosition={0.5}
            color={props.page.beam}
            tint={() => props.page.beam}
            start={started}
            onImpact={() => setLit(true)}
            class="audience-closing-beam"
          />
        </Show>
        <div ref={action} class="audience-closing-action">
          <div class="audience-for-computer">
            <AudienceDownloadButton label={text.action} last={props.last} onDownload={props.onDownload} />
          </div>
          <AudiencePhoneLink
            label={AUDIENCE_TEXT.phone.submit}
            class="landing-button landing-button-primary landing-button-lg"
          />
        </div>
        <div ref={message} class="audience-closing-message" data-lit={lit() ? "true" : "false"}>
          <div class="audience-closing-copy">
            <p class="audience-closing-label">{text.label}</p>
            <p class="audience-closing-prompt">{props.page.starterPrompt}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
