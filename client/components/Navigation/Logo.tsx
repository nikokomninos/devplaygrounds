import Link from "next/link";

/**
 * Displays the site name as a link to the home page
 */
export default function Logo() {
  return (
    <Link
      href="/"
      className="text-lg font-bold duration-75 ease-linear select-none hover:opacity-85"
    >
      devplaygrounds
    </Link>
  );
}
