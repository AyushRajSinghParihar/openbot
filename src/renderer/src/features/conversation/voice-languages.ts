import {
  AUTOMATIC_VOICE_LANGUAGE,
  multilingualVoiceModelId,
  type OpenBotDesktopApi,
  PREFERRED_VOICE_LANGUAGES_LIMIT,
  type VoiceSettings,
  type WhisperLanguage,
} from "@openbot/contracts/ipc";
import { liveVoiceLanguages } from "@openbot/contracts/team-protocol/live-voice-v1";
import { currentText } from "@openbot/ui/text";
import { shownVoiceLanguage } from "../settings/voice-model-catalog";
import { announceVoiceSettings } from "../settings/voice-settings-channel";

export const systemLocales = (): string[] => [currentText().format.locale, ...navigator.languages];

function chosenDictationLanguage(settings: VoiceSettings, serverDictates: boolean) {
  const shown = shownVoiceLanguage(settings, serverDictates);
  const englishOnlyModel = shown === "en" && settings.language !== "en";
  const languageSelectedModel =
    settings.language !== AUTOMATIC_VOICE_LANGUAGE &&
    settings.modelId === multilingualVoiceModelId([settings.language]);
  const modelLanguage = shown === AUTOMATIC_VOICE_LANGUAGE || englishOnlyModel ? null : shown;
  return languageSelectedModel ? settings.language : modelLanguage;
}

export const automaticWithoutPreferredLanguages = (settings: VoiceSettings, serverDictates: boolean): boolean =>
  liveVoiceLanguages(chosenDictationLanguage(settings, serverDictates), null, systemLocales()).length === 0;

export async function savedVoiceLanguages(
  voice: Pick<OpenBotDesktopApi["voice"], "getSettings" | "getServer">,
): Promise<string[]> {
  try {
    const [settings, server] = await Promise.all([voice.getSettings(), voice.getServer()]);
    const spoken = chosenDictationLanguage(settings, server?.routes.dictation === true);
    return liveVoiceLanguages(spoken, settings.preferredLanguages, systemLocales());
  } catch {
    return [];
  }
}

export function withSpokenLanguage(
  language: WhisperLanguage,
  known: readonly WhisperLanguage[] | null,
): WhisperLanguage[] {
  return [...new Set<WhisperLanguage>([language, ...(known ?? ["en"])])].slice(0, PREFERRED_VOICE_LANGUAGES_LIMIT);
}

export async function saveSpokenLanguage(
  voice: Pick<OpenBotDesktopApi["voice"], "getSettings" | "setSettings">,
  spoken: WhisperLanguage,
): Promise<void> {
  const { modelId, language, preferredLanguages } = await voice.getSettings();
  await voice.setSettings({ modelId, language, preferredLanguages: withSpokenLanguage(spoken, preferredLanguages) });
  announceVoiceSettings();
}
