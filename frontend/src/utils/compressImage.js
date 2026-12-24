import Compressor from 'compressorjs';

const runCompressor = (file, options) =>
  new Promise((resolve, reject) => {
    new Compressor(file, {
      ...options,
      success: (result) => resolve(result),
      error: (err) => reject(err),
    });
  });

/**
 * Compress image using compressorjs until size <= maxSizeKB (default 300KB).
 */
export async function compressImageToMaxSize(file, maxSizeKB = 300) {
  const maxBytes = maxSizeKB * 1024;
  let quality = 0.75;
  let maxDim = 1024;

  let result = await runCompressor(file, {
    quality,
    maxWidth: maxDim,
    maxHeight: maxDim,
    mimeType: 'image/jpeg',
    convertSize: 0,
  });

  // Step down quality/dimensions if still above maxBytes
  while (result.size > maxBytes && quality > 0.25) {
    quality = Number((quality - 0.15).toFixed(2));
    maxDim = Math.max(640, maxDim - 160);
    result = await runCompressor(result, {
      quality,
      maxWidth: maxDim,
      maxHeight: maxDim,
      mimeType: 'image/jpeg',
      convertSize: 0,
    });
  }

  return result;
}
