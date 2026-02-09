#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const archiver = require('archiver');

// Read version from package.json and generate manifest.json
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const version = pkg.version;

// Generate manifest.json from template with info from package.json
const manifestTemplate = JSON.parse(fs.readFileSync('manifest.template.json', 'utf8'));
const manifest = {
  version,
  //name: pkg.name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('-'),
  name: pkg.friendly_name,
  description: pkg.description,
  ...manifestTemplate,
};
fs.writeFileSync('manifest.json', JSON.stringify(manifest, null, 2) + '\n');
console.log(`Generated manifest.json (v${version})`);

// Create dist directory if it doesn't exist
if (!fs.existsSync('dist')) {
  fs.mkdirSync('dist');
}

// Files and directories to include in the XPI
const filesToInclude = [
  'background.js',
  'defaults.json',
  'manifest.json',
  'options.html',
  'options.js',
  'experiments'
];

// Output filename
const xpiName = `group-by-sort-5000-${version}.xpi`;
const xpiPath = path.join('dist', xpiName);

// Remove old XPI if it exists
if (fs.existsSync(xpiPath)) {
  fs.unlinkSync(xpiPath);
  console.log(`Removed old ${xpiName}`);
}

// Create XPI using archiver with STORE compression (no compression)
// This ensures maximum compatibility with Thunderbird
console.log('Creating XPI with archiver...');

const output = fs.createWriteStream(xpiPath);
const archive = archiver('zip', {
  zlib: { level: 0 } // No compression (STORE method)
});

output.on('close', function() {
  console.log(`\nSuccessfully created: ${xpiPath}`);
  console.log(`Size: ${(archive.pointer() / 1024).toFixed(2)} KB`);
});

archive.on('error', function(err) {
  console.error('Build failed:', err.message);
  process.exit(1);
});

archive.pipe(output);

// Add files to archive
for (const item of filesToInclude) {
  const itemPath = path.resolve(item);
  const stat = fs.statSync(itemPath);

  if (stat.isDirectory()) {
    archive.directory(itemPath, item);
  } else {
    archive.file(itemPath, { name: item });
  }
}

archive.finalize();
