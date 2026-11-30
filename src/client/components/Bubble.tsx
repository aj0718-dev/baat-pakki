import { useState } from "react";
import { t } from "../../shared/i18n";
import { htmlLang, langInfo, type LangCode } from "../../shared/languages";
import type { Parties, Turn } from "../../shared/schema";
import { TERM_ICONS } from "../../shared/terms";
import { Button } from "./ui";

export function Bubble({
  turn,
  parties,
  translating,
  translationNote,
  onEdit,
  onRemove,
  onPlay,
}: {
  turn: Turn;
  parties: Parties;
  translating?: boolean;
  translationNote?: string;
  onEdit?: (text: string) => void;
  onRemove?: () => void;
  onPlay?: (text: string, lang: LangCode) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(turn.text);
  const p = parties[turn.speaker];
  const other = turn.speaker === "employer" ? parties.worker : parties.employer;
  const isEmployer = turn.speaker === "employer";
  const translated = turn.translation?.[other.lang];
  const time = new Date(turn.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

  return (
    <li className={`flex ${isEmployer ? "justify-start" : "justify-end"}`}>
      <div
        className={`w-full max-w-[92%] rounded-3xl border px-5 py-4 shadow-sm sm:max-w-[80%] ${
          isEmployer ? "rounded-tl-md border-teal-200 bg-teal-50" : "rounded-tr-md border-sky-200 bg-sky-50"
        }`}
      >
        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span className="font-bold text-ink">
            {isEmployer ? "🏠" : "🧑‍🍳"} {p.name || t(turn.speaker, "en-IN")}{" "}
            <span className="font-normal text-muted">
              · {t(turn.speaker, "en-IN")} · {langInfo(turn.lang).native}
            </span>
            {turn.term && <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-xs">{TERM_ICONS[turn.term]} answer</span>}
          </span>
          <span className="text-muted">{time}</span>
        </div>

        {editing ? (
          <div className="space-y-2">
            <textarea
              value={value}
              onChange={(e) => setValue(e.target.value)}
              lang={htmlLang(turn.lang)}
              rows={3}
              aria-label="Fix what was heard"
              className="block w-full rounded-xl border-2 border-stone-300 bg-white p-3 text-lg focus:border-teal-700 focus:outline-none"
            />
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setEditing(false);
                  if (value.trim() && value.trim() !== turn.text) onEdit?.(value.trim());
                }}
              >
                Save
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setValue(turn.text);
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <p lang={htmlLang(turn.lang)} className="text-xl leading-relaxed">
            {turn.text}
          </p>
        )}

        {other.lang !== turn.lang && (
          <div className="mt-3 border-t border-black/10 pt-2">
            {translated ? (
              <p lang={htmlLang(other.lang)} className="text-lg text-ink/85">
                <span className="mr-1 text-sm font-semibold text-muted">🌐 {langInfo(other.lang).native}:</span>
                {translated}
              </p>
            ) : translating ? (
              <p className="text-sm italic text-muted">Translating…</p>
            ) : translationNote ? (
              <p className="text-sm italic text-muted">{translationNote}</p>
            ) : null}
          </div>
        )}

        {!editing && (onEdit || onRemove || onPlay) && (
          <div className="mt-2 flex flex-wrap gap-1 text-sm">
            {onPlay && translated && (
              <button
                type="button"
                className="min-h-10 rounded-lg px-2 hover:bg-white"
                onClick={() => onPlay(translated, other.lang)}
                aria-label={`Play the ${langInfo(other.lang).english} translation for ${other.name}`}
              >
                🔊 Play for {other.name || "them"}
              </button>
            )}
            {onEdit && (
              <button type="button" className="min-h-10 rounded-lg px-2 hover:bg-white" onClick={() => setEditing(true)} aria-label="Fix a misheard word">
                ✏️ Fix
              </button>
            )}
            {onRemove && (
              <button type="button" className="min-h-10 rounded-lg px-2 hover:bg-white" onClick={onRemove} aria-label="Remove this message">
                🗑 Remove
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
