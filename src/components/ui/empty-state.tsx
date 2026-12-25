export function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 grid justify-items-start gap-3 rounded-panel border border-dashed border-control-line p-6">
      <h2>{title}</h2>
      <p className="text-ink-muted">{children}</p>
    </div>
  );
}
