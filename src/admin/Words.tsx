import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { loadWordList, type WordListKey } from "../data/wordLists";
import { computeWordStats, WORD_LISTS, type WordList, type WordStatsResult } from "../domain/wordStats";
import { getAdminActions, getAdminRequests, getWordBoards, setAdminRequests, type AdminRequest, type RequestState } from "../services/admin";
import { Choice, Confirm, Panel, Status, Table } from "./ui";
import { useFmt, useLoad } from "./hooks";

/** PETICIONES: the players' word requests and comments */
export function Requests() {
  const { t } = useTranslation();
  const f = useFmt();
  const [type, setType] = useState<"word" | "feedback">("word");
  const [state, setState] = useState<RequestState | "all">("to_do");
  const { data, loading, error, reload } = useLoad(() => getAdminRequests(type, state === "all" ? null : state), [type, state]);
  const [rows, setRows] = useState<AdminRequest[]>([]);
  const [copied, setCopied] = useState(false);
  useEffect(() => setRows(data ?? []), [data]);

  const mark = async (ids: number[], to: RequestState) => {
    await setAdminRequests(ids, to);
    if (state === "all") reload();
    else setRows((r) => r.filter((x) => !ids.includes(x.id)));
  };
  const copy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(rows, null, 1));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <>
      <div className="adm-toolbar">
        <Choice value={type} options={[{ key: "word", label: t("admin.words.tabs.requests") }, { key: "feedback", label: t("admin.words.tabs.feedback") }]} onChange={setType} />
        <Choice
          value={state}
          options={[...(["to_do", "done", "ignore"] as const).map((s) => ({ key: s, label: t(`admin.words.state.${s}`) })), { key: "all" as const, label: t("admin.page.all") }]}
          onChange={setState}
        />
        <span className="adm-spacer" />
        {rows.length > 0 && (
          <button type="button" className="adm-btn" onClick={() => void copy()}>
            {copied ? t("admin.words.copied") : t("admin.words.copy", { count: rows.length })}
          </button>
        )}
        {state === "to_do" && rows.length > 0 && (
          <Confirm label={t("admin.words.allDone")} confirm={t("admin.sure")} onConfirm={() => mark(rows.map((r) => r.id), "done")} />
        )}
      </div>
      <Status loading={loading && !data} error={error} />
      {data && (
        <Table
          rows={rows}
          rowKey={(r) => r.id}
          empty={t("admin.words.none")}
          columns={[
            { key: "id", label: "#", value: (r) => r.id },
            { key: "date", label: t("admin.page.c.date"), align: "left", value: (r) => r.created_at, render: (r) => f.dateTime(r.created_at) },
            ...(type === "word"
              ? [
                  { key: "action", label: "", value: (r: AdminRequest) => r.action ?? "", render: (r: AdminRequest) => <b className={r.action === "remove" ? "adm-minus" : "adm-plus"}>{r.action === "remove" ? "−" : "+"}</b> },
                  { key: "word", label: t("admin.page.c.word"), align: "left" as const, value: (r: AdminRequest) => r.word ?? "" },
                  { key: "difficulty", label: t("admin.page.c.difficulty"), align: "left" as const, value: (r: AdminRequest) => t(`difficulties.short.${r.difficulty}`, { defaultValue: r.difficulty }) },
                ]
              : [{ key: "message", label: t("admin.page.c.message"), align: "left" as const, value: (r: AdminRequest) => r.message ?? "", render: (r: AdminRequest) => <span className="adm-message">{r.message}</span> }]),
            { key: "board", label: t("admin.page.c.board"), align: "left", value: (r) => r.original_word },
            { key: "lang", label: t("admin.page.c.lang"), align: "left", value: (r) => r.language.toUpperCase() },
            { key: "room", label: t("admin.page.c.room"), align: "left", value: (r) => r.room_name ?? "" },
            { key: "state", label: t("admin.page.c.state"), align: "left", value: (r) => t(`admin.words.state.${r.state}`) },
            {
              key: "do",
              label: "",
              value: () => null,
              render: (r) => (
                <span className="adm-row adm-row--tight">
                  {r.state !== "done" && <button type="button" className="adm-btn is-small" onClick={() => void mark([r.id], "done")}>{t("admin.words.done")}</button>}
                  {r.state !== "ignore" && <button type="button" className="adm-btn is-small" onClick={() => void mark([r.id], "ignore")}>{t("admin.words.ignore")}</button>}
                  {r.state !== "to_do" && <button type="button" className="adm-btn is-small" onClick={() => void mark([r.id], "to_do")}>{t("admin.words.reopen")}</button>}
                </span>
              ),
            },
          ]}
        />
      )}
    </>
  );
}

type Filter = "all" | "look" | "rare" | "common";

