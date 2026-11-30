import React from "react";
import ReactDOM from "react-dom/client";
import "./styles/tokens.css";
import "./styles/global.css";
import { App } from "./app/App";
import { MenuSurface } from "./menu/MenuSurface";

// The same bundle backs two native surfaces: the browser chrome (`chrome-ui`)
// and the small overlay window that draws dropdown menus above the website.
const isMenuSurface = window.location.hash === "#menu";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>{isMenuSurface ? <MenuSurface /> : <App />}</React.StrictMode>
);
