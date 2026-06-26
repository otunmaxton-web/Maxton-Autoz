"use client";
/**
 * Reusable UI primitives for loading / error / empty states.
 *
 * Wire these into dashboard + admin routes that fetch data so users see
 * deterministic skeletons + friendly empties instead of layout jank.
 */
import React from "react";

/* ---------- Skeleton ---------- */

export function Skeleton({ className = "", width, height }: { className?: string; width?: string | number; height?: string | number }) {
  return (
    <div
      className={`animate-pulse rounded-md bg-ink-100 ${className}`}
      style={{
        width: typeof width === "number" ? `${width}px` : width,
        height: typeof height === "number" ? `${height}px` : height,
      }}
    />
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-2xl border border-ink-100 p-5 space-y-3">
      <Skeleton height={20} className="w-1/2" />
      <Skeleton height={14} className="w-full" />
      <Skeleton height={14} className="w-3/4" />
      <div className="flex gap-2 pt-2">
        <Skeleton height={32} className="w-20" />
        <Skeleton height={32} className="w-24" />
      </div>
    </div>
  );
}

export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  );
}

/* ---------- Empty state ---------- */

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-10 text-center">
      {icon ? <div className="mx-auto mb-3 text-ink-400">{icon}</div> : null}
      <h3 className="font-display text-lg font-bold text-navy">{title}</h3>
      {description ? <p className="mt-2 text-sm text-ink-500">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/* ---------- Error boundary ---------- */

type EBState = { hasError: boolean; error?: Error };

export class ErrorBoundary extends React.Component<{ fallback?: React.ReactNode; children: React.ReactNode }, EBState> {
  state: EBState = { hasError: false };
  static getDerivedStateFromError(error: Error): EBState {
    return { hasError: true, error };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error("[ErrorBoundary] caught:", error, info.componentStack);
  }
  reset = () => this.setState({ hasError: false, error: undefined });
  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback;
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
        <h3 className="font-display text-lg font-bold text-red-700">Something went wrong</h3>
        <p className="mt-2 text-sm text-red-600">{this.state.error?.message ?? "Unexpected error."}</p>
        <button
          onClick={this.reset}
          className="mt-4 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
        >
          Try again
        </button>
      </div>
    );
  }
}
