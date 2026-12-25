"use client";

import { use, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  Check,
  Crown,
  Flag,
  Gavel,
  Hand,
  Lightbulb,
  Play,
  Plus,
  RotateCcw,
  Send,
  Undo2,
  Wifi,
  X,
} from "lucide-react";
import type {
  AuctionRoundResult,
  CreateAuctionRoomInput,
} from "@mindloop/shared";
import { useApp } from "@/providers/AppProvider";
import { ApiError, apiFetch, getWsUrl, resolveMediaUrl } from "@/lib/api";
import { PRESET_AVATARS } from "@/lib/presets";

interface StoredAuCreds {
  playerId: string;
  token: string;
  displayName: string;
  avatarUrl: string;
  teamId: string;
  isController: boolean;
}

interface AuTeamDTO {
  id: string;
  name: string;
  color: string;
  emoji: string;
  score: number;
  lastRoundDelta: number;
}

interface AuPlayerDTO {
  id: string;
  displayName: string;
  avatarUrl: string;
  teamId: string;
  isController: boolean;
}

interface AuNamedEntryDTO {
  id: string;
  text: string;
  status: "ACCEPTED" | "PENDING";
  submittedByName: string;
}

interface AuRoomState {
  roomCode: string;
  settings: CreateAuctionRoomInput;
  phase: "LOBBY" | "BIDDING" | "NAMING" | "ROUND_REVEAL" | "GAME_OVER";
  currentRound: number;
  topic: {
    category: string;
    prompt: string;
    examples: string[];
  } | null;
  teams: AuTeamDTO[];
  standings: AuTeamDTO[];
  players: AuPlayerDTO[];
  currentTurnTeamId: string | null;
  highestBid: number;
  highestBidderTeamId: string | null;
  acceptedCount: number;
  namedEntries: AuNamedEntryDTO[];
  roundResult: AuctionRoundResult | null;
  timerEndsAt: number | null;
}

