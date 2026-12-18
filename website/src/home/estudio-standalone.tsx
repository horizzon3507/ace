import { useEffect, useState } from "react";
import { AceStudioPanel } from "./ace-studio-panel";
import "./uitests.css";

const STORAGE_KEY = "ace-estudio-theme";

function readInitialDark(): boolean {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "dark") return true;
    if (saved === "light") return false;
  } catch {
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function EstudioStandalone() {
  const [dark, setDark] = useState(readInitialDark);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
    document.body.classList.add("ace-home-body");
    try {
      window.localStorage.setItem(STORAGE_KEY, dark ? "dark" : "light");
    } catch {
    }
  }, [dark]);

  return (
    <div className="ace-home">
      <main id="conteudo" className="uitests" tabIndex={-1}>
        <div className="uit-wrap">
          <header className="uit-standalone-head">
            <div>
              <p className="uit-kicker">
                <span className="uit-kicker-index">A</span> Estúdio
              </p>
              <h1 className="uit-hero-title">Estúdio do Ace</h1>
            </div>
            <button
              type="button"
              className="uit-theme-button"
              onClick={() => setDark((value) => !value)}
            >
              {dark ? "Tema claro" : "Tema escuro"}
            </button>
          </header>
          <AceStudioPanel />
        </div>
      </main>
    </div>
  );
}
