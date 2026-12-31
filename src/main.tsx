import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getRouter } from "./router";
import { t } from "@/lib/i18n";
import { bringOldData } from "@/lib/old-data";
import "./styles.css";

const root = createRoot(document.getElementById("root")!);

// Before the app starts, because it fills an empty database with examples.
void bringOldData(() =>
  root.render(
    <p className="grid h-dvh place-items-center bg-background text-sm text-muted-foreground">
      {t("Bringing your data from the previous version… Please wait")}
    </p>,
  ),
).then(() =>
  root.render(
    <StrictMode>
      <RouterProvider router={getRouter()} />
    </StrictMode>,
  ),
);
