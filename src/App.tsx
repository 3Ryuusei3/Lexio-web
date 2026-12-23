import { lazy, Suspense, useLayoutEffect } from "react";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";

import GamePage from "./components/GamePage";
import RotateNotice from "./atoms/RotateNotice";
import StageTurnNotice from "./components/fiesta/StageTurnNotice";
import { shouldUseFluidScale } from "./hooks/fluidScale";
import useContentUnderBar from "./hooks/useContentUnderBar";
import useMobileLayout from "./hooks/useMobileLayout";
import { useIsStage } from "./store/useStageStore";

// The admin page (admins only; nobody else downloads it)
const AdminPage = lazy(() => import("./admin/AdminPage"));

// Development only: FIESTA's screens without a room (left out of the build)
const FiestaLab = import.meta.env.DEV ? lazy(() => import("./components/fiesta/lab/FiestaLab")) : null;

function BodyLayoutClassSync() {
  // FIESTA's main screen: one stage scaled to the screen, phones included
  const isStage = useIsStage();
  const isScaled = shouldUseFluidScale() || isStage;
  // Phones and narrow windows; updates when the window is resized
  const isMobile = useMobileLayout() && !isStage;

  useContentUnderBar(isMobile);

  // (before paint; main.tsx already set them for the first one)
  useLayoutEffect(() => {
    // On <html> so the classes can set the root font-size (rem scaling).
    const html = document.documentElement;

    if (isMobile) {
      html.classList.add("mobile");
    } else if (isScaled) {
      html.classList.add("fluid-scale");
    }
    if (isStage) html.classList.add("fiesta-stage");

    return () => {
      html.classList.remove("mobile", "fluid-scale", "fiesta-stage");
    };
  }, [isScaled, isMobile, isStage]);

  return null;
}

function App() {
  return (
    <Router>
      <BodyLayoutClassSync />
      <RotateNotice />
      <StageTurnNotice />
      <Routes>
        {FiestaLab && (
          <Route
            path="/fiesta-lab"
            element={
              <Suspense fallback={null}>
                <FiestaLab />
              </Suspense>
            }
          />
        )}
        <Route
          path="/admin"
          element={
            <Suspense fallback={null}>
              <AdminPage />
            </Suspense>
          }
        />
        {/* One route for the whole game ("/" = start screen, "/game" while
            playing): changing the address doesn't remount the game */}
        <Route path="*" element={<GamePage />} />
      </Routes>
    </Router>
  );
}

export default App;
