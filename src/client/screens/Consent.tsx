import { useState } from "react";
import type { Status } from "../api";
import { MicButton, useRecorder } from "../components/Mic";
import { Button, Card, ErrorBox, Note } from "../components/ui";
import { formatTime, nowIso, voiceInputMode } from "../lib";
import { useStore } from "../state";
import { mediaRecorderSupported, type VoiceMode } from "../voice/recognize";
import { isAffirmation } from "../../shared/affirm";
import { t } from "../../shared/i18n";
import { htmlLang, langInfo } from "../../shared/languages";
import type { Consent as ConsentT, Speaker } from "../../shared/schema";
import { SampleResultNote } from "./AgreementCards";

export function ConsentAudio({ consent, label }: { consent: ConsentT; label: string }) {
  if (!consent.audioB64) return <span className="text-sm text-muted">(no audio saved)</span>;
  return (
    <audio
      controls
      preload="none"
      src={`data:${consent.mime || "audio/webm"};base64,${consent.audioB64}`}
      aria-label={label}
      className="h-12 w-full max-w-sm"
    />
  );
}

export function Consent({ status }: { status: Status | null }) {
  const { draft, update, go } = useStore();
  const { parties } = draft;
  // Prefer real speech-to-text; otherwise record audio only ("voice recorded").
  const speechMode = voiceInputMode(status);
  const mode: VoiceMode | null = speechMode ?? (mediaRecorderSupported() ? "audio" : null);
  const recorder = useRecorder(mode ?? undefined);
  const [notYes, setNotYes] = useState<Partial<Record<Speaker, string>>>({});

  async function recordYes(who: Speaker) {
    const lang = parties[who].lang;
    setNotYes((m) => ({ ...m, [who]: undefined }));
    const r = await recorder.record(`yes-${who}`, { lang, maxSeconds: 6, wantAudio: true });
    if (!r) return;
    let consentStatus: ConsentT["status"];
    if (r.audioOnly && r.audioB64) consentStatus = "voice_recorded";
    else if (r.text && isAffirmation(r.text)) consentStatus = "agreed";
    else {
      setNotYes((m) => ({ ...m, [who]: r.text || " " }));
      return;
    }
    const consent: ConsentT = { audioB64: r.audioB64 ?? "", mime: r.mime, transcript: r.text, at: nowIso(), status: consentStatus };
    update((d) => ({ ...d, consents: { ...d.consents, [who]: consent }, final: null }));
  }

  const both = Boolean(draft.consents.employer && draft.consents.worker);

  const card = (who: Speaker) => {
    const p = parties[who];
    const c = draft.consents[who];
    return (
      <Card className={`space-y-4 border-2 ${c ? "border-emerald-400 bg-emerald-50/60" : "border-stone-200"}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-2xl font-bold">
            {who === "employer" ? "🏠" : "🧑‍🍳"} {p.name}
            <span className="ml-2 text-base font-normal text-muted">
              {who === "employer" ? "Employer" : "Worker"} · {langInfo(p.lang).native}
            </span>
          </h2>
          {c && (
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-2xl text-white" role="img" aria-label={`${p.name} agreed`}>
              ✓
            </span>
          )}
        </div>

        <div className="rounded-2xl bg-white p-4 text-center">
          <div lang={htmlLang(p.lang)} className="text-sm font-semibold text-muted">
            {t("sayThis", p.lang)}:
          </div>
          <div lang={htmlLang(p.lang)} className="text-3xl font-extrabold text-teal-900">
            “{t("sayYes", p.lang)}”
          </div>
          {p.lang !== "en-IN" && <div className="text-sm text-muted">(“{t("sayYes", "en-IN")}”)</div>}
        </div>

        {mode ? (
          <MicButton
            recorder={recorder}
            recKey={`yes-${who}`}
            label={c ? `${t("recordYes", p.lang)} ↺` : t("recordYes", p.lang)}
            sublabel={c ? "Record again" : "About 5 seconds"}
            lang={p.lang}
            tone={who === "employer" ? "teal" : "indigo"}
            onPress={() => recordYes(who)}
          />
        ) : (
          <Note tone="warn">This browser can't record audio. Please use Chrome or Edge.</Note>
        )}

        {recorder.error?.key === `yes-${who}` && <ErrorBox onClose={recorder.clearError}>{recorder.error.message}</ErrorBox>}
        {notYes[who] && (
          <ErrorBox onClose={() => setNotYes((m) => ({ ...m, [who]: undefined }))}>
            We didn't hear a clear yes{notYes[who]?.trim() ? <>: “<span lang={htmlLang(p.lang)}>{notYes[who]}</span>”</> : ""}. Please try again and say “
            <span lang={htmlLang(p.lang)}>{t("sayYes", p.lang)}</span>”.
          </ErrorBox>
        )}

        {c && (
          <div className="space-y-2">
            <div className="font-semibold text-emerald-900">
              {c.status === "voice_recorded" ? "✓ Voice recorded" : `✓ ${t("agreed", p.lang)} — “${c.transcript}”`}
            </div>
            <div className="text-sm text-muted">{formatTime(c.at)}</div>
            <ConsentAudio consent={c} label={`Play ${p.name}'s spoken yes`} />
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold">Say yes</h1>
        <p className="text-lg text-muted">Each person taps their button and says yes out loud. We keep the recording as proof.</p>
      </div>
      <SampleResultNote show={draft.sample} />
      {!speechMode && mode === "audio" && (
        <Note tone="info">Speech recognition isn't available here, so we'll save each person's voice without a transcript (“voice recorded”).</Note>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        {card("employer")}
        {card("worker")}
      </div>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={() => go("readback")} aria-label="Back to read back">
          ← Back
        </Button>
        <Button size="xl" disabled={!both || recorder.busy} onClick={() => go("final")} aria-label="Finish and see the final agreement">
          {both ? "✅ Baat pakki! See the agreement →" : "Both people need to say yes"}
        </Button>
      </div>
    </div>
  );
}
