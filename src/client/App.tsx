import type { ReactNode } from "react";
import { useStatus, type Status } from "./api";
import { ProgressBar } from "./components/Progress";
import { StoreProvider, newDraft, useStore, type Step } from "./state";
import { Home } from "./screens/Home";
import { Parties } from "./screens/Parties";
import { Talk } from "./screens/Talk";
import { AgreementCards } from "./screens/AgreementCards";
import { Gaps } from "./screens/Gaps";
import { ReadBack } from "./screens/ReadBack";
import { Consent } from "./screens/Consent";
import { Final } from "./screens/Final";
import { PublicAgreement } from "./screens/PublicAgreement";
import { SAMPLE, sampleOpeningTurns } from "../shared/fixtures";

function Header({ right }: { right?: ReactNode }) {
  return (
    <header className="no-print border-b border-stone-200 bg-paper">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <a href="/" className="flex items-center gap-3 rounded-xl focus-visible:outline-4 focus-visible:outline-teal-500" aria-label="Baat Pakki home">
          <img src="/favicon.svg" alt="" className="h-10 w-10" />
          <span className="whitespace-nowrap">
            <span className="block text-xl font-extrabold leading-tight text-teal-900">Baat Pakki</span>
            <span className="block text-sm text-muted">Jo bola, wahi likha</span>
          </span>
        </a>
        {right}
      </div>
    </header>
  );
}

function Flow({ status }: { status: Status | null }) {
  const store = useStore();
  const { step } = store;

  const screens: Record<Step, ReactNode> = {
    home: (
      <Home
        status={status}
        onNew={() => store.reset(newDraft(), "parties")}
        onSample={() =>
          store.reset(
            {
              ...newDraft(),
              parties: { employer: { ...SAMPLE.parties.employer }, worker: { ...SAMPLE.parties.worker } },
              transcript: sampleOpeningTurns(),
            },
            "talk",
          )
        }
        hasDraft={Boolean(store.resumeStep)}
        onResume={store.resume}
      />
    ),
    parties: <Parties status={status} />,
    talk: <Talk status={status} />,
    agreement: <AgreementCards status={status} />,
    gaps: <Gaps status={status} />,
    readback: <ReadBack status={status} />,
    consent: <Consent status={status} />,
    final: <Final status={status} />,
  };

  return (
    <>
      <Header
        right={
          step !== "home" ? (
            <button
              type="button"
              onClick={() => store.go("home")}
              className="min-h-12 rounded-xl px-3 text-teal-900 hover:bg-teal-50"
              aria-label="Go to home screen"
            >
              ⌂ Home
            </button>
          ) : null
        }
      />
      <ProgressBar step={step} />
      <main className="mx-auto max-w-5xl px-4 py-6 pb-16">{screens[step]}</main>
    </>
  );
}

export default function App() {
  const status = useStatus();
  const publicMatch = window.location.pathname.match(/^\/a\/([A-Za-z0-9]{1,64})\/?$/);

  if (publicMatch) {
    return (
      <div className="min-h-dvh">
        <Header
          right={
            <a href="/" className="flex min-h-12 items-center whitespace-nowrap rounded-xl px-3 text-teal-900 hover:bg-teal-50">
              Make your own →
            </a>
          }
        />
        <main className="mx-auto max-w-5xl px-4 py-6 pb-16">
          <PublicAgreement id={publicMatch[1]} status={status} />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <StoreProvider>
        <Flow status={status} />
      </StoreProvider>
    </div>
  );
}
