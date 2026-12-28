// Run with Node and sharp after changing the logo, launch colors or supported sizes.
const sharp = require('sharp');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const sizes = [
  [320,568,2], [375,667,2], [414,736,3], [375,812,3], [414,896,2],
  [414,896,3], [390,844,3], [393,852,3], [402,874,3], [420,912,3],
  [428,926,3], [430,932,3], [440,956,3]
];

async function build() {
  const directory = path.join(root, 'icons/startup');
  await fs.mkdir(directory, {recursive:true});
  const svg = await fs.readFile(path.join(root,'icons/wochentisch.svg'));
  const links = [];
  for (const [w,h,scale] of sizes) {
    const logo = await sharp(svg).resize(72*scale).png().toBuffer();
    for (const orientation of ['portrait','landscape']) {
      const [width,height] = orientation === 'portrait' ? [w*scale,h*scale] : [h*scale,w*scale];
      for (const [theme,background] of [['light','#F6F7FA'],['dark','#171B21']]) {
        const name = `${width}x${height}-${theme}.png`;
        await sharp({create:{width,height,channels:3,background}})
          .composite([{input:logo, left:Math.floor((width-72*scale)/2), top:Math.floor((height-72*scale)/2)}])
          .png({palette:true,colours:64,compressionLevel:9}).toFile(path.join(directory,name));
        const media = `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: ${orientation}) and (prefers-color-scheme: ${theme})`;
        links.push(`  <link rel="apple-touch-startup-image" media="${media}" href="./icons/startup/${name}" />`);
      }
    }
  }
  const file = path.join(root,'index.html');
  const html = await fs.readFile(file,'utf8');
  await fs.writeFile(file,html.replace(/<!-- iOS launch images -->[\s\S]*?<!-- end launch images -->/,
    '<!-- iOS launch images -->\n'+links.join('\n')+'\n  <!-- end launch images -->'));
}
build().catch(error=>{console.error(error);process.exitCode=1});
