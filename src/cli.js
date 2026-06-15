#!/usr/bin/env node

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const DEFAULT_COLOR_INPUT = '#ffffff';
const DEFAULT_TOLERANCE = 0;
const MAX_RGB_DISTANCE_SQUARED = 3 * 255 ** 2;

const HELP = `
Usage:
  image-transparent <input> [output] [color] [tolerance]
  image-transparent <input> [output] --color <color> [--tolerance <0-100>] [--border-connected]

Examples:
  image-transparent input.png
  image-transparent input.png 15
  image-transparent input.png output.png
  image-transparent input.png output.png --color "#ffffff"
  image-transparent input.png output.png "#ffffff"
  image-transparent input.png "#ffffff"
  image-transparent input.png output.png --color "255,255,255"
  image-transparent input.png output.png --color "rgb(255, 255, 255)" --tolerance 8
  image-transparent input.png output.png "#ffffff" 35
  image-transparent input.png output.png --border-connected

Defaults:
  output           <input-name>-transparent.png
  color            #ffffff
  tolerance        0

Options:
  -c, --color       Color to make transparent. Supports #fff, #ffffff,
                   255,255,255, and rgb(255,255,255). Default: #ffffff.
  -t, --tolerance   Similarity range from 0 to 100. 0 matches only the exact
                   color, and 100 matches every color. Default: 0.
      --border-connected
      --edge-only   Only make matching pixels transparent when they are connected
                   to the image border by up/down/left/right neighbors.
  -h, --help        Show this help message.
`.trim();

function parseArgs(argv) {
  const options = {
    borderConnected: false,
    tolerance: DEFAULT_TOLERANCE,
    hasTolerance: false
  };
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }

    if (token === '-h' || token === '--help') {
      return { help: true };
    }

    if (token === '--border-connected' || token === '--edge-only') {
      options.borderConnected = true;
      continue;
    }

    if (token === '-c' || token === '--color') {
      options.color = readOptionValue(argv, i, token);
      i += 1;
      continue;
    }

    if (token.startsWith('--color=')) {
      options.color = token.slice('--color='.length);
      continue;
    }

    if (token === '-t' || token === '--tolerance') {
      options.tolerance = parseTolerance(readOptionValue(argv, i, token));
      options.hasTolerance = true;
      i += 1;
      continue;
    }

    if (token.startsWith('--tolerance=')) {
      options.tolerance = parseTolerance(token.slice('--tolerance='.length));
      options.hasTolerance = true;
      continue;
    }

    if (token.startsWith('-')) {
      throw new Error(`Unknown option: ${token}`);
    }

    positional.push(token);
  }

  if (positional.length === 0) {
    throw new Error('Input file is required.');
  }

  if (positional.length > 4) {
    throw new Error('Too many arguments.');
  }

  const input = positional[0];
  let output;
  let color = options.color;
  const extras = positional.slice(1);

  if (!options.hasTolerance && extras.length > 0 && isToleranceInput(extras[extras.length - 1])) {
    options.tolerance = parseTolerance(extras.pop());
  }

  if (extras.length > 2) {
    throw new Error('Too many arguments.');
  }

  if (extras.length === 1) {
    if (!color && isColorInput(extras[0])) {
      color = extras[0];
    } else {
      output = extras[0];
    }
  }

  if (extras.length === 2) {
    output = extras[0];

    if (color) {
      throw new Error('Unexpected extra color argument because --color was already provided.');
    }

    color = extras[1];
  }

  return {
    input,
    output: output || getDefaultOutputPath(input),
    borderConnected: options.borderConnected,
    color: parseColor(color || DEFAULT_COLOR_INPUT),
    tolerance: options.tolerance
  };
}

function readOptionValue(argv, index, optionName) {
  const value = argv[index + 1];

  if (!value || value.startsWith('-')) {
    throw new Error(`${optionName} requires a value.`);
  }

  return value;
}

function parseTolerance(value) {
  const tolerance = Number(value);

  if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 100) {
    throw new Error('Tolerance must be a number from 0 to 100.');
  }

  return tolerance;
}

function parseColor(value) {
  const color = String(value).trim();
  const shortHex = /^#?([0-9a-f]{3})$/i.exec(color);
  const longHex = /^#?([0-9a-f]{6})$/i.exec(color);
  const rgbFunction = /^rgba?\((.+)\)$/i.exec(color);

  if (shortHex) {
    const [r, g, b] = shortHex[1].split('').map((part) => parseInt(part + part, 16));
    return { r, g, b };
  }

  if (longHex) {
    const hex = longHex[1];
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16)
    };
  }

  if (rgbFunction) {
    return parseRgbParts(rgbFunction[1].split(','));
  }

  if (color.includes(',')) {
    return parseRgbParts(color.split(','));
  }

  throw new Error(`Invalid color format: ${value}`);
}

function isColorInput(value) {
  try {
    parseColor(value);
    return true;
  } catch (_error) {
    return false;
  }
}

function isToleranceInput(value) {
  try {
    parseTolerance(value);
    return true;
  } catch (_error) {
    return false;
  }
}

function parseRgbParts(parts) {
  if (parts.length < 3) {
    throw new Error('RGB color needs three values.');
  }

  const [r, g, b] = parts.slice(0, 3).map((part) => Number(String(part).trim()));
  const rgb = { r, g, b };

  for (const [name, component] of Object.entries(rgb)) {
    if (!Number.isInteger(component) || component < 0 || component > 255) {
      throw new Error(`RGB ${name} value must be an integer from 0 to 255.`);
    }
  }

  return rgb;
}

