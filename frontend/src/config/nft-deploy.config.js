/**
 * NFT Deploy Configuration
 * Pre-compiled contracts for Somnia Mainnet deployment
 * 
 * Contracts:
 * - SomiVerseEdition: Multi-edition ERC-721 (Single/Limited/Open)
 * - SomiVerseNFTFactory: Factory + on-chain registry
 * - SingleEditionNFT: Legacy 1/1 contract (kept for backward compatibility)
 */

import { getNFTConfig } from './nft.config.js';

// Somnia Mainnet config (reuse from nft.config)
const nftConfig = getNFTConfig();

export const DEPLOY_CONFIG = {
  chainId: nftConfig.chainId,
  network: nftConfig.network,
  rpcUrl: nftConfig.rpcUrl,
  explorer: nftConfig.explorer,

  // Max file size: 10MB
  maxFileSize: 10 * 1024 * 1024,
  acceptedTypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif']
};

// ─── Factory Contract ───
export const FACTORY_CONTRACT_ADDRESS = '0xD9b333BB27319846770D04B273F697d5dA98fF51';

// Edition types
export const EDITION_TYPES = {
  SINGLE: 0,
  LIMITED: 1,
  OPEN: 2
};

export const EDITION_LABELS = {
  0: 'SINGLE EDITION (1/1)',
  1: 'LIMITED EDITION',
  2: 'OPEN EDITION'
};

// ─── SomiVerseNFTFactory ABI ───
export const FACTORY_ABI = [
  // deploy
  {
    inputs: [
      { internalType: 'string', name: 'name_', type: 'string' },
      { internalType: 'string', name: 'symbol_', type: 'string' },
      { internalType: 'string', name: 'tokenURI_', type: 'string' },
      { internalType: 'uint8', name: 'editionType_', type: 'uint8' },
      { internalType: 'uint256', name: 'maxSupply_', type: 'uint256' },
      { internalType: 'uint256', name: 'mintPrice_', type: 'uint256' }
    ],
    name: 'deploy',
    outputs: [{ internalType: 'address', name: 'contractAddress', type: 'address' }],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  // getCollectionCount
  {
    inputs: [],
    name: 'getCollectionCount',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  // getCollection
  {
    inputs: [{ internalType: 'uint256', name: 'id', type: 'uint256' }],
    name: 'getCollection',
    outputs: [
      {
        components: [
          { internalType: 'address', name: 'contractAddress', type: 'address' },
          { internalType: 'address', name: 'deployer', type: 'address' },
          { internalType: 'string', name: 'name', type: 'string' },
          { internalType: 'string', name: 'symbol', type: 'string' },
          { internalType: 'string', name: 'tokenURI', type: 'string' },
          { internalType: 'uint8', name: 'editionType', type: 'uint8' },
          { internalType: 'uint256', name: 'maxSupply', type: 'uint256' },
          { internalType: 'uint256', name: 'mintPrice', type: 'uint256' },
          { internalType: 'uint256', name: 'deployedAt', type: 'uint256' }
        ],
        internalType: 'struct SomiVerseNFTFactory.CollectionInfo',
        name: '',
        type: 'tuple'
      }
    ],
    stateMutability: 'view',
    type: 'function'
  },
  // getCollections (paginated)
  {
    inputs: [
      { internalType: 'uint256', name: 'offset', type: 'uint256' },
      { internalType: 'uint256', name: 'limit', type: 'uint256' }
    ],
    name: 'getCollections',
    outputs: [
      {
        components: [
          { internalType: 'address', name: 'contractAddress', type: 'address' },
          { internalType: 'address', name: 'deployer', type: 'address' },
          { internalType: 'string', name: 'name', type: 'string' },
          { internalType: 'string', name: 'symbol', type: 'string' },
          { internalType: 'string', name: 'tokenURI', type: 'string' },
          { internalType: 'uint8', name: 'editionType', type: 'uint8' },
          { internalType: 'uint256', name: 'maxSupply', type: 'uint256' },
          { internalType: 'uint256', name: 'mintPrice', type: 'uint256' },
          { internalType: 'uint256', name: 'deployedAt', type: 'uint256' }
        ],
        internalType: 'struct SomiVerseNFTFactory.CollectionInfo[]',
        name: 'result',
        type: 'tuple[]'
      },
      { internalType: 'uint256', name: 'total', type: 'uint256' }
    ],
    stateMutability: 'view',
    type: 'function'
  },
  // getCollectionsByDeployer
  {
    inputs: [{ internalType: 'address', name: 'deployer', type: 'address' }],
    name: 'getCollectionsByDeployer',
    outputs: [{ internalType: 'uint256[]', name: '', type: 'uint256[]' }],
    stateMutability: 'view',
    type: 'function'
  },
  // getDeployerCollectionCount
  {
    inputs: [{ internalType: 'address', name: 'deployer', type: 'address' }],
    name: 'getDeployerCollectionCount',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  // implementation (EIP-1167 logic contract address)
  {
    inputs: [],
    name: 'implementation',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function'
  },
  // Event
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'uint256', name: 'collectionId', type: 'uint256' },
      { indexed: true, internalType: 'address', name: 'contractAddress', type: 'address' },
      { indexed: true, internalType: 'address', name: 'deployer', type: 'address' },
      { indexed: false, internalType: 'string', name: 'name', type: 'string' },
      { indexed: false, internalType: 'uint8', name: 'editionType', type: 'uint8' },
      { indexed: false, internalType: 'uint256', name: 'maxSupply', type: 'uint256' },
      { indexed: false, internalType: 'uint256', name: 'mintPrice', type: 'uint256' }
    ],
    name: 'CollectionDeployed',
    type: 'event'
  }
];

