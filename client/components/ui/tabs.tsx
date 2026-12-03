"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "@/lib/utils";

interface TabsTriggerProps extends React.ComponentProps<
  typeof TabsPrimitive.Trigger
> {
  className?: string;
}

interface TabsListProps extends React.ComponentProps<
  typeof TabsPrimitive.List
> {
  className?: string;
}

interface TabsContentProps extends React.ComponentProps<
  typeof TabsPrimitive.Content
> {
  className?: string;
}

const Tabs = TabsPrimitive.Root;

function TabsList({ className, ...props }: TabsListProps) {
  return (
    <TabsPrimitive.List
      className={cn(
        "inline-flex h-7 items-center justify-center rounded-md bg-muted p-0.5 text-muted-foreground pointer-coarse:h-auto pointer-coarse:min-h-9",
        className,
      )}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "inline-flex min-h-6 cursor-pointer items-center justify-center rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap ring-offset-background transition-[opacity,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=active]:shadow motion-reduce:transition-none pointer-coarse:min-h-8",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: TabsContentProps) {
  return (
    <TabsPrimitive.Content
      className={cn(
        "mt-2 ring-offset-background transition-shadow duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
