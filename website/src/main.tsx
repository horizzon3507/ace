import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/brand/fonts.css";
import "@/brand/ace-brand.css";
import "@/brand/ace-ui.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
