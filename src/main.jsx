import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { DialogProvider } from "./components/AppDialog.jsx";
import AuthProvider from "./features/auth/AuthProvider.jsx";
import "./styles.css";
import "./styles/sidebar.css";
import "./styles/catalog.css";
import "./styles/regressions.css";
import "./styles/modals.css";
import "./styles/transfer.css";
import "./styles/responsive.css";
import "./styles/animations.css";
import "./styles/login.css";
import "./styles/typography.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AuthProvider>
      <DialogProvider>
        <App />
      </DialogProvider>
    </AuthProvider>
  </React.StrictMode>,
);
