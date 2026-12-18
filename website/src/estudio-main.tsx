import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/brand/ui-fonts.css";
import "@/brand/ace-brand.css";
import "@/brand/ace-ui.css";
import "@/home/base.css";
import { EstudioStandalone } from "@/home/estudio-standalone";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <EstudioStandalone />
  </StrictMode>,
);
