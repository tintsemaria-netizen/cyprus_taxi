import { onCyprusIsland } from '../home/claude/cyprus_taxi/src/lib/cyprus-island';
for (const [n, lat, lng] of [['A6 near Episkopi', 34.6745, 32.893], ['Episkopi village', 34.668, 32.906], ['Episkopi Cantonment', 34.665, 32.86], ['Sotira', 34.69, 32.875], ['Kolossi', 34.667, 32.935], ['Limassol', 34.68, 33.04]] as const)
  console.log(n, onCyprusIsland({ lat, lng }));
