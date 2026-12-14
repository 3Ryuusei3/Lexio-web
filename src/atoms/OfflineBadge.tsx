import { useTranslation } from "react-i18next";
import { useOnline } from "../utils/online";
import { usePendingScoreCount } from "../services/pendingScores";

/** Home and end screens, with no connection: a tag saying so and how many
 *  games are waiting to be uploaded (see pendingScores.ts) */
export default function OfflineBadge() {
  const { t } = useTranslation();
  const online = useOnline();
  const pending = usePendingScoreCount();
  if (online) return null;
  return (
    <div className="offline-badge" role="status">
      <span className="offline-badge__title">{t("offline.offline")}</span>
      {pending > 0 && (
        <span className="offline-badge__note">{t("offline.pending", { count: pending })}</span>
      )}
    </div>
  );
}
