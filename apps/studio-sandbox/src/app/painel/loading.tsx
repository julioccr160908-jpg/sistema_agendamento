export default function PainelLoading() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="h-8 w-48 rounded-lg bg-neutral-200" />
        <div className="h-10 w-36 rounded-lg bg-neutral-200" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl border border-neutral-200 bg-white p-4" />
        ))}
      </div>
      <div className="h-64 rounded-xl border border-neutral-200 bg-white p-4" />
    </div>
  );
}
