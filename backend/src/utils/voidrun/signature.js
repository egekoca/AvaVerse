import { ethers } from 'ethers';

/**
 * Create signature for game creation
 */
export async function createGameCreationSignature(
  signer,
  messagePrefix,
  preliminaryGameId,
  gameSeedHash,
  algoVersion,
  gameConfig,
  playerAddress,
  betAmount,
  deadline
) {
  const messageHash = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['string', 'string', 'bytes32', 'string', 'string', 'address', 'uint256', 'uint256'],
      [
        messagePrefix + ':createGame',
        preliminaryGameId,
        gameSeedHash,
        algoVersion,
        gameConfig,
        playerAddress,
        betAmount,
        deadline,
      ]
    )
  );

  const prefix = "\x19Ethereum Signed Message:\n32";
  const prefixedHash = ethers.solidityPackedKeccak256(
    ["string", "bytes32"],
    [prefix, messageHash]
  );

  const sig = signer.signingKey.sign(prefixedHash);
  return sig.serialized;
}

/**
 * Create signature for cash out
 */
export async function createCashOutSignature(
  signer,
  messagePrefix,
  onChainGameId,
  payoutAmount,
  gameState,
  gameSeed,
  deadline
) {
  const messageHash = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['string', 'uint256', 'uint256', 'string', 'string', 'uint256'],
      [
        messagePrefix + ':cashOut',
        onChainGameId,
        payoutAmount,
        gameState,
        gameSeed,
        deadline,
      ]
    )
  );

  const prefix = "\x19Ethereum Signed Message:\n32";
  const prefixedHash = ethers.solidityPackedKeccak256(
    ["string", "bytes32"],
    [prefix, messageHash]
  );

  const sig = signer.signingKey.sign(prefixedHash);
  return sig.serialized;
}

/**
 * Create signature for mark game as lost
 */
export async function createMarkGameAsLostSignature(
  signer,
  messagePrefix,
  onChainGameId,
  gameState,
  gameSeed,
  deadline
) {
  const messageHash = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['string', 'uint256', 'string', 'string', 'uint256'],
      [
        messagePrefix + ':markGameAsLost',
        onChainGameId,
        gameState,
        gameSeed,
        deadline,
      ]
    )
  );

  const prefix = "\x19Ethereum Signed Message:\n32";
  const prefixedHash = ethers.solidityPackedKeccak256(
    ["string", "bytes32"],
    [prefix, messageHash]
  );

  const sig = signer.signingKey.sign(prefixedHash);
  return sig.serialized;
}
