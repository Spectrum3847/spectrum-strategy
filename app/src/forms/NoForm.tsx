export function NoForm({ season }: { season: number }) {
  return (
    <p className="notice" role="status">
      {`No ${season} form yet. A lead loads it in Settings.`}
    </p>
  );
}