export default function AuctionPhonePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const roomCode = code.trim().toUpperCase();
  const { locale, user, authLoading } = useApp();
  const isAr = locale === "ar";

  const socketRef = useRef<Socket | null>(null);
  const autoJoinedRef = useRef(false);
  const storageKey = `mindloop_au_${roomCode}`;

  const [creds, setCreds] = useState<StoredAuCreds | null>(null);
  const [credsChecked, setCredsChecked] = useState(false);

  const [guestName, setGuestName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[1].url);
  const [joining, setJoining] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);

  const [room, setRoom] = useState<AuRoomState | null>(null);
  const [connected, setConnected] = useState(false);
  const [itemInput, setItemInput] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) setCreds(JSON.parse(raw) as StoredAuCreds);
    } catch {}
    setCredsChecked(true);
  }, [storageKey]);

  const performJoin = async (payload: {
    displayName?: string;
    avatarUrl?: string;
  }) => {
    setJoining(true);
    setJoinErr(null);
    try {
      const res = await apiFetch<{ join: StoredAuCreds }>(
        `/api/arcade/auction/rooms/${roomCode}/join`,
        { method: "POST", body: JSON.stringify(payload) }
      );
      localStorage.setItem(storageKey, JSON.stringify(res.join));
      setCreds(res.join);
    } catch (err) {
      setJoinErr(err instanceof ApiError ? err.message : "Join failed");
    } finally {
      setJoining(false);
    }
  };

  useEffect(() => {
    if (!credsChecked || authLoading || creds || !user || autoJoinedRef.current)
      return;
    autoJoinedRef.current = true;
    void performJoin({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [credsChecked, authLoading, creds, user]);

  useEffect(() => {
    if (!creds) return;
    const socket = io(getWsUrl(), {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit(
        "au:join_player",
        { roomCode, token: creds.token },
        (ack: { ok: boolean; error?: string }) => {
          if (!ack?.ok) {
            localStorage.removeItem(storageKey);
            setCreds(null);
            setJoinErr(ack?.error || "Session expired — join again");
          }
        }
      );
    });

    socket.on("disconnect", () => setConnected(false));
    socket.on("au:state", (state: AuRoomState) => setRoom(state));

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [creds, roomCode, storageKey]);

  useEffect(() => {
    setFeedback(null);
    setItemInput("");
  }, [room?.phase, room?.currentRound]);

  useEffect(() => {
    if (!room?.timerEndsAt) {
      setSecondsLeft(0);
      return;
    }
    const tick = () =>
      setSecondsLeft(
        Math.max(0, Math.ceil((room.timerEndsAt! - Date.now()) / 1000))
      );
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [room?.timerEndsAt]);

  if (!creds) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-5 text-white"
        style={{
          background:
            "radial-gradient(circle at 50% 0%, #0D353C 0%, #051116 75%)",
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (guestName.trim().length < 2) return;
            void performJoin({
              displayName: guestName.trim(),
              avatarUrl: selectedAvatar,
            });
          }}
          className="w-full max-w-sm p-6 rounded-3xl border-2 border-teal-400/50 bg-[#081E27]/95 space-y-5 shadow-2xl"
        >
          <div className="text-center space-y-1.5">
            <div className="text-5xl">⚖️</div>
            <h1 className="text-2xl font-black text-teal-300">
              {isAr ? "تحدي المزايدة — عدّد لي" : "Top 10 Auction"}
            </h1>
            <div
              dir="ltr"
              className="text-xs font-black tracking-[0.2em] text-amber-300"
            >
              {roomCode}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-300 block">
              {isAr ? "اسمك" : "Your Name"}
            </label>
            <input
              required
              minLength={2}
              maxLength={32}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder={isAr ? "اكتب اسمك..." : "Your name..."}
              className="w-full px-4 py-3.5 rounded-2xl bg-[#0D2B36] border border-teal-700 text-white font-bold text-base focus:outline-none focus:border-teal-400"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-black text-slate-300 block">
              {isAr ? "اختر صورتك" : "Pick Avatar"}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {PRESET_AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => setSelectedAvatar(av.url)}
                  className={`p-1 rounded-2xl border-2 transition cursor-pointer ${
                    selectedAvatar === av.url
                      ? "border-teal-400 bg-teal-500/20 scale-105"
                      : "border-teal-950 bg-[#0B242E]"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={av.url}
                    alt={av.labelEn}
                    className="w-full aspect-square rounded-xl object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          {joinErr && (
            <p className="text-xs font-bold text-rose-400 text-center">
              {joinErr}
            </p>
          )}

          <button
            type="submit"
            disabled={joining}
            className="w-full py-4 rounded-2xl font-black text-base cursor-pointer"
            style={{
              background: "linear-gradient(135deg, #14B8A6, #0EA5E9)",
              color: "#042026",
            }}
          >
            {joining
              ? "..."
              : isAr
                ? "🔨 ادخل قاعة المزايدة!"
                : "🔨 Enter Auction Room!"}
          </button>
        </form>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#051116] text-white">
        <div className="text-center space-y-2">
          <div className="text-4xl animate-bounce">⚖️</div>
          <p className="text-sm font-bold text-slate-300">
            {isAr ? "جاري الاتصال بقاعة المزايدة..." : "Connecting..."}
          </p>
        </div>
      </div>
    );
  }

  const me = room.players.find((p) => p.id === creds.playerId);
  const myTeam = room.teams.find((t) => t.id === (me?.teamId || creds.teamId));
  const isMyTurnToBid =
    room.phase === "BIDDING" && room.currentTurnTeamId === myTeam?.id;
  const isMyTeamNaming =
    room.phase === "NAMING" && room.highestBidderTeamId === myTeam?.id;
  const nextMinBid =
    room.highestBid === 0 ? room.settings.minBid : room.highestBid + 1;
  const pendingItems = room.namedEntries.filter((e) => e.status === "PENDING");

  const handleSubmitTypedItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemInput.trim()) return;
    setFeedback(null);
    socketRef.current?.emit(
      "au:submit_item",
      { roomCode: room.roomCode, text: itemInput.trim() },
      (ack: { ok: boolean; status?: string; error?: string }) => {
        if (!ack?.ok) {
          setFeedback(ack?.error || "Could not submit");
        } else {
          setItemInput("");
          setFeedback(
            ack.status === "ACCEPTED"
              ? isAr
                ? "✅ تم القبول تلقائياً!"
                : "✅ Auto-accepted!"
              : isAr
                ? "⏳ أُرسلت للموافقة السريعة..."
                : "⏳ Sent for quick approval..."
          );
        }
      }
    );
  };

  return (
    <div
      className="min-h-screen flex flex-col text-white"
      style={{
        background:
          "radial-gradient(circle at 50% 0%, #0D353C 0%, #051116 75%)",
      }}
    >
      {/* Top Personal HUD */}
      <header className="px-4 py-3 border-b border-teal-900/60 bg-[#051015]/90 flex items-center justify-between gap-2 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolveMediaUrl(creds.avatarUrl)}
            alt={creds.displayName}
            className="w-9 h-9 rounded-full object-cover border-2 shrink-0"
            style={{ borderColor: myTeam?.color || "#14B8A6" }}
          />
          <div className="min-w-0">
            <div className="font-black text-sm truncate">
              {creds.displayName}
            </div>
            {myTeam && (
              <div
                className="text-[11px] font-black"
                style={{ color: myTeam.color }}
              >
                {myTeam.emoji} {myTeam.name} • {myTeam.score}{" "}
                {isAr ? "نقطة" : "PTS"}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {room.phase === "NAMING" && (
            <span className="px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-400/50 tabular-nums">
              ⏱ {secondsLeft}s
            </span>
          )}
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              connected ? "bg-emerald-400" : "bg-red-500"
            }`}
          />
        </div>
      </header>

      <main className="flex-1 p-4 max-w-md w-full mx-auto flex flex-col justify-center space-y-4">
        {/* ==================== LOBBY ==================== */}
        {room.phase === "LOBBY" && (
          <div className="p-5 rounded-3xl border border-teal-500/40 bg-[#081E27]/90 space-y-4 text-center">
            <div className="text-4xl">⚖️</div>
            <h2 className="text-lg font-black text-teal-300">
              {isAr ? "اختر فريقك قبل بداية المزاد!" : "Pick Your Team!"}
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              {room.teams.map((t) => {
                const active = myTeam?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("au:switch_team", {
                        roomCode: room.roomCode,
                        teamId: t.id,
                      })
                    }
                    className={`p-3.5 rounded-2xl border-2 font-black text-sm flex flex-col items-center gap-1 cursor-pointer transition ${
                      active ? "scale-105 bg-white/10" : "bg-[#0B2632] opacity-75"
                    }`}
                    style={{ borderColor: t.color }}
                  >
                    <span className="text-2xl">{t.emoji}</span>
                    <span>{t.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-400">
              <Wifi className="w-4 h-4" />
              {isAr ? "متصل لحظياً" : "Connected Live"}
            </div>

            {me?.isController && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("au:start_round", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, #14B8A6, #0EA5E9)",
                  color: "#042026",
                }}
              >
                <Play className="w-5 h-5 fill-current" />
                {isAr ? "ابدأ المزاد الآن!" : "Start Auction Now!"}
              </button>
            )}
          </div>
        )}

        {/* ==================== BIDDING ==================== */}
        {room.phase === "BIDDING" && room.topic && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl border border-teal-500/40 bg-[#09212B] text-center space-y-2">
              <span className="text-[11px] font-black text-teal-300">
                {room.topic.category}
              </span>
              <p className="text-lg font-black leading-snug">
                {room.topic.prompt}
              </p>
              <div className="text-2xl font-black text-amber-300">
                🔨 {isAr ? "المزايدة الحالية:" : "Current Bid:"}{" "}
                {room.highestBid > 0 ? room.highestBid : "—"}
              </div>
            </div>

            {isMyTurnToBid ? (
              <div className="p-5 rounded-3xl border-2 border-amber-400 bg-[#0A2530] space-y-3 text-center">
                <div className="text-sm font-black text-amber-300 flex items-center justify-center gap-1.5">
                  <Gavel className="w-4 h-4" />
                  {isAr ? "دور فريقك! زايد أو انسحب:" : "Your Team's Turn!"}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map((offset) => {
                    const val = nextMinBid + offset;
                    if (val > room.settings.maxBid) return null;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          socketRef.current?.emit(
                            "au:place_bid",
                            { roomCode: room.roomCode, amount: val },
                            (ack: { ok: boolean; error?: string }) => {
                              if (!ack?.ok && ack?.error) setFeedback(ack.error);
                            }
                          )
                        }
                        className="py-4 rounded-2xl font-black text-xl bg-teal-500 active:scale-95 text-slate-950 cursor-pointer"
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>

                {room.highestBidderTeamId && (
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("au:pass_bid", {
                        roomCode: room.roomCode,
                      })
                    }
                    className="w-full py-3.5 rounded-2xl font-black text-sm bg-rose-600 text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Hand className="w-4 h-4" />
                    {isAr ? "انسحب وخلّهم يعدّون!" : "Pass & Challenge!"}
                  </button>
                )}
              </div>
            ) : (
              <div className="p-6 rounded-3xl border border-teal-900 bg-[#081C24] text-center space-y-2">
                <div className="text-4xl">⏳</div>
                <p className="text-sm font-bold text-slate-300">
                  {isAr
                    ? "بانتظار قرار الفريق المنافس في المزاد..."
                    : "Waiting for the other team to bid or pass..."}
                </p>
              </div>
            )}

            {feedback && (
              <p className="text-xs font-bold text-rose-400 text-center">
                {feedback}
              </p>
            )}
          </div>
        )}

        {/* ==================== NAMING ==================== */}
        {room.phase === "NAMING" && room.topic && (
          <div className="space-y-4">
            {/* Progress Header */}
            <div className="p-4 rounded-2xl border border-amber-400/50 bg-[#09212B] text-center space-y-1">
              <div className="text-xs font-bold text-teal-300">
                {room.topic.prompt}
              </div>
              <div className="text-4xl font-black text-emerald-400">
                {room.acceptedCount} / {room.highestBid}
              </div>
            </div>

            {isMyTeamNaming ? (
              <div className="p-5 rounded-3xl border-2 border-emerald-400 bg-emerald-950/30 space-y-4 text-center">
                <h2 className="text-lg font-black text-emerald-300">
                  🎤 {isAr ? "دور فريقك — عدّد بسرعة!" : "Your Team — Name Fast!"}
                </h2>
                <p className="text-xs text-slate-200">
                  {isAr
                    ? "اذكروا الإجابات بصوت عالٍ أو اكتبها هنا للتحقق التلقائي!"
                    : "Shout answers aloud OR type them here for instant auto-check!"}
                </p>

                <form onSubmit={handleSubmitTypedItem} className="flex gap-2">
                  <input
                    value={itemInput}
                    onChange={(e) => setItemInput(e.target.value)}
                    placeholder={isAr ? "اكتب إجابة..." : "Type an answer..."}
                    className="flex-1 px-4 py-3 rounded-xl bg-[#071920] border border-emerald-400/50 text-white font-bold text-sm focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-3 rounded-xl bg-emerald-500 text-slate-950 font-black cursor-pointer"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                </form>

                {feedback && (
                  <p className="text-xs font-bold text-amber-300">{feedback}</p>
                )}
              </div>
            ) : (
              /* OPPONENT REFEREE VIEW WITH PRIVATE EXAMPLES CHEAT-SHEET! */
              <div className="space-y-3">
                <div className="p-4 rounded-3xl border-2 border-teal-400 bg-[#09232E] space-y-3 text-center">
                  <div className="text-xs font-black text-amber-300">
                    🧑‍⚖️{" "}
                    {isAr
                      ? "أنت الحَكَم الآن! احسب إجابات الخصم الصح:"
                      : "You're Referee! Count Rival's Valid Answers:"}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      socketRef.current?.emit("au:tick_correct", {
                        roomCode: room.roomCode,
                      })
                    }
                    className="w-full py-5 rounded-2xl font-black text-xl bg-emerald-500 text-slate-950 inline-flex items-center justify-center gap-2 cursor-pointer active:scale-95"
                  >
                    <Plus className="w-6 h-6 stroke-[3]" />
                    {isAr ? "إجابة صحيحة (+1)" : "Count Valid (+1)"}
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        socketRef.current?.emit("au:tick_undo", {
                          roomCode: room.roomCode,
                        })
                      }
                      className="flex-1 py-3 rounded-xl bg-slate-800 text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Undo2 className="w-4 h-4" />
                      {isAr ? "تراجع" : "Undo"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        socketRef.current?.emit("au:give_up", {
                          roomCode: room.roomCode,
                        })
                      }
                      className="flex-1 py-3 rounded-xl bg-rose-700 text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-4 h-4" />
                      {isAr ? "إنهاء المحاولة" : "End Attempt"}
                    </button>
                  </div>
                </div>

                {/* Pending Typed Items to Approve/Reject */}
                {pendingItems.length > 0 && (
                  <div className="p-3.5 rounded-2xl border border-amber-400/50 bg-amber-950/30 space-y-2">
                    <div className="text-[11px] font-black text-amber-300">
                      {isAr ? "إجابات مكتوبة تنتظر موافقتك:" : "Pending Typed Answers:"}
                    </div>
                    {pendingItems.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#071820] text-sm font-black"
                      >
                        <span>{entry.text}</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              socketRef.current?.emit("au:review_item", {
                                roomCode: room.roomCode,
                                entryId: entry.id,
                                approved: true,
                              })
                            }
                            className="p-1.5 rounded-lg bg-emerald-500 text-slate-950 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              socketRef.current?.emit("au:review_item", {
                                roomCode: room.roomCode,
                                entryId: entry.id,
                                approved: false,
                              })
                            }
                            className="p-1.5 rounded-lg bg-rose-600 text-white cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Private Rival Referee Cheat-Sheet */}
                {room.topic.examples.length > 0 && (
                  <div className="p-3.5 rounded-2xl border border-teal-800 bg-[#071921] space-y-2">
                    <div className="text-[11px] font-black text-teal-300 flex items-center gap-1">
                      <Lightbulb className="w-3.5 h-3.5" />
                      {isAr
                        ? "ورقة أمثلة سرية لك كحكم (لا تظهر للخصم!):"
                        : "Private Referee Cheat-Sheet:"}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {room.topic.examples.map((ex) => (
                        <span
                          key={ex}
                          className="px-2.5 py-1 rounded-lg bg-[#0D2C38] text-[11px] font-bold text-slate-200"
                        >
                          {ex}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ==================== ROUND REVEAL ==================== */}
        {room.phase === "ROUND_REVEAL" && room.roundResult && (
          <div className="space-y-4 text-center">
            <div className="p-6 rounded-3xl border-2 border-teal-400 bg-[#081E27] space-y-2">
              <div className="text-4xl">
                {room.roundResult.succeeded ? "🎉" : "💥"}
              </div>
              <h2 className="text-xl font-black">
                {room.roundResult.succeeded
                  ? isAr
                    ? "تم إنجاز التحدي بنجاح!"
                    : "Bid Delivered!"
                  : isAr
                    ? "خسارة المزاد — النقاط للمنافسين!"
                    : "Busted — Rivals Score!"}
              </h2>
              {myTeam && (
                <div className="text-2xl font-black text-amber-300">
                  {myTeam.emoji} {myTeam.name}: {myTeam.score}{" "}
                  {myTeam.lastRoundDelta > 0 && (
                    <span className="text-emerald-400 text-base">
                      (+{myTeam.lastRoundDelta})
                    </span>
                  )}
                </div>
              )}
            </div>

            {me?.isController && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("au:start_round", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, #14B8A6, #0EA5E9)",
                  color: "#042026",
                }}
              >
                <Play className="w-5 h-5 fill-current" />
                {room.currentRound >= room.settings.totalRounds
                  ? isAr
                    ? "عرض الفريق البطل 🏆"
                    : "Show Champion 🏆"
                  : isAr
                    ? "المزاد التالي"
                    : "Next Auction"}
              </button>
            )}
          </div>
        )}

        {/* ==================== GAME OVER ==================== */}
        {room.phase === "GAME_OVER" && (
          <div className="p-6 rounded-3xl border-2 border-amber-400 bg-[#081E27] text-center space-y-4">
            <div className="text-5xl">🏆</div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-black">
              <Crown className="w-3.5 h-3.5" />
              {isAr ? "الفريق البطل" : "CHAMPION TEAM"}
            </div>
            <div className="text-2xl font-black text-amber-300">
              {room.standings[0]?.emoji} {room.standings[0]?.name}
            </div>
            <div className="text-3xl font-black">{room.standings[0]?.score}</div>
            {me?.isController && (
              <button
                type="button"
                onClick={() =>
                  socketRef.current?.emit("au:play_again", {
                    roomCode: room.roomCode,
                  })
                }
                className="w-full py-4 rounded-2xl font-black text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  background: "linear-gradient(135deg, #14B8A6, #0EA5E9)",
                  color: "#042026",
                }}
              >
                <RotateCcw className="w-5 h-5" />
                {isAr ? "جولة جديدة!" : "Play Again!"}
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
