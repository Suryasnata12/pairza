"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/use-auth-store";
import styles from "./landing.module.css";
import { DigitalEarth } from "@/components/globe/digital-earth";

export default function LandingPage() {
  const router = useRouter();
  const { me, isLoading } = useAuthStore();

  useEffect(() => {
    if (!isLoading && me) {
      router.replace("/home");
    }
  }, [me, isLoading, router]);

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
         dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "Pairza",
            url: "https://pairza.in/",
          }),
        }}
      />
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          <Image
            src="/logo-mark.png"
            alt=""
            width={32}
            height={32}
            priority
          />
          <span>Pairza</span>
        </Link>

        <Button variant="ghost" size="sm" asChild>
          <Link href="/login">Sign In</Link>
        </Button>
      </header>

      <main className={styles.hero}>
        <div className={styles.artwork} aria-hidden="true">
          <DigitalEarth className={styles.globe} />
        </div>

        <div className={styles.content}>
          <h1 className={styles.title}>
            One stranger.
            <br />
            One mystery.
            <br />
            <span className={styles.accent}>
              One chance.
            </span>
          </h1>

          <p className={styles.description}>
            Find a stranger. Share your clues.
            Solve the mystery together.
          </p>

          <Button
            size="lg"
            className={styles.playButton}
            asChild
          >
            <Link href="/register">
              <Play className="h-5 w-5 fill-current" />
              PLAY NOW
            </Link>
          </Button>
        </div>
      </main>

      <footer className={styles.footer}>
        <Link href="/how-to-play">
          How to Play
        </Link>

        <span>
          © {new Date().getFullYear()} Pairza
        </span>
      </footer>
    </div>
  );
}