/** PALABRAS: how often each word is found when it's on a board */
export function WordStats() {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<"es" | "en">("es");
  const [days, setDays] = useState(365);
  const [min, setMin] = useState(5);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<WordStatsResult | null>(null);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    setResult(null);
    setError(undefined);
    const keys = WORD_LISTS.map((l) => `${language}-${l}` as WordListKey);
    Promise.all([getWordBoards(language, days), ...keys.map((k) => loadWordList(k))])
      .then(([boards, ...lists]) => {
        if (!alive) return;
        const dict = Object.fromEntries(WORD_LISTS.map((l, i) => [l, lists[i]])) as Record<WordList, string[]>;
        setResult(computeWordStats(boards, dict, min));
      })
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [language, days, min]);

  const words = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (result?.words ?? []).filter(
      (w) => (filter === "all" || (filter === "look" ? !!w.look : w.look === filter)) && (!q || w.word.includes(q)),
    );
  }, [result, filter, search]);

  const copyCsv = () => {
    const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
    void navigator.clipboard.writeText(
      [
        "palabra,lista,tableros,encontrada,porcentaje,fácil,estándar,difícil,experto,revisar",
        ...words.map((w) =>
          [w.word, w.list, w.boards, w.found, `${pct(w.found, w.boards)}%`,
           ...WORD_LISTS.map((l) => (w.byList[l] ? `${pct(w.byList[l]![1], w.byList[l]![0])}% de ${w.byList[l]![0]}` : "")),
           w.look ?? ""].join(","),
        ),
      ].join("\n"),
    );
  };

  return (
    <>
      <p className="adm-note">{t("admin.words.statsNote")}</p>
      <div className="adm-toolbar">
        <Choice value={language} options={[{ key: "es", label: "ES" }, { key: "en", label: "EN" }]} onChange={setLanguage} />
        <Choice value={days} options={[90, 365, 3650].map((d) => ({ key: d, label: d === 3650 ? t("admin.page.all") : t("admin.page.days", { n: d }) }))} onChange={setDays} />
        <Choice value={min} options={[1, 3, 5, 10].map((m) => ({ key: m, label: t("admin.words.min", { n: m }) }))} onChange={setMin} />
        <Choice value={filter} options={(["all", "look", "rare", "common"] as Filter[]).map((k) => ({ key: k, label: t(`admin.words.filter.${k}`) }))} onChange={setFilter} />
        <input className="adm-input" value={search} placeholder={t("admin.words.search")} onChange={(e) => setSearch(e.target.value)} />
        <span className="adm-spacer" />
        {words.length > 0 && (
          <button type="button" className="adm-btn" onClick={copyCsv}>
            {t("admin.words.copyCsv")}
          </button>
        )}
      </div>
      <Status loading={!result && !error} error={error} />
      {result && (
        <>
          <p className="adm-note">{t("admin.words.used", { used: result.used, skipped: result.skipped, words: words.length })}</p>
          <Table
            rows={words}
            rowKey={(w) => w.word}
            limit={300}
            columns={[
              { key: "word", label: t("admin.page.c.word"), align: "left", value: (w) => w.word, render: (w) => <span className={w.look ? `adm-look is-${w.look}` : ""}>{w.word}</span> },
              { key: "list", label: t("admin.page.c.list"), align: "left", value: (w) => (w.list ? WORD_LISTS.indexOf(w.list) : 9), render: (w) => (w.list ? t(`difficulties.${w.list}`) : "–") },
              { key: "boards", label: t("admin.page.c.boards"), value: (w) => w.boards },
              { key: "found", label: t("admin.page.c.foundN"), value: (w) => w.found },
              { key: "rate", label: "%", value: (w) => w.rate, render: (w) => <span className="adm-rate"><i style={{ width: `${w.rate * 100}%` }} />{Math.round(w.rate * 100)}%</span> },
            ]}
          />
        </>
      )}
    </>
  );
}

/** REGISTRO: what the admins did */
export function Log() {
  const { t } = useTranslation();
  const f = useFmt();
  const { data, loading, error } = useLoad(() => getAdminActions(), []);
  return (
    <>
      <Status loading={loading && !data} error={error} />
      {data && (
        <Panel title={t("admin.page.log")}>
          <Table
            rows={data}
            rowKey={(_, i) => i}
            columns={[
              { key: "at", label: t("admin.page.c.date"), align: "left", value: (a) => a.at, render: (a) => f.dateTime(a.at) },
              { key: "admin", label: "Admin", align: "left", value: (a) => a.admin ?? "?" },
              { key: "action", label: t("admin.page.c.action"), align: "left", value: (a) => t(`admin.log.${a.action}`, { defaultValue: a.action }) },
              { key: "target", label: t("admin.page.c.target"), align: "left", value: (a) => a.target ?? "" },
              { key: "details", label: t("admin.page.details"), align: "left", value: (a) => (a.details ? JSON.stringify(a.details) : ""), render: (a) => <code>{a.details ? JSON.stringify(a.details) : ""}</code> },
            ]}
          />
        </Panel>
      )}
    </>
  );
}
