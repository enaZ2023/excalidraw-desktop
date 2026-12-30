import { CaptureUpdateAction, convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { BinaryFileData, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import { prepareImage } from "../agent/scene/images";
import { readFileBytes } from "../ipc/commands";

export async function insertGif(
  api: ExcalidrawImperativeAPI,
  path: string,
  current: () => boolean,
) {
  if (api.getAppState().viewModeEnabled) throw Error("Cannot insert a GIF in view mode.");
  const { base64 } = await readFileBytes(path);
  const img = await prepareImage({ data: base64, mimeType: "image/gif" });
  if (!current()) return;
  const s = api.getAppState();
  if (s.viewModeEnabled) return;
  if (!img.natural?.width || !img.natural.height) throw Error("Invalid GIF size");
  const z = s.zoom.value;
  const scale = Math.min(
    1,
    (s.width * 0.8) / z / img.natural.width,
    (s.height * 0.8) / z / img.natural.height,
  );
  const width = img.natural.width * scale,
    height = img.natural.height * scale;
  const x = (s.width / z - width) / 2 - s.scrollX,
    y = (s.height / z - height) / 2 - s.scrollY;
  const [el] = convertToExcalidrawElements([
    { type: "image", fileId: img.fileId, x, y, width, height } as ExcalidrawElementSkeleton,
  ]);
  if (!el || el.type !== "image") throw Error("Cannot create GIF image");
  api.addFiles([
    {
      id: img.fileId,
      dataURL: img.dataURL,
      mimeType: img.mimeType,
      created: Date.now(),
    } as BinaryFileData,
  ]);
  api.updateScene({
    elements: [...api.getSceneElementsIncludingDeleted(), { ...el, status: "saved" as const }],
    appState: { selectedElementIds: { [el.id]: true } },
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}
