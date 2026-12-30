import type { Landmark } from './knn';

// Standard MediaPipe 21-point hand skeleton connections
export const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20], // Pinky & palm
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

export function drawMirroredHandFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  landmarksList: Landmark[][],
  isDark: boolean,
): void {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Draw mirrored webcam feed
  ctx.translate(width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, width, height);

  const lineColor = isDark ? 'rgba(45, 212, 191, 0.92)' : 'rgba(13, 148, 136, 0.94)';
  const jointFill = isDark ? '#0f172a' : '#ffffff';
  const tipFill = isDark ? '#2dd4bf' : '#0d9488';

  for (const landmarks of landmarksList) {
    // Draw bones
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = Math.max(2.5, width / 220);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [start, end] of HAND_CONNECTIONS) {
      const p1 = landmarks[start];
      const p2 = landmarks[end];
      if (!p1 || !p2) continue;
      ctx.moveTo(p1.x * width, p1.y * height);
      ctx.lineTo(p2.x * width, p2.y * height);
    }
    ctx.stroke();

    // Draw joints
    const radius = Math.max(3.5, width / 160);
    for (let i = 0; i < landmarks.length; i++) {
      const p = landmarks[i];
      const isTip = FINGERTIP_INDICES.has(i);
      const isWrist = i === 0;
      const r = isTip ? radius * 1.28 : isWrist ? radius * 1.35 : radius;

      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, r, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? tipFill : jointFill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = lineColor;
      ctx.stroke();
    }
  }

  ctx.restore();
}
