import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelTower from "../../atoms/BabelTower";
import BabelPanelActions from "./BabelPanelActions";
import { noticeText } from "../../atoms/BabelFloorBar";
import { showToast } from "../../atoms/Toast";
import useRandomWords from "../../hooks/useRandomWords";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import { startRound } from "../../services/multiplayer";
import { roomRealtime } from "../../realtime/roomRealtime";
import { computeEffects } from "../../modes/babel/cards";

/**
 * Room, between floors: the host picks the next floor's word and starts its
 * round (everyone goes to the countdown); the others wait here.
 */
export default function BabelRoomStarting() {
  const { t } = useTranslation();
  const floor = useBabelStore((s) => s.floor);
  const notice = useBabelStore((s) => s.notice);
  const cards = useBabelStore((s) => s.cards);
  const { role, roomCode, gameDifficulty, randomWord } = useGameStore();
  const isHost = role === "host";
  // The word of this floor (host only: the hook does nothing on phones)
  useRandomWords(gameDifficulty, !isHost);

  const wordAtMount = useRef(randomWord);
  const startedRef = useRef(false);
  const [failed, setFailed] = useState(false);

  const start = async () => {
    const { randomWord: word, gameTime } = useGameStore.getState();
    if (!roomCode || !word) return;
    startedRef.current = true;
    setFailed(false);
    const { error } = await startRound(roomCode, word, gameTime);
    if (error) {
      startedRef.current = false;
      setFailed(true);
      showToast(t("babel.room.startError"), "error");
      return;
    }
    // The new round in the store before the game screen mounts: its clock
    // starts from it, not from the previous round's start (at 0 for a
    // moment, with the input disabled)
    await roomRealtime.resync();
    useBabelStore.getState().patch({ phase: "floor" });
    useGameStore.getState().setMode("loading");
  };

  // As soon as the new floor's word is there
  useEffect(() => {
    if (!isHost || startedRef.current) return;
    if (!randomWord || randomWord === wordAtMount.current) return;
    void start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, randomWord]);

  return (
    <>
      <div className="game__container babel-screen babel-screen--starting">
        <BabelPanelActions />
        <h1 className="screen-ribbon screen-ribbon--babel">
          {t("babel.floorOf", { floor })}
        </h1>
        <BabelTower
          floor={floor}
          noShop={computeEffects(cards).noShop}
          className="babel-box-tower"
        />
        {notice && <p className="babel-screen__notice">{noticeText(t, notice)}</p>}
        <p className="babel-screen__title">{t("babel.room.preparing")}</p>
        {isHost && failed && (
          <button type="button" className="btn btn--babel" onClick={() => void start()}>
            {t("babel.room.retry")}
          </button>
        )}
      </div>
    </>
  );
}
