import Link from "next/link";

/**
 * Displays the site name as a link to the home page
 */
export default function Logo() {
  return (
    <Link
      href="/"
      className="inline-flex items-center gap-1 text-lg font-bold transition-opacity duration-75 ease-linear select-none hover:opacity-85 focus-visible:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring motion-reduce:transition-none"
    >
      <span
        aria-hidden="true"
        className="size-6 shrink-0 bg-current mask-[url(/icon.svg)] mask-contain mask-center mask-no-repeat"
      />
      devplaygrounds
    </Link>
  );
}
