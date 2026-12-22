export default function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-neutral-50" role="status" aria-label="Carregando página">
      <div className="h-2 w-40 overflow-hidden rounded-full bg-neutral-200">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-bronze" />
      </div>
    </main>
  );
}
