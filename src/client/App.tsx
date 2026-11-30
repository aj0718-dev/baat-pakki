import { useStatus } from "./api";
import { Home } from "./screens/Home";

function Header() {
  return (
    <header className="no-print border-b border-stone-200 bg-paper/90">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <a href="/" className="flex items-center gap-3" aria-label="Baat Pakki home">
          <img src="/favicon.svg" alt="" className="h-10 w-10" />
          <span>
            <span className="block text-xl font-extrabold leading-tight text-teal-900">Baat Pakki</span>
            <span className="block text-sm text-muted">Jo bola, wahi likha</span>
          </span>
        </a>
      </div>
    </header>
  );
}

export default function App() {
  const status = useStatus();
  return (
    <div className="min-h-dvh">
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Home status={status} onNew={() => alert("Coming in M2")} onSample={() => alert("Coming in M3")} />
      </main>
    </div>
  );
}
