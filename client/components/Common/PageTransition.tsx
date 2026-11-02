import { ViewTransition } from "react";
import "./PageTransition.css";

interface PageTransitionProps {
  children: React.ReactNode;
}

export default function PageTransition({ children }: PageTransitionProps) {
  return (
    <ViewTransition name="page-content" default="page-fade">
      {children}
    </ViewTransition>
  );
}
