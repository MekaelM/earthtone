// Finds hands in pictures, away from the page, so the globe never waits for it. Pictures are read and forgotten.
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
let finder;
onmessage = async ({ data }) => {
  if (data.folder) {
    try {
      const files = await FilesetResolver.forVisionTasks(data.folder);
      const options = (delegate) => ({ baseOptions: { modelAssetPath: `${data.folder}/hand_landmarker.task`, delegate }, runningMode: 'VIDEO', numHands: 2, minTrackingConfidence: 0.4 });
      finder = await HandLandmarker.createFromOptions(files, options('GPU')).catch(() => HandLandmarker.createFromOptions(files, options('CPU')));
      postMessage({ ready: true });
    } catch (err) { postMessage({ error: String(err) }); }
    return;
  }
  let hands = [];
  try { hands = finder.detectForVideo(data.picture, data.at).landmarks; } finally { data.picture.close(); postMessage({ hands, at: data.at }); }
};
