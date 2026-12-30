import { type ChatRunner, HOME_COMPUTER, type RunnerSummary } from "@openbot/contracts/ipc";
import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Server, Text } from "@openbot/ui";
import { createMemo, Show } from "solid-js";
import { useText } from "../text";

export interface RunnerChoiceView {
  agentName: string;
  state: ChatRunner;
  runners: readonly RunnerSummary[];
  onOpen: () => void;
  onChoose: (runnerId: string) => void;
  onMakeDefault: () => void;
}

interface RunnerOption {
  id: string;
  name: string;
  status: string | null;
}

const sameOptions = (previous: RunnerOption[], next: RunnerOption[]) =>
  previous.length === next.length &&
  previous.every(
    (option, i) => option.id === next[i]?.id && option.name === next[i]?.name && option.status === next[i]?.status,
  );

function runnerName(state: ChatRunner, removed: string): string {
  return state.runnerId === null ? state.homeName : (state.runnerName ?? removed);
}

export function RunnerTriggerMark(props: { state: ChatRunner }) {
  const { t } = useText();
  const label = () => {
    const { sync } = props.state;
    return sync
      ? t("composer.runner.copying", { done: sync.done, total: sync.total })
      : runnerName(props.state, t("composer.runner.removed"));
  };
  return (
    <span
      class="provider-model-trigger-effort provider-model-trigger-runner"
      data-problem={props.state.problem === null ? undefined : ""}
    >
      <Server aria-hidden="true" />
      <span>{label()}</span>
    </span>
  );
}

export function RunnerChoice(props: { view: RunnerChoiceView }) {
  const { t, sourceText } = useText();
  const state = () => props.view.state;
  const chosen = createMemo(() => state().runnerId ?? HOME_COMPUTER);
  const status = (runner: RunnerSummary) => {
    if (!runner.online) return t("composer.runner.offline");
    if (!runner.supported) return t("composer.runner.update");
    if (!runner.enabled) return t("composer.runner.off");
    return runner.providers.length === 0 ? t("composer.runner.noProvider") : null;
  };
  const options = createMemo<RunnerOption[]>(
    () => {
      const shown = props.view.runners.filter((runner) => runner.enabled || !runner.online || runner.id === chosen());
      const listed = chosen() === HOME_COMPUTER || shown.some((runner) => runner.id === chosen());
      return [
        { id: HOME_COMPUTER, name: state().homeName, status: null },
        ...shown.map((runner) => ({ id: runner.id, name: runner.name, status: status(runner) })),
        ...(listed ? [] : [{ id: chosen(), name: runnerName(state(), t("composer.runner.removed")), status: null }]),
      ];
    },
    { equals: sameOptions },
  );
  const note = () => {
    const { problem, sync } = state();
    if (problem !== null) return sourceText(problem);
    return sync ? t("composer.runner.copying", { done: sync.done, total: sync.total }) : null;
  };
  return (
    <div class="provider-model-effort">
      <span>{t("composer.runner.label")}</span>
      <Select<RunnerOption>
        class="provider-model-effort-select"
        options={options()}
        optionValue="id"
        optionTextValue="name"
        optionDisabled={(option) => option.status !== null && option.id !== chosen()}
        sameWidth={false}
        placement="bottom-end"
        value={options().find((option) => option.id === chosen())}
        onOpenChange={(open) => {
          if (open) props.view.onOpen();
        }}
        onChange={(option) => {
          if (option && option.id !== chosen()) props.view.onChoose(option.id);
        }}
        itemComponent={(item) => (
          <SelectItem item={item.item} class="provider-model-runner-item">
            <span class="provider-model-runner-name">{item.item.rawValue.name}</span>
            <Show when={item.item.rawValue.status}>
              {(text) => (
                <Text variant="caption" tone="muted">
                  {text()}
                </Text>
              )}
            </Show>
          </SelectItem>
        )}
      >
        <SelectTrigger size="sm" aria-label={t("composer.runner.menu")}>
          <SelectValue<RunnerOption>>{(selected) => selected.selectedOption()?.name}</SelectValue>
        </SelectTrigger>
        <SelectContent class="provider-model-effort-content provider-model-runner-content" />
      </Select>
      <Show when={note()}>
        {(text) => (
          <span
            class="provider-model-runner-note"
            data-problem={state().problem === null ? undefined : ""}
            role="status"
          >
            {text()}
          </span>
        )}
      </Show>
      <Show when={state().runnerId !== state().agentRunnerId}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          class="provider-model-runner-default"
          onClick={() => props.view.onMakeDefault()}
        >
          {t("composer.runner.makeDefault", { agent: props.view.agentName })}
        </Button>
      </Show>
    </div>
  );
}
