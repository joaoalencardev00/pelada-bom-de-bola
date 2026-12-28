export function PageLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-background">
      <span
        role="status"
        aria-label="Carregando"
        className="size-8 animate-spin rounded-full border-[3px] border-border border-t-brand"
      />
    </div>
  )
}
