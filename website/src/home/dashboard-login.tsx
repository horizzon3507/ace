import { useContext, useEffect, useState } from "react";
import { AceButton } from "@/brand/ace-ui";
import { AceIdleSvg } from "@/home/ace-studio";
import type { AuthState } from "@/home/dashboard-model";
import { routeHref } from "@/lib/router";
import { HalftoneSky } from "./halftone-sky";
import { DashboardThemeToggle, useHomeDark } from "./home-theme";
import { BLINK_MS } from "./ace-blink";
import "./dashboard-login.css";

export function DashboardLogin({ auth, authError }: {
  readonly auth: AuthState;
  readonly authError: string | null;
}) {
  const themeToggle = useContext(DashboardThemeToggle);
  const dark = useHomeDark();
  const [pending, setPending] = useState(false);
  const [blinkAt, setBlinkAt] = useState(0);
  const [loginHovered, setLoginHovered] = useState(false);
  const [happy, setHappy] = useState(false);
  useEffect(() => {
    if (loginHovered === happy) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setHappy(loginHovered);
      return;
    }
    setBlinkAt(performance.now());
    const timer = window.setTimeout(() => setHappy(loginHovered), BLINK_MS / 2);
    return () => window.clearTimeout(timer);
  }, [loginHovered, happy]);

  useEffect(() => {
    const reset = () => setPending(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);
  const available = auth.apiReachable && auth.configured;
  return (
    <main id="conteudo" tabIndex={-1} className="ace-login">
      <div className="login-art" aria-hidden="true">
        <HalftoneSky seed={19} mode="field" dark={dark} />
        <span className="login-ace" data-happy={happy}>
          <AceIdleSvg size={80} pose="fro" gazeMode="mouse" blinkAt={blinkAt}
            expression={happy ? "feliz" : "normal"} />
        </span>
      </div>
      <a className="login-brand" href={routeHref("home")} aria-label="Ace, página inicial">
        <AceIdleSvg size={30} still />Ace
      </a>
      <section>
        <h1>Bem-vindo de volta!</h1>
        <p>Entre para gerenciar seus servidores com o Ace.</p>
        {available ? (
          <a className="ace-btn" data-slot="button" data-variant="solid" data-size="md" href="/api/auth/login"
            aria-busy={pending}
            onPointerEnter={(event) => setLoginHovered(event.pointerType !== "touch")}
            onPointerLeave={() => setLoginHovered(false)}
            onClick={(event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              if (pending) event.preventDefault();
              setPending(true);
            }}>
            <span className="ace-btn-text">{pending ? "Abrindo o Fluxer…" : "Entrar com Fluxer"}</span>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 12h16m-7-7 7 7-7 7" />
            </svg>
          </a>
        ) : (
          <AceButton variant="outline" onClick={() => window.location.reload()}>Tentar novamente</AceButton>
        )}
        {(!available || authError) && <p role="alert">{available ? authError : "O login está indisponível no momento. Tente novamente em alguns minutos."}</p>}
      </section>
      <footer>
        <a href={routeHref("docs", "termos")}>Termos e privacidade</a>
        {themeToggle}
      </footer>
    </main>
  );
}
