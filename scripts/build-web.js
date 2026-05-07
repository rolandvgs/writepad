const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const webDir = path.join(root, 'www');
const filesToCopy = ['index.html', 'styles.css', 'app.js'];

if (!fs.existsSync(webDir)) {
  fs.mkdirSync(webDir, { recursive: true });
}

for (const fileName of filesToCopy) {
  const source = path.join(root, fileName);
  const target = path.join(webDir, fileName);

  if (!fs.existsSync(source)) {
    throw new Error(`Missing source file: ${fileName}`);
  }

  fs.copyFileSync(source, target);
}

console.log('Web assets copied to www/.');
