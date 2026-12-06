"use client";

import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { Icon } from "@iconify/react/offline";
import playerPauseIcon from "@iconify-icons/tabler/player-pause";
import playerPlayIcon from "@iconify-icons/tabler/player-play";
import SourcePreview from "./SourcePreview";
import { Button } from "@/components/ui/button";
import example from "@/lib/landing-example.json";
import "./LandingPreview.css";

const frames = [
  { price: "5;", duration: 3000, output: example.output },
  { price: "5", duration: 200, output: example.output },
  { price: "", duration: 250, output: example.output },
  { price: "9", duration: 200, output: example.output },
  { price: "9;", duration: 1000, output: example.output },
  { price: "9;", duration: 1200, output: example.output },
  { price: "9;", duration: 6500, output: "Total: $29" },
  { price: "9", duration: 200, output: "Total: $29" },
  { price: "", duration: 250, output: "Total: $29" },
  { price: "5", duration: 200, output: "Total: $29" },
  { price: "5;", duration: 1000, output: "Total: $29" },
  { price: "5;", duration: 1200, output: "Total: $29" },
];

/** Demonstrates an edit and its result without starting a real execution session. */
export default function LandingPreview() {
  const preview = useRef<HTMLElement>(null);
  const visible = useInView(preview, { amount: 0.15 });
  const reducedMotion = useReducedMotion();
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [pageVisible, setPageVisible] = useState(true);
  const frame = reducedMotion ? 6 : step;
  const source = example.source.replace(
    "third = 5;",
    `third = ${frames[frame].price}`,
  );
  const playing = visible && pageVisible && !paused && !reducedMotion;

  useEffect(() => {
    const update = () => setPageVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);

    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!playing) return;

    const timer = window.setTimeout(
      () => setStep((current) => (current + 1) % frames.length),
      frames[step].duration,
    );

    return () => window.clearTimeout(timer);
  }, [playing, step]);

  return (
    <section
      ref={preview}
      aria-label="Example playground preview"
      className="flex w-full min-w-0 flex-1 flex-col overflow-hidden rounded-t-xl border border-b-0 border-border bg-card text-card-foreground"
    >
      <div className="flex h-6 shrink-0 items-center justify-end border-b border-border px-1 motion-reduce:hidden pointer-coarse:h-8">
        <Button
          variant="ghost"
          size="icon"
          className="[&_svg]:size-3"
          onClick={() => setPaused((value) => !value)}
          aria-label={
            paused ? "Play example animation" : "Pause example animation"
          }
        >
          <Icon
            icon={paused ? playerPlayIcon : playerPauseIcon}
            width={12}
            height={12}
            aria-hidden="true"
          />
        </Button>
      </div>
      <div className="grid flex-1 md:grid-cols-[2fr_3fr]">
        <div className="min-w-0 border-b border-border p-5 sm:p-7 md:border-r md:border-b-0 lg:p-9">
          <p className="text-xs text-muted-foreground">Documentation</p>
          <h2 className="mt-5 text-2xl font-semibold tracking-tight">
            {example.title}
          </h2>
          {example.explanation.map((paragraph, index) => (
            <p
              key={paragraph}
              className={`mt-4 text-sm leading-7 ${index === 1 ? "hidden md:block" : ""}`}
            >
              {index === 1 ? `Initially: ${paragraph}` : paragraph}
            </p>
          ))}
          <p className="mt-6 border-l-2 border-border pl-4 text-sm leading-6 text-muted-foreground">
            Try changing the third price from $5 to $9, then run the code again.
          </p>
        </div>
        <div className="min-w-0">
          <div className="p-5 sm:p-7 lg:p-9">
            <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground">
              <h3>Code · C++23</h3>
              <span>main.cpp</span>
            </div>
            <pre
              className="mt-5 overflow-x-auto text-xs leading-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
              tabIndex={0}
              aria-label="C++ example source"
            >
              {source
                .trimEnd()
                .split("\n")
                .map((line, index) => (
                  <span key={index} className="block min-h-6">
                    <SourcePreview source={line} />
                    {index === 5 && (
                      <span
                        aria-hidden="true"
                        className={`ml-0.5 inline-block h-[1em] w-[1ch] translate-y-0.5 bg-foreground motion-reduce:hidden ${playing ? "animate-[landing-cursor-blink_1s_step-end_infinite]" : ""}`}
                      />
                    )}
                  </span>
                ))}
            </pre>
          </div>
          <div className="border-t border-border px-5 py-5 sm:px-7 lg:px-9">
            <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground">
              <h3>Output</h3>
              <span>
                {frame === 5 || frame === 11
                  ? "Running…"
                  : "Process exited with code 0"}
              </span>
            </div>
            <pre className="mt-3 text-sm">{frames[frame].output}</pre>
          </div>
        </div>
      </div>
    </section>
  );
}
