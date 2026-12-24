import QRCode from "qrcode";

import { encryptData } from "@/support/dataTransfer";

import type { DataFormat } from "./gameData";
import { getGameData } from "./gameData";

const toImage = async (data: DataFormat): Promise<string> =>
  QRCode.toDataURL([{ data: await encryptData(data), mode: "byte" }], {
    type: "image/png"
  });

export const exportImageData = async (): Promise<string> => {
  const data = await getGameData();
  try {
    return await toImage(data);
  } catch (error) {
    if (!data.ld.b) throw error;
    // Too many moves to fit in a QR code. The board itself is exported as well,
    // without the moves only the hints for the current attempt are lost.
    return toImage({ ...data, ld: { ...data.ld, m: [] } });
  }
};
