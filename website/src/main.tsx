import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/brand/ace-brand.css";
import "@/components/lime/styles.css";
import { LimePortalProvider } from "@/lib/lime/portal";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LimePortalProvider>
      <App />
    </LimePortalProvider>
  </StrictMode>,
);
