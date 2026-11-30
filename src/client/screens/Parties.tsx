import { useState } from "react";
import type { Status } from "../api";
import { LiveTranscript, MicButton, useRecorder } from "../components/Mic";
import { Button, Card, ErrorBox, Note } from "../components/ui";
import { cleanSpokenName, voiceInputMode } from "../lib";
import { useStore } from "../state";
import { UNSUPPORTED_MESSAGE } from "../voice/recognize";
import { t } from "../../shared/i18n";
import { htmlLang, LANGS, type LangCode } from "../../shared/languages";
import type { Speaker } from "../../shared/schema";
import { SAMPLE } from "../../shared/fixtures";

function LangTiles({ value, onChange, role }: { value: LangCode; onChange: (l: LangCode) => void; role: Speaker }) {
  return (
    <div role="radiogroup" aria-label={`${role === "employer" ? "Employer" : "Worker"} language`} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {LANGS.map((l) => {
        const on = l.code === value;
        return (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={`${l.english} (${l.native})`}
            onClick={() => onChange(l.code)}
            className={`min-h-14 rounded-2xl border-2 px-2 py-2 text-center transition-colors focus-visible:outline-4 focus-visible:outline-teal-500 ${
              on ? "border-teal-800 bg-teal-800 text-white" : "border-stone-200 bg-white text-ink hover:border-teal-600"
            }`}
          >
            <span lang={htmlLang(l.code)} className="block text-lg font-semibold leading-tight">
              {l.native}
            </span>
            {l.native !== l.english && <span className={`block text-xs ${on ? "text-teal-100" : "text-muted"}`}>{l.english}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Parties({ status }: { status: Status | null }) {
  const { draft, update, go } = useStore();
  const mode = voiceInputMode(status);
  const recorder = useRecorder(mode ?? undefined);
  const [showPhone, setShowPhone] = useState(Boolean(draft.parties.employer.phone || draft.parties.worker.phone));

  const setParty = (who: Speaker, patch: Partial<{ name: string; lang: LangCode; phone: string }>) =>
    update((d) => ({ ...d, parties: { ...d.parties, [who]: { ...d.parties[who], ...patch } } }));

  async function sayName(who: Speaker) {
    const lang = draft.parties[who].lang;
    const r = await recorder.record(`name-${who}`, { lang, maxSeconds: 8 });
    if (r?.text) setParty(who, { name: cleanSpokenName(r.text) });
  }

  const ready = draft.parties.employer.name.trim() && draft.parties.worker.name.trim();

  const card = (who: Speaker) => {
    const p = draft.parties[who];
    const roleLabel = who === "employer" ? "Employer" : "Worker";
    const native = t(who, p.lang);
    return (
      <Card className="space-y-5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-2xl font-bold">
            {who === "employer" ? "🏠" : "🧑‍🍳"} {roleLabel}
            {native !== roleLabel && (
              <span lang={htmlLang(p.lang)} className="ml-2 font-semibold text-teal-800">
                / {native}
              </span>
            )}
          </h2>
        </div>

        <div className="space-y-2">
          <div className="font-semibold">1. Pick your language</div>
          <LangTiles value={p.lang} onChange={(lang) => setParty(who, { lang })} role={who} />
        </div>

        <div className="space-y-3">
          <div className="font-semibold">2. Say your name</div>
          {mode ? (
            <MicButton
              recorder={recorder}
              recKey={`name-${who}`}
              label={t("sayName", p.lang)}
              sublabel={p.lang !== "en-IN" ? "Say your name" : undefined}
              lang={p.lang}
              size="md"
              tone={who === "employer" ? "teal" : "indigo"}
              onPress={() => sayName(who)}
            />
          ) : null}
          <LiveTranscript recorder={recorder} recKey={`name-${who}`} lang={p.lang} />
          {recorder.error?.key === `name-${who}` && <ErrorBox onClose={recorder.clearError}>{recorder.error.message}</ErrorBox>}
          <label className="block">
            <span className="text-sm text-muted">{p.name ? "Name as heard — tap to fix" : "Or type the name"}</span>
            <input
              value={p.name}
              onChange={(e) => setParty(who, { name: e.target.value })}
              placeholder={who === "employer" ? "e.g. Priya" : "e.g. Rekha"}
              lang={htmlLang(p.lang)}
              aria-label={`${roleLabel} name`}
              className="mt-1 block min-h-12 w-full rounded-xl border-2 border-stone-200 bg-white px-4 text-xl font-semibold focus:border-teal-700 focus:outline-none"
            />
          </label>
        </div>

        {showPhone && (
          <label className="block">
            <span className="text-sm text-muted">WhatsApp number (optional)</span>
            <input
              type="tel"
              inputMode="tel"
              value={p.phone ?? ""}
              onChange={(e) => setParty(who, { phone: e.target.value.replace(/[^\d+\s-]/g, "").slice(0, 16) })}
              placeholder="98765 43210"
              aria-label={`${roleLabel} WhatsApp number (optional)`}
              className="mt-1 block min-h-12 w-full rounded-xl border-2 border-stone-200 bg-white px-4 text-lg focus:border-teal-700 focus:outline-none"
            />
          </label>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold">Who's here?</h1>
        <p className="text-lg text-muted">Each person picks their language and says their name.</p>
      </div>
      {!mode && status && (
        <Note tone="warn">
          {UNSUPPORTED_MESSAGE} You can type the names instead
          {status.ai === "sample" ? ", or use the sample names." : "."}
          {status.ai === "sample" && (
            <div className="mt-2">
              <Button
                variant="secondary"
                onClick={() =>
                  update((d) => ({ ...d, parties: { employer: { ...SAMPLE.parties.employer }, worker: { ...SAMPLE.parties.worker } } }))
                }
              >
                Use sample names (Priya & Rekha)
              </Button>
            </div>
          )}
        </Note>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        {card("employer")}
        {card("worker")}
      </div>
      {!showPhone && (
        <Button variant="ghost" onClick={() => setShowPhone(true)} aria-label="Add WhatsApp numbers (optional)">
          + Add WhatsApp numbers (optional)
        </Button>
      )}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button variant="ghost" onClick={() => go("home")} aria-label="Back to home">
          ← Back
        </Button>
        <Button size="lg" disabled={!ready || recorder.busy} onClick={() => go("talk")} aria-label="Continue to talk it out">
          Next: Talk it out →
        </Button>
      </div>
    </div>
  );
}
