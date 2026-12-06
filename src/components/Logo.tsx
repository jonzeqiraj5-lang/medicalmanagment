/** Original Kujdesi wordmark (not derived from any third-party logo). */
export function Logo({ className = "", light = false }: { className?: string; light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${light ? "text-white" : "text-primary"} ${className}`}>
      <svg viewBox="0 0 64 64" className="h-8 w-8" aria-hidden>
        <path d="M32 56C18 46 8 37 8 25.5 8 18 13.8 12 21 12c4.6 0 8.6 2.4 11 6 2.4-3.6 6.4-6 11-6 7.2 0 13 6 13 13.5C56 37 46 46 32 56z" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />
        <path d="M28.5 23h7v7h7v7h-7v7h-7v-7h-7v-7h7z" fill="currentColor" />
      </svg>
      <span className="text-[26px] font-medium tracking-tight">Kujdesi</span>
    </span>
  );
}
