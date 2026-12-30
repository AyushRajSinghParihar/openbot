import { AppLogo } from "@openbot/brand";
import { Star } from "@openbot/ui/icons";
import { Link } from "@tanstack/solid-router";
import { Show } from "solid-js";
import { AUDIENCE_TEXT } from "../../lib/audience-pages";
import { GITHUB_STAR_COUNT } from "../../lib/github-stars";
import { EXTERNAL_LINK_REL, OPENBOT_LINKS } from "../../lib/landing-links";
import { createStuckHeader } from "../landing/createStuckHeader";
import { LandingIcon } from "../landing/LandingIcon";
import { useSiteChrome } from "../landing/SiteText";
import { AudiencePhoneLink } from "./AudiencePhoneLink";

export function AudienceHeader(props: { guide: boolean }) {
  const chrome = useSiteChrome();
  const { stuckAttribute, pageTopRef } = createStuckHeader();

  return (
    <>
      <span ref={pageTopRef} class="site-header-page-top" aria-hidden="true" />
      <header class="landing-header audience-header" data-enter="header" data-stuck={stuckAttribute()}>
        <div class="site-header-brand">
          <Link to="/" class="landing-brand" aria-label={chrome().text.home}>
            <AppLogo variant="production" class="landing-brand-logo" />
            <span>OpenBot</span>
          </Link>
          <a href={OPENBOT_LINKS.repository} target="_blank" rel={EXTERNAL_LINK_REL} class="site-github">
            <span class="sr-only">{chrome().text.github}</span>
            <Star size={13} aria-hidden="true" />
            <span>{GITHUB_STAR_COUNT}</span>
          </a>
        </div>
        <Show when={!props.guide}>
          <div class="site-header-actions">
            <a
              href={OPENBOT_LINKS.download}
              class="landing-button landing-button-secondary landing-button-sm landing-button-glass audience-for-computer"
            >
              <LandingIcon name="download" />
              {AUDIENCE_TEXT.header.download}
            </a>
            <AudiencePhoneLink
              label={AUDIENCE_TEXT.header.phone}
              class="landing-button landing-button-secondary landing-button-md landing-button-glass"
            />
          </div>
        </Show>
      </header>
    </>
  );
}
