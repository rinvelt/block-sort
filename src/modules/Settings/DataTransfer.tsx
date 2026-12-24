import { useState, useTransition } from "react";
import clsx from "clsx";
import QRCode from "qrcode";

import { TransparentButton } from "@/ui/TransparentButton/TransparentButton";

import { version } from "@/../package.json";
import { encryptData } from "@/support/dataTransfer";
import { useWakeLock } from "@/support/useWakeLock";

import { getGameData } from "./gameData";
import { DATA_VALIDITY_TIME, importImageData } from "./importImageData";

const getEncryptedData = async (): Promise<string> => {
  const data = await getGameData();
  const binaryData = await encryptData(data);
  const url = await QRCode.toDataURL([{ data: binaryData, mode: "byte" }], {
    type: "image/png"
  });
  return url;
};

const DataTransfer: React.FC = () => {
  const [importErrors, setImportErrors] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const { requestWakeLock, releaseWakeLock } = useWakeLock();

  const [isPending, startTransition] = useTransition();
  const [encryptedData, setEncryptedDataPromise] = useState<string | null>(
    null
  );

  const handleData = () =>
    startTransition(async () => {
      try {
        const data = await getEncryptedData();
        setEncryptedDataPromise(data);
      } catch (ignoreError) {
        setImportErrors("Could not pack data");
        releaseWakeLock();
      }
    });

  const supportsEncryption =
    window.crypto !== undefined && window.TextEncoder && window.crypto.subtle;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-bold">Transfer game data</h2>
      {supportsEncryption ? (
        <>
          {!isPending && encryptedData === null && (
            <>
              <p className="text-sm">
                You can transfer your game data to another instance of the game
                through an image. The export is valid for{" "}
                <strong>{DATA_VALIDITY_TIME} minutes</strong>, and needs to be
                imported into the same version ({version}) of the game.
              </p>
              <p className="text-sm">This is not meant to act as a backup.</p>
              <TransparentButton
                onClick={() => {
                  handleData();
                  requestWakeLock();
                }}
              >
                Export game data
              </TransparentButton>
            </>
          )}
          {isPending && <p>Packing data...</p>}
          {encryptedData && <ExportData data={encryptedData} />}

          {importErrors && (
            <p className="text-sm font-bold text-red-600">{importErrors}</p>
          )}
          {importSuccess !== null && (
            <p className="text-sm font-bold text-green-900">
              Data successfully imported. {importSuccess}
            </p>
          )}
          <label
            htmlFor="dropzone-file"
            className={clsx(
              "inline-block rounded-full border border-black p-2 shadow-md",
              "text-black",
              "transition-transform active:scale-90",
              "px-4 text-center text-sm"
            )}
          >
            <p>Import game data</p>
            <input
              id="dropzone-file"
              type="file"
              accept="image/*"
              key={fileInputKey}
              className="hidden"
              onChange={async (event) => {
                setImportSuccess(null);

                const file = event.target.files?.[0];
                if (file) {
                  const { success, message } = await importImageData(file);
                  setImportSuccess(success ? message : null);
                  setImportErrors(success ? null : message);
                } else {
                  setImportErrors("No file selected");
                }
                setFileInputKey((v) => (v + 1) % 5);
              }}
            />
          </label>
        </>
      ) : (
        <p className="text-sm font-bold text-red-600">
          Your browser does not support encryption, data transfer is disabled
        </p>
      )}
    </div>
  );
};

const ExportData: React.FC<{
  data: string;
}> = ({ data }) => {
  return (
    <div className="flex flex-col items-center">
      <img
        src={data}
        width={200}
        height={200}
        className="[-webkit-touch-callout:default]"
      ></img>
      <p className="pt-2 text-sm">
        This image contains all your game data. <strong>Long press</strong> to
        download it and upload it to your new game instance (on another device
        or this one). The image will be valid for{" "}
        <strong>{DATA_VALIDITY_TIME} minutes</strong>.
      </p>
    </div>
  );
};

export default DataTransfer;
