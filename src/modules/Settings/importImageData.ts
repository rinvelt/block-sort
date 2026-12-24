import jsQR from "jsqr-es6";

import { version } from "@/../package.json";
import { decryptData } from "@/support/dataTransfer";

import type { DataFormat } from "./gameData";
import { setGameData } from "./gameData";
import { isValidGameData } from "./validateGameData";

export const DATA_VALIDITY_TIME = 10; // minutes

/**
 * Larger images are scaled down before looking for the QR code, a huge image
 * would freeze the game
 */
const MAX_IMAGE_SIZE = 4096;

export const importImageData = async (
  file: File
): Promise<{ success: boolean; message: string }> =>
  new Promise((resolve) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ success: false, message: "Could not read image" });
    };
    const readImage = async () => {
      URL.revokeObjectURL(url);
      // Create a canvas element
      const canvas = document.createElement("canvas");
      const scale = Math.min(
        1,
        MAX_IMAGE_SIZE / Math.max(image.width, image.height)
      );
      canvas.width = Math.max(1, Math.floor(image.width * scale));
      canvas.height = Math.max(1, Math.floor(image.height * scale));

      // Get the 2D drawing context
      const ctx = canvas.getContext("2d");
      if (ctx) {
        // Draw the image onto the canvas
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

        // Get the ImageData object
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, canvas.width, canvas.height);
        if (code) {
          try {
            const data = await decryptData<DataFormat>(
              new Uint8Array(code.binaryData)
            );

            const age = (new Date().getTime() - data.timestamp) / 60_000;

            if (data.version !== version) {
              return resolve({
                success: false,
                message: `Version mismatch: ${data.version} vs. ${version}`
              });
            }
            if (
              !(age >= 0) || // also when the timestamp is not a number
              data.time !== data.timestamp ||
              !isValidGameData(data)
            ) {
              return resolve({
                success: false,
                message: "Data is invalid"
              });
            }
            if (age > DATA_VALIDITY_TIME) {
              return resolve({
                success: false,
                message:
                  Math.ceil(age) > 90
                    ? `Data is too old: ${Math.floor(age / 60)} hours`
                    : `Data is too old: ${Math.ceil(age)} minutes`
              });
            }
            const importLevel = data.l;
            if (
              confirm(
                `You are about to import data\nat level ${importLevel + 1}. Continue?`
              )
            ) {
              const { levelRestarted } = await setGameData(data);
              return resolve({
                success: true,
                message: levelRestarted
                  ? `Level ${importLevel + 1} starts from the beginning.`
                  : ""
              });
            }
            return resolve({ success: false, message: "Import canceled" });
          } catch (ignoreError) {
            return resolve({
              success: false,
              message: "Could not unpack data"
            });
          }
        } else {
          return resolve({ success: false, message: "Could not read QR code" });
        }
      } else {
        return resolve({
          success: false,
          message: "Could not load image data"
        });
      }
    };
    image.onload = () => {
      readImage().catch(() =>
        resolve({ success: false, message: "Could not load image data" })
      );
    };
    image.src = url;
  });
