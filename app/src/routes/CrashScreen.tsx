export function CrashScreen() {
  return (
    <main className="page">
      <h1>Something went wrong</h1>
      <p>This screen stopped working. Loading it again usually fixes it.</p>
      <div className="actions">
        <button
          type="button"
          className="btn primary"
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
        <a className="btn" href="/">
          Go to Now
        </a>
      </div>
    </main>
  );
}
