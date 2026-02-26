const solc = require('solc');
const fs = require('fs');
const path = require('path');

// ─── Contract definitions ───
const contracts = [
  // Legacy SingleEditionNFT (kept for backward compatibility)
  {
    name: 'SingleEditionNFT',
    sourcePath: path.resolve(__dirname, '../frontend/src/contracts/SingleEditionNFT.sol'),
    outputPath: path.resolve(__dirname, '../frontend/src/contracts/SingleEditionNFT.json'),
    standalone: true // no imports
  },
  // New multi-edition contracts
  {
    name: 'SomiVerseEdition',
    sourcePath: path.resolve(__dirname, '../contracts/SomiVerseEdition.sol'),
    outputPath: path.resolve(__dirname, '../frontend/src/contracts/SomiVerseEdition.json'),
    standalone: true
  },
  {
    name: 'SomiVerseNFTFactory',
    sourcePath: path.resolve(__dirname, '../contracts/SomiVerseNFTFactory.sol'),
    outputPath: path.resolve(__dirname, '../frontend/src/contracts/SomiVerseNFTFactory.json'),
    standalone: false,
    // Factory imports SomiVerseEdition — provide both sources
    extraSources: {
      'SomiVerseEdition.sol': {
        content: fs.readFileSync(path.resolve(__dirname, '../contracts/SomiVerseEdition.sol'), 'utf8')
      }
    }
  }
];

function compileContract(contractDef) {
  console.log(`\nCompiling ${contractDef.name}...`);

  const source = fs.readFileSync(contractDef.sourcePath, 'utf8');
  const sourceFileName = path.basename(contractDef.sourcePath);

  const sources = {
    [sourceFileName]: { content: source },
    ...(contractDef.extraSources || {})
  };

  const input = {
    language: 'Solidity',
    sources,
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: {
        '*': { '*': ['abi', 'evm.bytecode.object'] }
      }
    }
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));

  if (output.errors) {
    const errors = output.errors.filter(e => e.severity === 'error');
    if (errors.length > 0) {
      console.error(`Compilation errors for ${contractDef.name}:`);
      errors.forEach(e => console.error(e.formattedMessage));
      process.exit(1);
    }
    // Show warnings
    const warnings = output.errors.filter(e => e.severity === 'warning');
    warnings.forEach(w => console.warn('  ⚠', w.message));
  }

  const contract = output.contracts[sourceFileName][contractDef.name];
  if (!contract) {
    console.error(`Contract ${contractDef.name} not found in ${sourceFileName}`);
    console.error('Available:', Object.keys(output.contracts[sourceFileName] || {}));
    process.exit(1);
  }

  const abi = contract.abi;
  const bytecode = '0x' + contract.evm.bytecode.object;

  const result = { abi, bytecode };
  fs.writeFileSync(contractDef.outputPath, JSON.stringify(result, null, 2));

  console.log(`  ✓ ${contractDef.name} compiled successfully`);
  console.log(`    ABI functions: ${abi.filter(a => a.type === 'function').map(a => a.name).join(', ')}`);
  console.log(`    Bytecode length: ${bytecode.length} chars`);
  console.log(`    Output: ${contractDef.outputPath}`);

  return result;
}

// ─── Compile all contracts ───
console.log('═══ SomiVerse Contract Compiler ═══');

const results = {};
for (const contractDef of contracts) {
  results[contractDef.name] = compileContract(contractDef);
}

console.log(`\n✓ All ${contracts.length} contracts compiled successfully!`);
