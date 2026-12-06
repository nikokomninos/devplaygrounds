import { shareMetadata, siteDescription } from "@/lib/share-metadata";

export const metadata = shareMetadata("devplaygrounds", siteDescription, "/");

/** Introduces reading and authoring with an animated playground example. */
import Link from "next/link";
import LandingPreview from "@/components/Playgrounds/LandingPreview";
import { Icon } from "@iconify/react/offline";
import externalLinkIcon from "@iconify-icons/tabler/external-link";

const headingLinkClassName =
  "inline-flex items-center gap-1.5 transition-opacity duration-75 hover:opacity-85 focus-visible:opacity-85 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-ring motion-reduce:transition-none";

export default function Home() {
  return (
    <div className="mx-auto flex min-h-[calc(100svh-3.5rem)] max-w-6xl flex-col px-4 pt-4 sm:px-8 sm:pt-6 md:min-h-[calc(100svh-4rem)]">
      <div className="flex flex-1 flex-col items-center gap-10 sm:gap-12">
        <section
          aria-labelledby="landing-heading"
          className="w-full max-w-3xl text-center"
        >
          <h1
            id="landing-heading"
            className="mx-auto max-w-2xl text-4xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-6xl"
          >
            Explore code &amp; share what you know
          </h1>
          <div className="mx-auto mt-10 grid w-full max-w-2xl gap-6 text-center sm:mt-12 sm:grid-cols-2 sm:gap-12">
            <div className="grid min-w-0 grid-rows-[auto_1fr]">
              <h2 className="text-base font-semibold">
                <Link href="/browse" className={headingLinkClassName}>
                  <span className="underline decoration-dashed underline-offset-4">
                    Learn by experimenting
                  </span>
                  <Icon
                    icon={externalLinkIcon}
                    width={14}
                    height={14}
                    aria-hidden="true"
                  />
                </Link>
              </h2>
              <p className="mt-2 w-full content-center text-sm leading-relaxed text-balance">
                Explore ideas through explanations and runnable code. Change an
                example, run it, and see how your changes affect the result. No
                account required.
              </p>
            </div>
            <div className="grid min-w-0 grid-rows-[auto_1fr]">
              <h2 className="text-base font-semibold">
                <Link href="/playgrounds/new" className={headingLinkClassName}>
                  <span className="underline decoration-dashed underline-offset-4">
                    Share what you know
                  </span>
                  <Icon
                    icon={externalLinkIcon}
                    width={14}
                    height={14}
                    aria-hidden="true"
                  />
                </Link>
              </h2>
              <p className="mt-2 w-full content-center text-sm leading-relaxed text-balance">
                Turn what you know into a playground others can explore. Write
                your explanation alongside runnable code, then publish it for
                readers to try and learn from.
              </p>
            </div>
          </div>
        </section>

        <LandingPreview />
      </div>
    </div>
  );
}
