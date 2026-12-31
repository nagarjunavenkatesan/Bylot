const MAX_DIMENSION_PX = 1400;
const SKIP_COMPRESSION_BYTES = 180 * 1024; // Leave already-small images untouched
const WEBP_QUALITY = 0.82;
const JPEG_QUALITY = 0.84;

function loadImageElement(file) {
    return new Promise((resolve, reject) => {
        if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
            reject(new Error('Image API unavailable'));
            return;
        }
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(objectUrl);
            resolve({ source: img, width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, cleanup: () => {} });
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('Unable to decode image'));
        };
        img.src = objectUrl;
    });
}

async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
        try {
            const bitmap = await createImageBitmap(file);
            return {
                source: bitmap,
                width: bitmap.width,
                height: bitmap.height,
                cleanup: () => {
                    if (typeof bitmap.close === 'function') bitmap.close();
                },
            };
        } catch {
            // Fall through to HTMLImageElement decoder
        }
    }
    return loadImageElement(file);
}

function canvasToBlob(canvas, mimeType, quality) {
    return new Promise((resolve) => {
        if (typeof canvas.toBlob !== 'function') {
            resolve(null);
            return;
        }
        canvas.toBlob((blob) => resolve(blob || null), mimeType, quality);
    });
}

function replaceExtension(filename, newExt) {
    const clean = typeof filename === 'string' && filename.trim() ? filename.trim() : 'product';
    const base = clean.replace(/\.[^.]+$/, '');
    return `${base || 'product'}.${newExt}`;
}

/**
 * Downscales and compresses camera photos in-browser before multipart upload
 * so mobile listings complete in under a second instead of hitting upload timeouts.
 */
export async function optimizeProductImage(file) {
    if (!file || typeof document === 'undefined' || typeof File === 'undefined') {
        return { file, optimized: false };
    }
    if (file.type && !file.type.startsWith('image/')) {
        return { file, optimized: false };
    }
    if (file.size > 0 && file.size <= SKIP_COMPRESSION_BYTES && file.type === 'image/webp') {
        return { file, optimized: false };
    }

    let decoded = null;
    try {
        decoded = await decodeImage(file);
        const { source, width, height } = decoded;
        if (!width || !height) {
            return { file, optimized: false };
        }

        const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(width, height));
        if (scale === 1 && file.size <= SKIP_COMPRESSION_BYTES) {
            return { file, optimized: false };
        }

        const targetWidth = Math.max(1, Math.round(width * scale));
        const targetHeight = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            return { file, optimized: false };
        }

        ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

        let blob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY);
        let ext = 'webp';

        if (!blob || blob.type !== 'image/webp') {
            blob = await canvasToBlob(canvas, 'image/jpeg', JPEG_QUALITY);
            ext = 'jpg';
        }

        if (!blob) {
            return { file, optimized: false };
        }

        // Only keep re-encoded output if it shrinks the payload or downscales oversized photos
        if (blob.size >= file.size && scale === 1 && file.size <= 2 * 1024 * 1024) {
            return { file, optimized: false };
        }

        const optimizedFile = new File([blob], replaceExtension(file.name, ext), {
            type: blob.type || (ext === 'webp' ? 'image/webp' : 'image/jpeg'),
            lastModified: Date.now(),
        });

        return { file: optimizedFile, optimized: true };
    } catch {
        return { file, optimized: false };
    } finally {
        if (decoded) {
            decoded.cleanup();
        }
    }
}
