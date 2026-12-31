/* import { StrictMode } from 'react' */
import { createRoot } from 'react-dom/client'
// Font bundled with the app (no request to Google, also works offline)
import '@fontsource/lilita-one/latin-400.css'
import './index.scss'
import './babel.scss'
import './babelTower.scss'
import './babelWindows.scss'
import './babelMoments.scss'
import './arcadeMap.scss'
import './levelCrossing.scss'
import './eraRuleArt.scss'
import './fiesta.scss'
import './onboarding.scss'
import './home.scss'
import './sprint.scss'
import './desktop.scss'
import './ranking.scss'
import { languageReady } from './i18n/config'
import './utils/installPrompt'
import App from './App.tsx'
import ErrorBoundary from './atoms/ErrorBoundary'
import { installErrorReporting } from './utils/errorReporting'
import { isMobileLayout } from './hooks/useMobileLayout'
import { shouldUseFluidScale } from './hooks/fluidScale'
import { fontsReady } from './utils/fontsReady'
import { installDesktopSiteZoom } from './utils/mobileUserAgent'
import { installContainerUnitsFallback } from './utils/containerUnits'
import { installScoreUpload } from './services/scoreUpload'
import { installGameRecorder } from './history/recorder'
import { installAccessLog } from './services/accessLog'
import { installVisits } from './services/visits'

// Uncaught errors to the database (production) and a reload when a lazy
// screen's file is gone after a deploy
installErrorReporting()
// How many devices open the game and get to play: anonymous daily totals
// (before whatever gives the device its id, so a new one is told apart)
installVisits()
// Games played offline: their scores go up once there's a connection
installScoreUpload()
// Solo games to the history (each round's words, autosave between rounds)
installGameRecorder()
// Once a day: IP and browser for the security log (access_log, 90 days)
installAccessLog()

// The layout's class before the first paint (App keeps it in sync after):
// otherwise phones got one frame of the desktop layout
const html = document.documentElement
if (isMobileLayout()) html.classList.add('mobile')
else if (shouldUseFluidScale()) html.classList.add('fluid-scale')
// A phone with the browser's "desktop site": the page may be 980 px wide
installDesktopSiteZoom()
// Old phones without container units (iOS 15): the board's tiles get their
// containers' sizes from here (see the file)
installContainerUnitsFallback()

// Nothing shown until the fonts are in (at most 1.5 s): the first frames
// used the system font, everything out of place. Nor before the saved
// language's texts (English loads on demand)
html.classList.add('booting')
const booted = () => html.classList.remove('booting')
void Promise.all([fontsReady, languageReady]).then(booted)

createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
        <App />
    </ErrorBoundary>
)
