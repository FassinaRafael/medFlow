import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LazyMotion, MotionConfig } from "motion/react";
import { App } from "./App";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import { installGlobalErrorLogging } from "./lib/appLogger";
import "./index.css";

installGlobalErrorLogging();

const loadMotionFeatures = () => import("./lib/motionFeatures").then((mod) => mod.default);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      <LazyMotion features={loadMotionFeatures} strict>
        <MotionConfig reducedMotion="user">
          <App />
        </MotionConfig>
      </LazyMotion>
    </AppErrorBoundary>
  </StrictMode>,
);
