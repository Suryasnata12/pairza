
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useRouter } from "next/navigation";

import {
  ArrowRight,
  Link2,
  MailWarning,
  UserRound,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useCurrentSession } from "@/features/session/hooks";

import {
  useJoinMatchmaking,
  useLeaveMatchmaking,
  useMatchmakingStatus,
} from "@/features/matchmaking/hooks";

import { useResendVerification } from "@/features/auth/hooks";
import { useAuthStore } from "@/stores/use-auth-store";
import { ApiError } from "@/lib/api-client";
import { toast } from "sonner";

type LobbyMode = "ready" | "waiting" | "connected";

function hasEnteredSession(sessionId: string): boolean {
  try {
    return (
      window.localStorage.getItem(
        `pairza_revealed_${sessionId}`
      ) === "1"
    );
  } catch {
    return false;
  }
}

function Worlds({
  username,
  mode,
}: {
  username?: string;
  mode: LobbyMode;
}) {
  const waiting = mode === "waiting";
  const connected = mode === "connected";

  return (
    <div className="grid w-full max-w-xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:gap-8">

      {/* Your world */}
      <div className="flex min-w-0 flex-col items-center gap-2 sm:gap-3">

        <div className="flex h-20 w-20 items-center justify-center rounded-full border border-signal-teal/40 bg-signal-teal-dim shadow-[0_0_35px_rgba(69,232,200,0.12)] sm:h-28 sm:w-28">
          <UserRound className="h-9 w-9 text-signal-teal sm:h-12 sm:w-12" />
        </div>

        <h2 className="text-sm font-semibold text-ink sm:text-base">
          Your World
        </h2>

        <p className="max-w-full truncate text-xs text-ink-muted">
          {connected
            ? "Connected"
            : waiting
              ? "In queue"
              : username || "You"}
        </p>
      </div>

      {/* Connection */}
      <div
        className="flex flex-col items-center gap-2"
        aria-hidden="true"
      >
        {waiting ? (
          <div className="flex items-center gap-1">
            {[0, 1, 2, 3, 4].map((dot) => (
              <span
                key={dot}
                className={`h-1.5 w-1.5 rounded-full motion-safe:animate-pulse ${
                  dot < 3
                    ? "bg-signal-teal"
                    : "bg-signal-violet"
                }`}
                style={{
                  animationDelay: `${dot * 160}ms`,
                }}
              />
            ))}
          </div>
        ) : (
          <Link2
            className={`h-6 w-6 ${
              connected
                ? "text-signal-teal"
                : "text-ink-faint"
            }`}
          />
        )}
      </div>

      {/* Anonymous stranger */}
      <div className="flex min-w-0 flex-col items-center gap-2 sm:gap-3">

        <div className="flex h-20 w-20 items-center justify-center rounded-full border border-signal-violet/40 bg-signal-violet-dim shadow-[0_0_35px_rgba(155,123,255,0.12)] sm:h-28 sm:w-28">
          <span className="font-display text-4xl font-bold text-signal-violet sm:text-5xl">
            ?
          </span>
        </div>

        <h2 className="text-sm font-semibold text-ink sm:text-base">
          {connected ? "Your Stranger" : "Unknown World"}
        </h2>

        <p className="text-xs text-ink-muted">
          {connected
            ? "Connected"
            : waiting
              ? "Awaiting stranger"
              : "Not connected"}
        </p>
      </div>
    </div>
  );
}

