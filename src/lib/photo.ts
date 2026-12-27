const load = (source: Blob) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(source);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Este arquivo não é uma imagem que o navegador consiga abrir."));
    };
    image.src = url;
  });

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Não foi possível preparar a foto."))), type, 0.88));

async function resized(source: Blob, longest: number, type: string) {
  const image = await load(source);
  const scale = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return encode(canvas, type);
}

/** Recorta a sobra transparente e centraliza a garrafa em um quadro 3:5, para todas ficarem do mesmo tamanho. */
async function framed(source: Blob) {
  const image = await load(source);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let left = canvas.width, top = canvas.height, right = -1, bottom = -1;
  for (let y = 0; y < canvas.height; y += 1)
    for (let x = 0; x < canvas.width; x += 1)
      if (data[(y * canvas.width + x) * 4 + 3] > 32) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  if (right < left) throw new Error("Nenhuma garrafa encontrada na foto.");
  const width = right - left + 1, height = bottom - top + 1;
  const output = document.createElement("canvas");
  output.width = 600;
  output.height = 1000;
  const scale = Math.min(540 / width, 940 / height);
  output.getContext("2d")!.drawImage(canvas, left, top, width, height, (600 - width * scale) / 2, (1000 - height * scale) / 2, width * scale, height * scale);
  // Navegadores sem suporte a WebP devolvem PNG, que também mantém a transparência.
  return encode(output, "image/webp");
}

/** Remove o fundo no próprio navegador. Se não der, devolve a foto original reduzida. */
export async function prepareBottlePhoto(source: Blob): Promise<{ photo: Blob; cutout: boolean }> {
  const small = await resized(source, 1280, "image/jpeg");
  try {
    const { removeBackground } = await import("@imgly/background-removal");
    const result = await removeBackground(small, { model: "isnet_quint8", output: { format: "image/png", quality: 1 } });
    return { photo: await framed(result), cutout: true };
  } catch (error) {
    console.error(error);
    return { photo: await resized(source, 1000, "image/jpeg"), cutout: false };
  }
}
