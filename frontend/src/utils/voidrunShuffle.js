/**
 * VoidRun shuffle logic – runs entirely on the frontend.
 * Replicates the backend helpers: generateRandomRowConfigs, createGameConfig, toCompactGameConfig.
 */

/**
 * Calculate base multiplier for a row based on number of tiles.
 * Formula: 1 / (1 - (1 / tiles))
 */
function calculateBaseMultiplier(tiles) {
  if (tiles < 2) throw new Error('Row must have at least 2 tiles');
  return 1 / (1 - 1 / tiles);
}

/**
 * Calculate cumulative multiplier up to (and including) the given row index.
 */
function calculateCumulativeMultiplier(rowIndex, rowConfigs) {
  let cumulative = 1;
  for (let i = 0; i <= rowIndex; i++) {
    cumulative *= calculateBaseMultiplier(rowConfigs[i].tiles);
  }
  return cumulative;
}

/**
 * Apply house edge (5%).
 */
function applyHouseEdge(multiplier) {
  return multiplier * 0.95;
}

/**
 * Calculate the final (house-edge-applied) multiplier for a specific row.
 */
function calculateRowMultiplier(rowIndex, rowConfigs) {
  return applyHouseEdge(calculateCumulativeMultiplier(rowIndex, rowConfigs));
}

/**
 * Generate random row configurations. Each row has 2-7 tiles.
 * @param {number} numRows
 * @returns {{ tiles: number }[]}
 */
export function generateRandomRowConfigs(numRows = 25) {
  const configs = [];
  for (let i = 0; i < numRows; i++) {
    const tiles = Math.floor(Math.random() * 6) + 2; // 2-7
    configs.push({ tiles });
  }
  return configs;
}

/**
 * Build display-ready rows with multipliers from rowConfigs.
 * @param {{ tiles: number }[]} rowConfigs
 * @returns {{ rows: { tiles: number, multiplier: number }[] }}
 */
export function createGameConfig(rowConfigs) {
  const rows = rowConfigs.map((config, index) => ({
    tiles: config.tiles,
    multiplier: calculateRowMultiplier(index, rowConfigs),
  }));
  return { rows };
}

/**
 * Compact gameConfig string for the contract (gas-optimised): only tile counts.
 * Format: {"r":[5,6,7,...]}
 * @param {{ tiles: number }[]} rowConfigs
 * @returns {string}
 */
export function toCompactGameConfig(rowConfigs) {
  const r = rowConfigs.map((c) =>
    typeof c === 'object' && c != null && 'tiles' in c ? c.tiles : c,
  );
  return JSON.stringify({ r });
}

/**
 * One-call convenience: generate rowConfigs + derived data, matching the old backend response shape.
 * @param {number} numRows
 * @returns {{ rowConfigs: { tiles: number }[], gameConfig: string, rows: { tiles: number, multiplier: number }[] }}
 */
export function shuffle(numRows = 25) {
  const rowConfigs = generateRandomRowConfigs(numRows);
  const { rows } = createGameConfig(rowConfigs);
  const gameConfig = toCompactGameConfig(rowConfigs);
  return { rowConfigs, gameConfig, rows };
}