export default function HomePage() {
  const router = useRouter();
  const me = useAuthStore((s) => s.me);

  const current = useCurrentSession();

  const currentReady =
    current.isFetchedAfterMount && current.isSuccess;

  const session = currentReady ? current.data : undefined;

  const matchmaking = useMatchmakingStatus(
    currentReady && !session
  );

  const matchStatus = matchmaking.data;

  const join = useJoinMatchmaking();
  const leave = useLeaveMatchmaking();
  const resendVerification = useResendVerification();

  const [waitingSeconds, setWaitingSeconds] = useState(0);

  const [navigating, setNavigating] = useState(false);

  const [resumeSessionId, setResumeSessionId] =
    useState<string | null>(null);

  const navigationRef = useRef<string | null>(null);

  const waiting =
    matchmaking.isFetchedAfterMount &&
    matchStatus?.status === "waiting";

  const enterMystery = useCallback(
    (sessionId: string) => {
      if (navigationRef.current === sessionId) return;

      navigationRef.current = sessionId;
      setNavigating(true);

      // No reveal sequence or manual confirmation.
      router.replace(`/mystery/${sessionId}`);
    },
    [router]
  );

  // Automatically enter a newly discovered active session.
  useEffect(() => {
    if (!currentReady || session?.status !== "ACTIVE") {
      return;
    }

    if (hasEnteredSession(session.id)) {
      setResumeSessionId(session.id);
      return;
    }

    enterMystery(session.id);
  }, [currentReady, session?.id, session?.status, enterMystery]);

  // The player already waiting receives the real
  // matched status from the matchmaking API.
  useEffect(() => {
    if (
      !currentReady ||
      session ||
      !matchmaking.isFetchedAfterMount ||
      !matchmaking.isSuccess ||
      matchmaking.isFetching ||
      matchStatus?.status !== "matched" ||
      !matchStatus.session_id
    ) {
      return;
    }

    enterMystery(matchStatus.session_id);
  }, [
    currentReady,
    session,
    matchmaking.isFetchedAfterMount,
    matchmaking.isSuccess,
    matchmaking.isFetching,
    matchStatus?.status,
    matchStatus?.session_id,
    enterMystery,
  ]);

  // Waiting time uses the backend queue timestamp.
  useEffect(() => {
    if (!waiting) {
      setWaitingSeconds(0);
      return;
    }

    const parsed = matchStatus?.waiting_since
      ? Date.parse(matchStatus.waiting_since)
      : NaN;

    const startedAt = Number.isFinite(parsed)
      ? parsed
      : Date.now();

    const tick = () => {
      setWaitingSeconds(
        Math.max(
          0,
          Math.floor((Date.now() - startedAt) / 1000)
        )
      );
    };

    tick();

    const interval = window.setInterval(tick, 1000);

    return () => window.clearInterval(interval);
  }, [waiting, matchStatus?.waiting_since]);

  function startSearch() {
    join.mutate(undefined, {
      onSuccess: (result) => {
        // The second player can receive a match
        // directly from the join request.
        if (
          result.status === "matched" &&
          result.session_id
        ) {
          enterMystery(result.session_id);
        }
      },

      onError: (err) => {
        toast.error(
          err instanceof ApiError &&
            err.code === "email_not_verified"
            ? "Verify your email first — check your inbox."
            : "Couldn't start matchmaking. Please try again."
        );
      },
    });
  }

  function cancelSearch() {
    leave.mutate(undefined, {
      onSuccess: () =>
        toast.success("Matchmaking cancelled."),

      onError: () =>
        toast.error(
          "Couldn't cancel your search. Please try again."
        ),
    });
  }

  const timer = `${String(
    Math.floor(waitingSeconds / 60)
  ).padStart(2, "0")}:${String(
    waitingSeconds % 60
  ).padStart(2, "0")}`;

  const readyToResume =
    session?.status === "ACTIVE" &&
    resumeSessionId === session.id;

  const connecting =
    navigating ||
    (session?.status === "ACTIVE" && !readyToResume) ||
    (
      matchmaking.isFetchedAfterMount &&
      matchmaking.isSuccess &&
      matchStatus?.status === "matched" &&
      !session
    );

  const mode: LobbyMode = connecting || readyToResume
    ? "connected"
    : waiting
      ? "waiting"
      : "ready";

  if (!connecting && !currentReady) {
    return (
      <div className="flex w-full flex-col items-center justify-center gap-4 text-center">
        {current.isError ? (
          <>
            <p className="text-sm text-ink-muted">
              Couldn't check your investigation.
            </p>

            <Button
              variant="outline"
              onClick={() => void current.refetch()}
            >
              Retry
            </Button>
          </>
        ) : (
          <p className="text-sm text-ink-muted">
            Preparing your lobby…
          </p>
        )}
      </div>
    );
  }

  if (
    !connecting &&
    !session &&
    !waiting &&
    (
      !matchmaking.isFetchedAfterMount ||
      matchmaking.isError
    )
  ) {
    return (
      <div className="flex w-full flex-col items-center justify-center gap-4 text-center">
        {matchmaking.isError ? (
          <>
            <p className="text-sm text-ink-muted">
              Couldn't connect to matchmaking.
            </p>

            <Button
              variant="outline"
              onClick={() => void matchmaking.refetch()}
            >
              Retry
            </Button>
          </>
        ) : (
          <p className="text-sm text-ink-muted">
            Preparing your lobby…
          </p>
        )}
      </div>
    );
  }

  if (session?.status === "WAITING") {
    return (
      <p className="text-center text-sm text-ink-muted">
        Preparing your investigation…
      </p>
    );
  }

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 text-center sm:gap-8">

      <Worlds
        username={me?.profile.username}
        mode={mode}
      />

      {connecting ? (
        <div
          className="flex flex-col items-center gap-3"
          role="status"
        >
          <h1 className="font-display text-2xl font-bold text-signal-teal sm:text-3xl">
            Worlds connected.
          </h1>

          <p className="text-sm text-ink-muted">
            Entering your investigation…
          </p>
        </div>
      ) : readyToResume && session ? (
        <>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Investigation in progress.
          </h1>

          <Button
            size="lg"
            onClick={() => enterMystery(session.id)}
          >
            Continue investigation
            <ArrowRight className="h-4 w-4" />
          </Button>
        </>
      ) : waiting ? (
        <>
          <h1 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Finding your stranger…
          </h1>

          <div className="flex flex-col gap-1">
            <p className="text-xs text-ink-muted">
              Time searching
            </p>

            <p className="font-mono text-3xl text-signal-teal">
              {timer}
            </p>
          </div>

          {matchmaking.isError && (
            <p className="text-xs text-ink-muted">
              Connection interrupted. Retrying…
            </p>
          )}

          <Button
            variant="outline"
            disabled={leave.isPending}
            onClick={cancelSearch}
          >
            {leave.isPending
              ? "Cancelling…"
              : "Cancel search"}
          </Button>
        </>
      ) : (
        <>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Two worlds.{" "}
            <span className="bg-gradient-to-r from-signal-teal to-signal-violet bg-clip-text text-transparent">
              One mystery.
            </span>
          </h1>

          {me && !me.is_verified && (
            <div className="flex w-full max-w-md flex-col items-center gap-2 rounded-xl border border-gold/30 bg-gold/5 p-3">

              <div className="flex items-center gap-2 text-sm text-gold">
                <MailWarning className="h-4 w-4" />
                Verify your email to start matching
              </div>

              <Button
                variant="outline"
                size="sm"
                disabled={
                  resendVerification.isPending ||
                  resendVerification.isSuccess
                }
                onClick={() =>
                  resendVerification.mutate(undefined, {
                    onSuccess: () =>
                      toast.success("Check your inbox."),

                    onError: () =>
                      toast.error(
                        "Couldn't resend the verification email."
                      ),
                  })
                }
              >
                {resendVerification.isSuccess
                  ? "Sent"
                  : resendVerification.isPending
                    ? "Sending…"
                    : "Resend email"}
              </Button>
            </div>
          )}

          <Button
            size="lg"
            className="w-full max-w-xs"
            disabled={join.isPending || leave.isPending}
            onClick={startSearch}
          >
            {join.isPending
              ? "Connecting…"
              : "FIND STRANGER"}

            <ArrowRight className="h-4 w-4" />
          </Button>
        </>
      )}
    </section>
  );
}
