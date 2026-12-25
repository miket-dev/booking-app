export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-page px-4 pt-6 pb-18 lg:pt-8">
      <div className="mx-auto max-w-form border-line sm:mt-6 sm:rounded-panel sm:border sm:bg-surface sm:p-8 sm:shadow-panel">
        {children}
      </div>
    </main>
  );
}