// ─── SomiVerseEdition ABI (for minting from deployed collections) ───
export const EDITION_ABI = [
  // mint
  {
    inputs: [{ internalType: 'address', name: 'to', type: 'address' }],
    name: 'mint',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'payable',
    type: 'function'
  },
  // withdraw
  {
    inputs: [],
    name: 'withdraw',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  // views
  {
    inputs: [],
    name: 'name',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'symbol',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'totalSupply',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'maxSupply',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'mintPrice',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'editionType',
    outputs: [{ internalType: 'uint8', name: '', type: 'uint8' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'owner',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'tokenId', type: 'uint256' }],
    name: 'tokenURI',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'tokenId', type: 'uint256' }],
    name: 'ownerOf',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'address', name: 'addr', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'bytes4', name: 'interfaceId', type: 'bytes4' }],
    name: 'supportsInterface',
    outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
    stateMutability: 'pure',
    type: 'function'
  },
  // Transfer events
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'address', name: 'from', type: 'address' },
      { indexed: true, internalType: 'address', name: 'to', type: 'address' },
      { indexed: true, internalType: 'uint256', name: 'tokenId', type: 'uint256' }
    ],
    name: 'Transfer',
    type: 'event'
  }
];

// Pre-compiled SingleEditionNFT ABI (constructor + key functions)
export const SINGLE_EDITION_ABI = [
  // Constructor
  {
    inputs: [
      { internalType: 'string', name: 'name_', type: 'string' },
      { internalType: 'string', name: 'symbol_', type: 'string' },
      { internalType: 'string', name: 'tokenURI_', type: 'string' }
    ],
    stateMutability: 'nonpayable',
    type: 'constructor'
  },
  // Events
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'address', name: 'from', type: 'address' },
      { indexed: true, internalType: 'address', name: 'to', type: 'address' },
      { indexed: true, internalType: 'uint256', name: 'tokenId', type: 'uint256' }
    ],
    name: 'Transfer',
    type: 'event'
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'address', name: 'owner', type: 'address' },
      { indexed: true, internalType: 'address', name: 'approved', type: 'address' },
      { indexed: true, internalType: 'uint256', name: 'tokenId', type: 'uint256' }
    ],
    name: 'Approval',
    type: 'event'
  },
  // View functions
  {
    inputs: [],
    name: 'name',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'symbol',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [],
    name: 'totalSupply',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'pure',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'tokenId', type: 'uint256' }],
    name: 'tokenURI',
    outputs: [{ internalType: 'string', name: '', type: 'string' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'uint256', name: 'tokenId', type: 'uint256' }],
    name: 'ownerOf',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'address', name: 'owner', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function'
  },
  {
    inputs: [
      { internalType: 'address', name: 'to', type: 'address' },
      { internalType: 'uint256', name: 'tokenId', type: 'uint256' }
    ],
    name: 'approve',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  {
    inputs: [
      { internalType: 'address', name: 'from', type: 'address' },
      { internalType: 'address', name: 'to', type: 'address' },
      { internalType: 'uint256', name: 'tokenId', type: 'uint256' }
    ],
    name: 'transferFrom',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function'
  },
  {
    inputs: [{ internalType: 'bytes4', name: 'interfaceId', type: 'bytes4' }],
    name: 'supportsInterface',
    outputs: [{ internalType: 'bool', name: '', type: 'bool' }],
    stateMutability: 'pure',
    type: 'function'
  }
];

