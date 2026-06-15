'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { getDefaultOutputPath, makeTransparent, parseArgs } = require('../src/cli');

async function run() {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'image-transparent-'));
  const input = path.join(tempDir, 'input.png');
  const output = getDefaultOutputPath(input);
  const outputNear = path.join(tempDir, 'near.png');
  const outputAll = path.join(tempDir, 'all.png');
  const borderInput = path.join(tempDir, 'border-input.png');
  const outputBorder = path.join(tempDir, 'border.png');

  const pixels = Buffer.from([
    255, 255, 255, 255,
    250, 250, 250, 255,
    0, 255, 0, 255
  ]);

  await sharp(pixels, {
    raw: {
      width: 3,
      height: 1,
      channels: 4
    }
  }).png().toFile(input);

  const result = await makeTransparent({
    input
  });

  const { data } = await sharp(output).raw().toBuffer({ resolveWithObject: true });

  assert.equal(result.changedPixels, 1);
  assert.equal(result.output, output);
  assert.deepEqual(result.color, { r: 255, g: 255, b: 255 });
  assert.equal(data[3], 0);
  assert.equal(data[7], 255);
  assert.equal(data[11], 255);

  const nearResult = await makeTransparent({
    input,
    output: outputNear,
    tolerance: 2
  });
  const { data: nearData } = await sharp(outputNear).raw().toBuffer({ resolveWithObject: true });

  assert.equal(nearResult.changedPixels, 2);
  assert.equal(nearData[3], 0);
  assert.equal(nearData[7], 0);
  assert.equal(nearData[11], 255);

  const allResult = await makeTransparent({
    input,
    output: outputAll,
    tolerance: 100
  });
  const { data: allData } = await sharp(outputAll).raw().toBuffer({ resolveWithObject: true });

  assert.equal(allResult.changedPixels, 3);
  assert.equal(allData[3], 0);
  assert.equal(allData[7], 0);
  assert.equal(allData[11], 0);

  const borderPixels = Buffer.from([
    255, 255, 255, 255,
    0, 255, 0, 255,
    255, 255, 255, 255,
    0, 255, 0, 255,
    255, 255, 255, 255,
    0, 255, 0, 255,
    255, 255, 255, 255,
    0, 255, 0, 255,
    255, 255, 255, 255
  ]);

  await sharp(borderPixels, {
    raw: {
      width: 3,
      height: 3,
      channels: 4
    }
  }).png().toFile(borderInput);

  const borderResult = await makeTransparent({
    input: borderInput,
    output: outputBorder,
    borderConnected: true
  });
  const { data: borderData } = await sharp(outputBorder).raw().toBuffer({ resolveWithObject: true });
  const alphaAt = (pixelIndex) => borderData[pixelIndex * 4 + 3];

  assert.equal(borderResult.changedPixels, 4);
  assert.equal(alphaAt(0), 0);
  assert.equal(alphaAt(2), 0);
  assert.equal(alphaAt(4), 255);
  assert.equal(alphaAt(6), 0);
  assert.equal(alphaAt(8), 0);

  const inputOnlyArgs = parseArgs(['photo.jpg']);
  assert.equal(inputOnlyArgs.output, 'photo-transparent.png');
  assert.equal(inputOnlyArgs.borderConnected, false);
  assert.deepEqual(inputOnlyArgs.color, { r: 255, g: 255, b: 255 });
  assert.equal(inputOnlyArgs.tolerance, 0);

  const colorOnlyArgs = parseArgs(['photo.jpg', '#00ff00']);
  assert.equal(colorOnlyArgs.output, 'photo-transparent.png');
  assert.deepEqual(colorOnlyArgs.color, { r: 0, g: 255, b: 0 });

  const toleranceOnlyArgs = parseArgs(['photo.jpg', '20']);
  assert.equal(toleranceOnlyArgs.output, 'photo-transparent.png');
  assert.deepEqual(toleranceOnlyArgs.color, { r: 255, g: 255, b: 255 });
  assert.equal(toleranceOnlyArgs.tolerance, 20);

  const colorAndToleranceArgs = parseArgs(['photo.jpg', '#00ff00', '25']);
  assert.equal(colorAndToleranceArgs.output, 'photo-transparent.png');
  assert.deepEqual(colorAndToleranceArgs.color, { r: 0, g: 255, b: 0 });
  assert.equal(colorAndToleranceArgs.tolerance, 25);

  const outputColorAndToleranceArgs = parseArgs(['photo.jpg', 'out.png', '#00ff00', '25']);
  assert.equal(outputColorAndToleranceArgs.output, 'out.png');
  assert.deepEqual(outputColorAndToleranceArgs.color, { r: 0, g: 255, b: 0 });
  assert.equal(outputColorAndToleranceArgs.tolerance, 25);

  const borderConnectedArgs = parseArgs(['photo.jpg', '--border-connected']);
  assert.equal(borderConnectedArgs.output, 'photo-transparent.png');
  assert.equal(borderConnectedArgs.borderConnected, true);

  const edgeOnlyArgs = parseArgs(['photo.jpg', 'out.png', '--edge-only']);
  assert.equal(edgeOnlyArgs.output, 'out.png');
  assert.equal(edgeOnlyArgs.borderConnected, true);

  await fs.rm(tempDir, { recursive: true, force: true });
  console.log('Smoke test passed.');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
