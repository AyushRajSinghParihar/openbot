import { fileReferenceBadge, fileReferenceTone } from "@openbot/brand/file-reference";
import { createSignal, lazy, onSettled, Show } from "solid-js";
import type { AudienceVisual } from "../../../lib/audience-pages";
import type { LandingTeammate } from "../../../lib/landing-content";
import { LandingIcon, type LandingIconName } from "../../landing/LandingIcon";

const AgentAvatar = lazy(() =>
  import("@openbot/ui/features/agents/AgentAvatar").then((module) => ({ default: module.AgentAvatar })),
);

export type VisualOf<Kind extends AudienceVisual["kind"]> = Extract<AudienceVisual, { kind: Kind }>;

type VisualStatusTone = "waiting" | "ready" | "draft";

const STATUS_ICONS: Record<VisualStatusTone, LandingIconName> = {
  waiting: "user-check",
  ready: "check",
  draft: "contact",
};

export function VisualAvatar(props: { agent: LandingTeammate; size: "small" | "medium" | "large" | "hero" }) {
  const [mounted, setMounted] = createSignal(false);
  onSettled(() => {
    setMounted(true);
  });
  return (
    <span class="audience-visual-avatar" data-size={props.size}>
      <Show when={mounted()}>
        <AgentAvatar
          seed={props.agent.avatarSeed}
          hue={props.agent.avatarHue}
          motion="hover"
          class="audience-visual-face"
        />
      </Show>
    </span>
  );
}

export function VisualFile(props: { name: string; paper?: boolean }) {
  return (
    <span
      class="audience-visual-file"
      data-file-tone={fileReferenceTone(props.name)}
      data-paper={props.paper ? "" : undefined}
    >
      <span class="audience-visual-file-badge">{fileReferenceBadge(props.name)}</span>
      <span class="audience-visual-file-name">{props.name}</span>
    </span>
  );
}

export function VisualStatus(props: { tone: VisualStatusTone; label: string }) {
  return (
    <span class="audience-visual-status" data-tone={props.tone}>
      <LandingIcon name={STATUS_ICONS[props.tone]} class="audience-visual-icon" />
      {props.label}
    </span>
  );
}

export function VisualSchedule(props: { label: string }) {
  return (
    <span class="audience-visual-schedule">
      <LandingIcon name="clock" class="audience-visual-icon" />
      {props.label}
    </span>
  );
}
