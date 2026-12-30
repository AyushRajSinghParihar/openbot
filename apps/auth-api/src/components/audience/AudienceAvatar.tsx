import { createSignal, lazy, onSettled, Show } from "solid-js";
import type { LandingTeammate } from "../../lib/landing-content";

const AgentAvatar = lazy(() =>
  import("@openbot/ui/features/agents/AgentAvatar").then((module) => ({ default: module.AgentAvatar })),
);

export function AudienceAvatar(props: { agent: LandingTeammate }) {
  const [mounted, setMounted] = createSignal(false);
  onSettled(() => {
    setMounted(true);
  });
  return (
    <span class="audience-face" aria-hidden="true">
      <Show when={mounted()}>
        <AgentAvatar
          seed={props.agent.avatarSeed}
          hue={props.agent.avatarHue}
          motion="hover"
          followPointer
          class="audience-face-art"
        />
      </Show>
    </span>
  );
}
