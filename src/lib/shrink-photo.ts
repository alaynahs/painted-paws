// Phone photos are often 4-6k pixels and several MB. Site photos never show
// bigger than about 1,000px, so new uploads are saved as a 2,000px JPEG,
// which still looks sharp on any screen and is a fraction of the size.
// If anything goes wrong (an unusual format, or the image library isn't
// available), the original file is uploaded unchanged.
const MAX_EDGE = 2000;

export interface PhotoUpload {
  body: File | Buffer;
  contentType: string;
  fileName: string;
}

export async function shrinkPhoto(file: File): Promise<PhotoUpload> {
  const original: PhotoUpload = {
    body: file,
    contentType: file.type,
    fileName: file.name,
  };
  try {
    const { default: sharp } = await import("sharp");
    const input = Buffer.from(await file.arrayBuffer());
    const meta = await sharp(input).metadata();
    const longEdge = Math.max(meta.width ?? 0, meta.height ?? 0);
    // Already small and light: leave it alone.
    if (longEdge <= MAX_EDGE && file.size <= 800 * 1024) return original;

    const output = await sharp(input)
      .rotate() // apply the phone's orientation before stripping metadata
      .resize({
        width: MAX_EDGE,
        height: MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    if (output.length >= file.size) return original;

    return {
      body: output,
      contentType: "image/jpeg",
      fileName: file.name.replace(/\.[^.]+$/, "") + ".jpg",
    };
  } catch {
    return original;
  }
}
