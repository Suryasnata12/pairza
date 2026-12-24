
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "How to Play | Pairza",
  description:
    "Learn how to find a stranger, combine clues and solve mysteries together in Pairza.",
  alternates: {
    canonical: "/how-to-play",
  },
};

const steps = [
  {
    title: "Enter Pairza",
    description:
      "Sign in or create an account to enter the game lobby.",
  },
  {
    title: "Find your stranger",
    description:
      "Pairza matches you with another available player.",
  },
  {
    title: "Combine your clues",
    description:
      "Each player receives different clues. Communicate and work together to uncover the solution.",
  },
  {
    title: "Solve the mystery",
    description:
      "Submit your solution before the investigation timer expires.",
  },
];

export default function HowToPlayPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <Link
        href="/"
        className="flex items-center gap-2 text-sm text-ink-muted"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Pairza
      </Link>

      <h1 className="mt-8 font-display text-4xl font-bold">
        How to Play
      </h1>

      <div className="mt-8 space-y-4">
        {steps.map((step, index) => (
          <section
            key={step.title}
            className="glass-panel rounded-xl p-5"
          >
            <span className="font-mono text-xs text-signal-teal">
              STEP {index + 1}
            </span>

            <h2 className="mt-2 font-display text-xl font-semibold">
              {step.title}
            </h2>

            <p className="mt-2 text-sm text-ink-muted">
              {step.description}
            </p>
          </section>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="font-display text-xl font-bold">
          Mystery categories
        </h2>

        <p className="mt-3 text-sm text-ink-muted">
          Internet Hunt, Visual, Geography, Audio,
          Logic, Cipher, Investigation, Pattern and ARG.
        </p>
      </section>

      <Button size="lg" className="mt-8 w-full" asChild>
        <Link href="/register">
          <Play className="h-4 w-4" />
          PLAY NOW
        </Link>
      </Button>
    </main>
  );
}