// Pre-compiled bytecode (Solidity 0.8.34, optimizer 200 runs)
export const SINGLE_EDITION_BYTECODE = '0x608060405234801561000f575f5ffd5b50604051610ed0380380610ed083398101604081905261002e9161016c565b5f610039848261028a565b506001610046838261028a565b506002610053828261028a565b507fa15bc60c955c405d20d9149c709e2460f1c2d9a497496a7f46004d1772c3054c80546001600160a01b031916339081179091555f818152600460205260408082206001908190559051909291907fddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef908290a4505050610348565b634e487b7160e01b5f52604160045260245ffd5b5f82601f8301126100f2575f5ffd5b81516001600160401b0381111561010b5761010b6100cf565b604051601f8201601f19908116603f011681016001600160401b0381118282101715610139576101396100cf565b604052818152838201602001851015610150575f5ffd5b8160208501602083015e5f918101602001919091529392505050565b5f5f5f6060848603121561017e575f5ffd5b83516001600160401b03811115610193575f5ffd5b61019f868287016100e3565b602086015190945090506001600160401b038111156101bc575f5ffd5b6101c8868287016100e3565b604086015190935090506001600160401b038111156101e5575f5ffd5b6101f1868287016100e3565b9150509250925092565b600181811c9082168061020f57607f821691505b60208210810361022d57634e487b7160e01b5f52602260045260245ffd5b50919050565b601f821115610285578282111561028557805f5260205f20601f840160051c602085101561025e57505f5b90810190601f840160051c035f5b81811015610281575f8382015560010161026c565b5050505b505050565b81516001600160401b038111156102a3576102a36100cf565b6102b7816102b184546101fb565b84610233565b6020601f8211600181146102e9575f83156102d25750848201515b5f19600385901b1c1916600184901b178455610341565b5f84815260208120601f198516915b8281101561031857878501518255602094850194600190920191016102f8565b508482101561033557868401515f19600387901b60f8161c191681555b505060018360011b0184555b5050505050565b610b7b806103555f395ff3fe608060405234801561000f575f5ffd5b50600436106100e5575f3560e01c80636352211e11610088578063a22cb46511610063578063a22cb465146101cb578063b88d4fde146101de578063c87b56dd146101f1578063e985e9c514610204575f5ffd5b80636352211e1461019d57806370a08231146101b057806395d89b41146101c3575f5ffd5b8063095ea7b3116100c3578063095ea7b31461015157806318160ddd1461016657806323b872dd1461017757806342842e0e1461018a575f5ffd5b806301ffc9a7146100e957806306fdde0314610111578063081812fc14610126575b5f5ffd5b6100fc6100f736600461083a565b61023f565b60405190151581526020015b60405180910390f35b610119610290565b6040516101089190610868565b61013961013436600461089d565b61031b565b6040516001600160a01b039091168152602001610108565b61016461015f3660046108cf565b610372565b005b60015b604051908152602001610108565b6101646101853660046108f7565b61044f565b6101646101983660046108f7565b610646565b6101396101ab36600461089d565b610656565b6101696101be366004610931565b61068a565b6101196106eb565b6101646101d936600461094a565b6106f8565b6101646101ec366004610997565b610763565b6101196101ff36600461089d565b610774565b6100fc610212366004610a74565b6001600160a01b039182165f90815260066020908152604080832093909416825291909152205460ff1690565b5f6380ac58cd60e01b6001600160e01b03198316148061026f57506301ffc9a760e01b6001600160e01b03198316145b8061028a5750635b5e139f60e01b6001600160e01b03198316145b92915050565b5f805461029c90610aa5565b80601f01602080910402602001604051908101604052809291908181526020018280546102c890610aa5565b80156103135780601f106102ea57610100808354040283529160200191610313565b820191905f5260205f20905b8154815290600101906020018083116102f657829003601f168201915b505050505081565b5f818152600360205260408120546001600160a01b03166103575760405162461bcd60e51b815260040161034e90610add565b60405180910390fd5b505f908152600560205260409020546001600160a01b031690565b5f61037c82610656565b9050336001600160a01b03821614806103b757506001600160a01b0381165f90815260066020908152604080832033845290915290205460ff165b6103f45760405162461bcd60e51b815260206004820152600e60248201526d139bdd08185d5d1a1bdc9a5e995960921b604482015260640161034e565b5f8281526005602052604080822080546001600160a01b0319166001600160a01b0387811691821790925591518593918516917f8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b92591a4505050565b5f818152600360205260409020546001600160a01b038481169116146104a35760405162461bcd60e51b81526020600482015260096024820152682737ba1037bbb732b960b91b604482015260640161034e565b6001600160a01b0382166104e85760405162461bcd60e51b815260206004820152600c60248201526b5a65726f206164647265737360a01b604482015260640161034e565b336001600160a01b038416148061051457505f818152600560205260409020546001600160a01b031633145b8061054157506001600160a01b0383165f90815260066020908152604080832033845290915290205460ff165b61057e5760405162461bcd60e51b815260206004820152600e60248201526d139bdd08185d5d1a1bdc9a5e995960921b604482015260640161034e565b6001600160a01b0383165f9081526004602052604081208054600192906105a6908490610b1f565b90915550506001600160a01b0382165f9081526004602052604081208054600192906105d3908490610b32565b90915550505f81815260036020908152604080832080546001600160a01b038088166001600160a01b031992831681179093556005909452828520805490911690559051849391928716917fddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef91a4505050565b61065183838361044f565b505050565b5f818152600360205260408120546001600160a01b03168061028a5760405162461bcd60e51b815260040161034e90610add565b5f6001600160a01b0382166106d05760405162461bcd60e51b815260206004820152600c60248201526b5a65726f206164647265737360a01b604482015260640161034e565b506001600160a01b03165f9081526004602052604090205490565b6001805461029c90610aa5565b335f8181526006602090815260408083206001600160a01b03871680855290835292819020805460ff191686151590811790915590519081529192917f17307eab39ab6107e8899845ad3d59bd9653f200f220920489ca2b5937696c31910160405180910390a35050565b61076e84848461044f565b50505050565b5f818152600360205260409020546060906001600160a01b03166107aa5760405162461bcd60e51b815260040161034e90610add565b600280546107b790610aa5565b80601f01602080910402602001604051908101604052809291908181526020018280546107e390610aa5565b801561082e5780601f106108055761010080835404028352916020019161082e565b820191905f5260205f20905b81548152906001019060200180831161081157829003601f168201915b50505050509050919050565b5f6020828403121561084a575f5ffd5b81356001600160e01b031981168114610861575f5ffd5b9392505050565b602081525f82518060208401528060208501604085015e5f604082850101526040601f19601f83011684010191505092915050565b5f602082840312156108ad575f5ffd5b5035919050565b80356001600160a01b03811681146108ca575f5ffd5b919050565b5f5f604083850312156108e0575f5ffd5b6108e9836108b4565b946020939093013593505050565b5f5f5f60608486031215610909575f5ffd5b610912846108b4565b9250610920602085016108b4565b929592945050506040919091013590565b5f60208284031215610941575f5ffd5b610861826108b4565b5f5f6040838503121561095b575f5ffd5b610964836108b4565b915060208301358015158114610978575f5ffd5b809150509250929050565b634e487b7160e01b5f52604160045260245ffd5b5f5f5f5f608085870312156109aa575f5ffd5b6109b3856108b4565b93506109c1602086016108b4565b925060408501359150606085013567ffffffffffffffff8111156109e3575f5ffd5b8501601f810187136109f3575f5ffd5b803567ffffffffffffffff811115610a0d57610a0d610983565b604051601f8201601f19908116603f0116810167ffffffffffffffff81118282101715610a3c57610a3c610983565b604052818152828201602001891015610a53575f5ffd5b816020840160208301375f6020838301015280935050505092959194509250565b5f5f60408385031215610a85575f5ffd5b610a8e836108b4565b9150610a9c602084016108b4565b90509250929050565b600181811c90821680610ab957607f821691505b602082108103610ad757634e487b7160e01b5f52602260045260245ffd5b50919050565b602080825260149082015273151bdad95b88191bd95cc81b9bdd08195e1a5cdd60621b604082015260600190565b634e487b7160e01b5f52601160045260245ffd5b8181038181111561028a5761028a610b0b565b8082018082111561028a5761028a610b0b56fea26469706673582212200b6561b57a99f284ecdd566809bdf9a4ccdf63e8a90eaf5278dfd976351d41ce64736f6c63430008220033';
