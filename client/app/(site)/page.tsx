import { shareMetadata, siteDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata("devplaygrounds", siteDescription, "/");

/** Introduces reading and authoring through a static, runnable-example preview. */
import Link from "next/link";
import { Icon } from "@iconify/react/offline";
import bookIcon from "@iconify-icons/tabler/book";
import pencilIcon from "@iconify-icons/tabler/pencil";
import SourcePreview from "@/components/Playgrounds/SourcePreview";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import example from "@/lib/landing-example.json";

const actionFocusClassName =
  "focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring";

export default function Home() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-20">
      <div className="grid items-start gap-10 lg:grid-cols-[2fr_3fr] lg:gap-12">
        <section aria-labelledby="landing-heading" className="max-w-2xl">
          <h1
            id="landing-heading"
            className="text-4xl leading-tight font-semibold tracking-tight sm:text-5xl"
          >
            Explore code &amp; share what you know
          </h1>
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-3">
              <Icon
                icon={bookIcon}
                width={20}
                height={20}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-semibold">Readers</h2>
                <p className="mt-1 text-sm leading-relaxed">
                  Read the explanation, change the code, and run it.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Icon
                icon={pencilIcon}
                width={20}
                height={20}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-semibold">Creators</h2>
                <p className="mt-1 text-sm leading-relaxed">
                  Create your own playground with documentation and runnable
                  code side by side.
                </p>
              </div>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/browse"
              className={cn(buttonVariants(), actionFocusClassName)}
            >
              Browse playgrounds
            </Link>
            <Link
              href="/playgrounds/new"
              className={cn(
                buttonVariants({ variant: "constructive" }),
                actionFocusClassName,
              )}
            >
              Create a playground
            </Link>
          </div>
        </section>

        <section
          aria-label="Example playground preview"
          className="min-w-0 overflow-hidden rounded-lg border border-border bg-card text-card-foreground"
        >
          <div className="grid md:grid-cols-2">
            <div className="min-w-0 border-b border-border p-5 sm:p-8 md:border-r md:border-b-0">
              <p className="text-xs text-muted-foreground">Documentation</p>
              <h2 className="mt-4 text-xl font-semibold">{example.title}</h2>
              {example.explanation.map((paragraph) => (
                <p key={paragraph} className="mt-3 text-sm leading-relaxed">
                  {paragraph}
                </p>
              ))}
            </div>
            <div className="min-w-0">
              <div className="p-5 sm:p-8">
                <h3 className="text-xs text-muted-foreground">Code · C++23</h3>
                <pre
                  className="mt-4 overflow-x-auto text-xs leading-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  tabIndex={0}
                  aria-label="C++ example source"
                >
                  <SourcePreview source={example.source} />
                </pre>
              </div>
              <div className="border-t border-border p-5 sm:px-8">
                <h3 className="text-xs text-muted-foreground">Output</h3>
                <pre className="mt-3 text-sm">{example.output}</pre>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
