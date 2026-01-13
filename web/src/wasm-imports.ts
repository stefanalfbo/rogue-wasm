type Stats = {
  hitpoints: number;
  max_hitpoints: number;
  moves: number;
};
export function stats_updated(stats: Stats): void {
  const hitPoints = document.getElementById("hitPoints");
  const maxHitPoints = document.getElementById("maxHitPoints");
  const moves = document.getElementById("moves");
  if (!hitPoints || !maxHitPoints || !moves) {
    return;
  }
  hitPoints.textContent = String(stats.hitpoints);
  maxHitPoints.textContent = String(stats.max_hitpoints);
  moves.textContent = String(stats.moves);
}
