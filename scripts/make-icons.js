const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// A teal square with a white "P", drawn as a shape so it needs no fonts
const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0F766E"/>
  <path fill="#fff" fill-rule="evenodd"
    d="M176 120H290C350 120 392 160 392 218C392 276 350 316 290 316H248V392H176Z
       M248 182V254H286C306 254 320 240 320 218C320 196 306 182 286 182Z"/>
</svg>`;

const outDir = path.join(__dirname, '../public/icons');
fs.mkdirSync(outDir, { recursive: true });

const icons = [
    ['icon-192.png', 192],
    ['icon-512.png', 512],
    ['icon-maskable-512.png', 512],
    ['apple-touch-icon.png', 180],
];

(async () => {
    for (const [name, size] of icons) {
        await sharp(Buffer.from(svg)).resize(size, size).png().toFile(path.join(outDir, name));
        console.log('Created', name);
    }
})();