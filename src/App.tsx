import { lazy, Suspense, useLayoutEffect } from "react";

import GamePage from "./components/GamePage";
import RotateNotice from "./atoms/RotateNotice";
import StageTurnNotice from "./components/fiesta/StageTurnNotice";
import { shouldUseFluidScale } from "./hooks/fluidScale";
import useContentUnderBar from "./hooks/useContentUnderBar";
import useMobileLayout from "./hooks/useMobileLayout";
import { useIsStage } from "./store/useStageStore";
import { usePathname } from "./utils/navigation";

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

/** The admin page and, in development, FIESTA's lab; any other address is the
 *  game ("/" = start screen, "/game" while playing), so changing it doesn't
 *  remount it */
function Page() {
  const path = usePathname().replace(/\/+$/, "").toLowerCase();
  if (path === "/admin")
    return (
      <Suspense fallback={null}>
        <AdminPage />
      </Suspense>
    );
  if (FiestaLab && path === "/fiesta-lab")
    return (
      <Suspense fallback={null}>
        <FiestaLab />
      </Suspense>
    );
  return <GamePage />;
}

function App() {
  return (
    <>
      <BodyLayoutClassSync />
      <RotateNotice />
      <StageTurnNotice />
      <Page />
    </>
  );
}

export default App;
