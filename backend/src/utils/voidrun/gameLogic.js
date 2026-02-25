import crypto from 'crypto';

/**
 * Calculate base multiplier for a row based on number of tiles
 * Formula: 1 / (1 - (1 / tiles))
 */
export function calculateBaseMultiplier(tiles) {
  if (tiles < 2) throw new Error('Row must have at least 2 tiles');
  return 1 / (1 - (1 / tiles));
}

/**
 * Calculate cumulative multiplier for a row
 * Multiplies base multiplier with all previous rows' base multipliers
 */
export function calculateCumulativeMultiplier(rowIndex, rowConfigs) {
  let cumulative = 1;
  for (let i = 0; i <= rowIndex; i++) {
    const baseMult = calculateBaseMultiplier(rowConfigs[i].tiles);
    cumulative *= baseMult;
  }
  return cumulative;
}

/**
 * Apply house edge (5% = 0.95 multiplier)
 */
export function applyHouseEdge(multiplier) {
  return multiplier * 0.95;
}

/**
 * Calculate multiplier for a specific row
 */
export function calculateRowMultiplier(rowIndex, rowConfigs) {
  const cumulative = calculateCumulativeMultiplier(rowIndex, rowConfigs);
  return applyHouseEdge(cumulative);
}

/**
 * Generate death tile index for a specific row using seed
 * According to provably fair documentation:
 * - hashSource: `${seed}-row${rowIndex}`
 * - Use SHA-256 hash
 * - Convert first 8 hex characters to number
 * - Use modulo to get position
 *
 * Note: seed may have 0x prefix, we handle both cases
 */
export function getDeathTileIndex(seed, rowIndex, totalTiles) {
  const cleanSeed = seed.startsWith('0x') ? seed.slice(2) : seed;
  const hashSource = `${cleanSeed}-row${rowIndex}`;
  const hash = crypto.createHash('sha256').update(hashSource).digest('hex');
  const numericHash = parseInt(hash.slice(0, 8), 16);
  return numericHash % totalTiles;
}

/**
 * Generate all death tiles for a game
 */
export function generateAllDeathTiles(seed, rowConfigs) {
  const deathTiles = [];

  for (let rowIndex = 0; rowIndex < rowConfigs.length; rowIndex++) {
    const totalTiles = rowConfigs[rowIndex].tiles;
    const deathTileIndex = getDeathTileIndex(seed, rowIndex, totalTiles);

    deathTiles.push({
      row: rowIndex,
      position: deathTileIndex,
      totalTiles: totalTiles,
    });
  }

  return deathTiles;
}

/**
 * Generate random row configuration
 * Each row has 2-7 tiles
 */
export function generateRandomRowConfigs(numRows = 25) {
  const configs = [];
  for (let i = 0; i < numRows; i++) {
    const tiles = Math.floor(Math.random() * 6) + 2; // 2-7 tiles
    configs.push({ tiles });
  }
  return configs;
}

/**
 * Create game configuration with multipliers (full format for display/API)
 */
export function createGameConfig(rowConfigs) {
  const rows = rowConfigs.map((config, index) => {
    const multiplier = calculateRowMultiplier(index, rowConfigs);
    return {
      tiles: config.tiles,
      multiplier: multiplier,
    };
  });

  return { rows };
}

/**
 * Compact gameConfig for contract (gas optimization): only tile counts.
 * Format: {"r":[5,6,7,...]}
 */
export function toCompactGameConfig(rowConfigs) {
  const r = rowConfigs.map((c) => (typeof c === 'object' && c != null && 'tiles' in c ? c.tiles : c));
  return JSON.stringify({ r });
}

/**
 * Parse gameConfig string (compact or legacy) to rowConfigs [{ tiles }].
 * - Compact: {"r":[5,6,...]} -> rowConfigs
 * - Legacy: {"rows":[{"tiles":5,"multiplier":1.2},...]} -> rowConfigs
 */
export function parseGameConfigToRowConfigs(gameConfigString) {
  if (!gameConfigString || typeof gameConfigString !== 'string') return [];
  let data;
  try {
    data = JSON.parse(gameConfigString);
  } catch {
    return [];
  }
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.r)) {
    return data.r.map((tiles) => ({ tiles: Number(tiles) || 2 }));
  }
  if (Array.isArray(data.rows)) {
    return data.rows.map((row) => ({
      tiles: Number(row?.tiles ?? row) || 2,
    }));
  }
  return [];
}

/**
 * Create commitment hash for provably fair
 * According to provably fair documentation:
 * - gameData: { version, rows, seed }
 * - rows: Array of row configurations with only { tiles } property
 * - seed: Random game seed (64-character hex string, without 0x prefix for hash)
 * - Returns: '0x' + SHA-256 hash
 */
export function createCommitmentHash(version, rows, seed) {
  const cleanRows = rows.map(row => {
    if (typeof row === 'number') {
      return { tiles: row };
    }
    if (typeof row === 'object' && row.tiles !== undefined) {
      return { tiles: row.tiles };
    }
    return { tiles: row };
  });

  const cleanSeed = seed.startsWith('0x') ? seed.slice(2) : seed;

  const gameData = JSON.stringify({
    version,
    rows: cleanRows,
    seed: cleanSeed,
  });

  return '0x' + crypto.createHash('sha256').update(gameData).digest('hex');
}

/**
 * Generate random game seed (64-character hex string)
 * According to provably fair documentation: crypto.randomBytes(32).toString('hex')
 * Note: We add 0x prefix for consistency with Ethereum, but the hash calculation uses raw hex
 */
export function generateGameSeed() {
  const seed = crypto.randomBytes(32).toString('hex');
  return '0x' + seed;
}

/**
 * Verify commitment hash
 */
export function verifyCommitmentHash(version, rows, seed, expectedHash) {
  const calculatedHash = createCommitmentHash(version, rows, seed);
  return calculatedHash.toLowerCase() === expectedHash.toLowerCase();
}
