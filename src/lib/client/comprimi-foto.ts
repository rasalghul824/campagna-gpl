/**
 * Riduce la foto nel telefono prima dell'invio: lato lungo massimo 1600 px,
 * JPEG. Una foto da 4 MB diventa circa 300 KB: invio veloce anche con poco
 * segnale, e niente dati inutili mandati in giro.
 */
const LIMITE_BYTE = 900 * 1024;
const TENTATIVI = [
  { lato: 1600, qualita: 0.82 },
  { lato: 1400, qualita: 0.7 },
  { lato: 1200, qualita: 0.6 },
];

export async function comprimiFoto(file: File): Promise<Blob> {
  const immagine = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    for (const { lato, qualita } of TENTATIVI) {
      const scala = Math.min(1, lato / Math.max(immagine.width, immagine.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(immagine.width * scala);
      canvas.height = Math.round(immagine.height * scala);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Impossibile elaborare la foto");
      ctx.drawImage(immagine, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", qualita));
      if (blob && blob.size <= LIMITE_BYTE) return blob;
    }
    throw new Error("Foto troppo pesante anche dopo la riduzione");
  } finally {
    immagine.close();
  }
}
