"use client";
import { usePathname } from "next/navigation";
import { ViewTransition } from "react";
import "./PageTransition.css";

interface PageTransitionProps {
  children: React.ReactNode;
}

export default function PageTransition({ children }: PageTransitionProps) {
  const pathname = usePathname();
  return (
    <ViewTransition
      key={pathname}
      name="page-content"
      default="page-fade"
      update="none"
    >
      {children}
    </ViewTransition>
  );
}