function assertCanWriteAlpha(output) {
  const extension = path.extname(output).toLowerCase();

  if (extension === '.jpg' || extension === '.jpeg') {
    throw new Error('JPG/JPEG files cannot store transparency. Use PNG, WebP, AVIF, or TIFF output.');
  }
}

function assertInputExists(input) {
  if (!input) {
    throw new Error('Input file is required.');
  }

  if (!fs.existsSync(input)) {
    throw new Error(`Input file does not exist: ${input}`);
  }
}

function getDefaultOutputPath(input) {
  const parsed = path.parse(input);
  return path.join(parsed.dir, `${parsed.name}-transparent.png`);
}

function normalizeColor(color) {
  if (!color) {
    return parseColor(DEFAULT_COLOR_INPUT);
  }

  if (typeof color === 'string') {
    return parseColor(color);
  }

  const rgb = { r: color.r, g: color.g, b: color.b };

  for (const [name, component] of Object.entries(rgb)) {
    if (!Number.isInteger(component) || component < 0 || component > 255) {
      throw new Error(`RGB ${name} value must be an integer from 0 to 255.`);
    }
  }

  return rgb;
}

function isColorMatch(data, index, target, tolerance) {
  if (tolerance >= 100) {
    return true;
  }

  const redDistance = data[index] - target.r;
  const greenDistance = data[index + 1] - target.g;
  const blueDistance = data[index + 2] - target.b;
  const distanceSquared = redDistance ** 2 + greenDistance ** 2 + blueDistance ** 2;
  const allowedRatio = tolerance / 100;
  const allowedDistanceSquared = MAX_RGB_DISTANCE_SQUARED * allowedRatio ** 2;

  return distanceSquared <= allowedDistanceSquared;
}

function makeAllMatchingPixelsTransparent(data, info, targetColor, tolerance) {
  let changedPixels = 0;

  for (let index = 0; index < data.length; index += info.channels) {
    if (isColorMatch(data, index, targetColor, tolerance)) {
      data[index + 3] = 0;
      changedPixels += 1;
    }
  }

  return changedPixels;
}

function makeBorderConnectedPixelsTransparent(data, info, targetColor, tolerance) {
  const pixelCount = info.width * info.height;
  const visited = new Uint8Array(pixelCount);
  const queue = new Uint32Array(pixelCount);
  let head = 0;
  let tail = 0;
  let changedPixels = 0;

  const tryEnqueue = (pixelIndex) => {
    if (visited[pixelIndex]) {
      return;
    }

    const dataIndex = pixelIndex * info.channels;

    if (!isColorMatch(data, dataIndex, targetColor, tolerance)) {
      return;
    }

    visited[pixelIndex] = 1;
    queue[tail] = pixelIndex;
    tail += 1;
  };

  for (let x = 0; x < info.width; x += 1) {
    tryEnqueue(x);
    tryEnqueue((info.height - 1) * info.width + x);
  }

  for (let y = 1; y < info.height - 1; y += 1) {
    tryEnqueue(y * info.width);
    tryEnqueue(y * info.width + info.width - 1);
  }

  while (head < tail) {
    const pixelIndex = queue[head];
    head += 1;

    const dataIndex = pixelIndex * info.channels;
    data[dataIndex + 3] = 0;
    changedPixels += 1;

    const x = pixelIndex % info.width;
    const y = Math.floor(pixelIndex / info.width);

    if (x > 0) {
      tryEnqueue(pixelIndex - 1);
    }

    if (x < info.width - 1) {
      tryEnqueue(pixelIndex + 1);
    }

    if (y > 0) {
      tryEnqueue(pixelIndex - info.width);
    }

    if (y < info.height - 1) {
      tryEnqueue(pixelIndex + info.width);
    }
  }

  return changedPixels;
}

async function makeTransparent({
  input,
  output,
  borderConnected = false,
  color,
  tolerance = DEFAULT_TOLERANCE
}) {
  assertInputExists(input);
  const outputPath = output || getDefaultOutputPath(input);
  const targetColor = normalizeColor(color);
  const normalizedTolerance = parseTolerance(tolerance);

  assertCanWriteAlpha(outputPath);

  const { data, info } = await sharp(input, { failOn: 'none' })
    .rotate()
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const changedPixels = borderConnected
    ? makeBorderConnectedPixelsTransparent(data, info, targetColor, normalizedTolerance)
    : makeAllMatchingPixelsTransparent(data, info, targetColor, normalizedTolerance);

  await sharp(data, {
    raw: {
      width: info.width,
      height: info.height,
      channels: info.channels
    }
  }).toFile(outputPath);

  return {
    changedPixels,
    width: info.width,
    height: info.height,
    output: outputPath,
    borderConnected,
    color: targetColor
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(HELP);
    return;
  }

  const result = await makeTransparent(options);
  console.log(`Saved: ${result.output}`);
  console.log(`Changed pixels: ${result.changedPixels} / ${result.width * result.height}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Error: ${error.message}`);
    console.error('');
    console.error(HELP);
    process.exitCode = 1;
  });
}

module.exports = {
  DEFAULT_COLOR_INPUT,
  getDefaultOutputPath,
  makeTransparent,
  parseArgs,
  parseColor,
  parseTolerance
};
