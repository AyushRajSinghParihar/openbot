import { createSignal, lazy, onSettled, Show } from "solid-js";
import type { LandingTeammate } from "../../lib/landing-content";
import "./AudienceAvatar.css";

const AgentAvatar = lazy(() =>
  import("@openbot/ui/features/agents/AgentAvatar").then((module) => ({ default: module.AgentAvatar })),
);

export function AudienceAvatar(props: {
  agent: LandingTeammate;
  size?: "small" | "medium" | "large" | "hero" | "message";
  followPointer?: boolean;
}) {
  const [mounted, setMounted] = createSignal(false);
  onSettled(() => {
    setMounted(true);
  });
  return (
    <span class="audience-face" data-size={props.size} aria-hidden="true">
      <Show when={mounted()}>
        <AgentAvatar
          seed={props.agent.avatarSeed}
          hue={props.agent.avatarHue}
          motion="hover"
          followPointer={props.followPointer === true}
          class="audience-face-art"
        />
      </Show>
    </span>
  );
}
