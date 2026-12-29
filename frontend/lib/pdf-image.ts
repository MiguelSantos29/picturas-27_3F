// A PDF only takes JPEG and PNG. The name of a file does not say what is inside it.
const starts = (bytes: Uint8Array, signature: number[]) => signature.every((value, i) => bytes[i] === value);

export function pdfImageKind(bytes: Uint8Array): "jpeg" | "png" | "other" {
  if (starts(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47])) return "png";
  return "other";
}

/** Any image that the browser can show, such as a WebP, as PNG. */
export async function toPng(image: Blob): Promise<ArrayBuffer> {
  const bitmap = await createImageBitmap(image);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!png) throw new Error("The image cannot be converted to PNG");
  return png.arrayBuffer();
}
