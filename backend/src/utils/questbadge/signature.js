import { ethers } from 'ethers';

/**
 * Create signature for Somnia Quest Badge mint.
 *
 * Solidity expects:
 * messageHash = keccak256(abi.encode(
 *   "SomniaQuestBadge:mint",
 *   contractAddress,
 *   chainId,
 *   minter,
 *   deadline
 * ));
 * prefixedHash = keccak256("\x19Ethereum Signed Message:\n32" + messageHash);
 */
export async function createQuestBadgeMintSignature(
  signer,
  contractAddress,
  chainId,
  minter,
  deadline
) {
  const messageHash = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ['string', 'address', 'uint256', 'address', 'uint256'],
      ['SomniaQuestBadge:mint', contractAddress, BigInt(chainId), minter, BigInt(deadline)]
    )
  );

  const prefix = "\x19Ethereum Signed Message:\n32";
  const prefixedHash = ethers.solidityPackedKeccak256(
    ['string', 'bytes32'],
    [prefix, messageHash]
  );

  const sig = signer.signingKey.sign(prefixedHash);
  return sig.serialized;
}

