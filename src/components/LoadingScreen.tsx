import { BrandMark } from './BrandMark';

export function LoadingScreen({ message = 'Loading AigoBuild…' }: { message?: string }) {
  return (
    <div className="min-h-screen bg-[#09090b] text-[#fafafa] flex flex-col items-center justify-center gap-4 px-6">
      <div className="w-12 h-12 rounded-2xl border border-zinc-800 bg-[#111113] flex items-center justify-center shadow-[0_12px_40px_-16px_rgba(0,0,0,0.8)]">
        <BrandMark size={24} />
      </div>
      <div className="text-center space-y-1">
        <p className="font-display text-sm font-semibold tracking-tight">AigoBuild</p>
        <p className="text-xs text-zinc-500">{message}</p>
      </div>
      <div className="w-32 h-0.5 rounded-full bg-zinc-800 overflow-hidden mt-1" aria-hidden="true">
        <div className="h-full w-1/2 bg-zinc-300 rounded-full animate-pulse" />
      </div>
    </div>
  );
}
