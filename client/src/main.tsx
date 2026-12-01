import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { loader } from "@monaco-editor/react";
import App from "./App";
import "./styles/global.css";
import "@arco-design/web-react/dist/css/arco.css";
import "katex/dist/katex.min.css";

loader.config({ paths: { vs: __MONACO_VS_PATH__ } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
);
