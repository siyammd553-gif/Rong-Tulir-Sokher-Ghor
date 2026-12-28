function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('ছবিটি পড়া যায়নি। অন্য একটি ছবি চেষ্টা করুন।'));
    };
    image.src = url;
  });
}

export async function compressImage(file, { maxWidth = 1600, maxHeight = 1600, quality = 0.82, maxBytes = 4 * 1024 * 1024 } = {}) {
  if (!(file instanceof File)) return file;
  if (!file.type.startsWith('image/')) {
    throw new Error('শুধু ছবি (JPG, PNG, WEBP) আপলোড করা যাবে।');
  }
  if (file.size > 18 * 1024 * 1024) {
    throw new Error('ছবির আকার অনেক বড়। সর্বোচ্চ ১৮ মেগাবাইটের ছবি দিন।');
  }
  if (file.type === 'image/gif') {
    if (file.size > maxBytes) throw new Error('GIF ছবির আকার সর্বোচ্চ ৪ মেগাবাইট হতে পারে।');
    return file;
  }

  const image = await loadImageElement(file);
  const ratio = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const width = Math.max(1, Math.round(image.naturalWidth * ratio));
  const height = Math.max(1, Math.round(image.naturalHeight * ratio));

  const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
  if (keepAlpha && ratio >= 1 && file.size <= maxBytes) return file;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return file;
  if (!keepAlpha) {
    context.fillStyle = '#fffdf9';
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(image, 0, 0, width, height);

  const outputType = file.type === 'image/png' ? 'image/png' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  const outputExt = outputType === 'image/png' ? 'png' : outputType === 'image/webp' ? 'webp' : 'jpg';
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, outputType, quality));
  if (!blob) return file;
  if (blob.size > maxBytes) {
    throw new Error('ছবিটি ছোট করার পরেও অনেক বড়। ছোট আকারের ছবি চেষ্টা করুন।');
  }

  const baseName = (file.name || 'image').replace(/\.[^.]+$/, '');
  return new File([blob], `${baseName}.${outputExt}`, { type: outputType, lastModified: Date.now() });
}
