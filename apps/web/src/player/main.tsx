import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import { Minigame } from "./Minigame";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Minigame />
  </StrictMode>,
);
