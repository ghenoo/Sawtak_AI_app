export interface Landmark {
  x: number;
  y: number;
  z: number;
}

export interface TrainingSample {
  id: string;
  label: string;
  features: number[];
  source?: 'pretrained' | 'user';
}

export interface CandidateScore {
  label: string;
  score: number;
}

export interface PredictionResult {
  label: string;
  confidence: number;
  distance: number;
  candidates: CandidateScore[];
}

export const FEATURE_DIM = 63;

/**
 * Translates all 21 landmarks relative to the wrist (index 0) and scales
 * uniformly by palm size (wrist -> middle MCP index 9, fallback to max norm).
 */
export function normalizeLandmarks(landmarks: Landmark[]): number[] {
  if (landmarks.length !== 21) return [];
  const wrist = landmarks[0];
  const shifted = landmarks.map((p) => ({
    x: p.x - wrist.x,
    y: p.y - wrist.y,
    z: p.z - wrist.z,
  }));

  const ref = shifted[9];
  let scale = Math.hypot(ref.x, ref.y, ref.z);
  if (scale < 1e-5) {
    scale = shifted.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y, p.z)), 1);
  }
  if (scale < 1e-5) scale = 1;

  const out: number[] = [];
  for (const p of shifted) {
    out.push(
      Number((p.x / scale).toFixed(5)),
      Number((p.y / scale).toFixed(5)),
      Number((p.z / scale).toFixed(5)),
    );
  }
  return out;
}

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

/**
 * Distance-weighted KNN classifier (default k=5) over normalized 63-dim features.
 */
export function classifyKNN(
  query: number[],
  samples: TrainingSample[],
  k = 5,
): PredictionResult | null {
  if (query.length !== FEATURE_DIM || samples.length === 0) return null;

  const scored = samples
    .filter((s) => s.features.length === FEATURE_DIM)
    .map((s) => ({
      label: s.label,
      distance: euclideanDistance(query, s.features),
    }))
    .sort((a, b) => a.distance - b.distance);

  if (scored.length === 0) return null;

  const neighbors = scored.slice(0, Math.min(k, scored.length));
  const voteMap = new Map<string, { weight: number; distSum: number; count: number }>();
  let totalWeight = 0;

  for (const n of neighbors) {
    const weight = 1 / (n.distance + 0.05);
    totalWeight += weight;
    const prev = voteMap.get(n.label) ?? { weight: 0, distSum: 0, count: 0 };
    prev.weight += weight;
    prev.distSum += n.distance;
    prev.count += 1;
    voteMap.set(n.label, prev);
  }

  const ranked = Array.from(voteMap.entries())
    .map(([label, stats]) => ({
      label,
      voteShare: stats.weight / totalWeight,
      avgDist: stats.distSum / stats.count,
    }))
    .sort((a, b) => b.voteShare - a.voteShare);

  const winner = ranked[0];
  // Combine vote consensus with proximity so unrelated poses stay low confidence
  const proximity = Math.exp(-winner.avgDist * 0.42);
  const confidence = Math.max(0, Math.min(1, winner.voteShare * (0.45 + 0.55 * proximity)));

  return {
    label: winner.label,
    confidence,
    distance: winner.avgDist,
    candidates: ranked.slice(0, 3).map((r) => ({
      label: r.label,
      score: Math.max(0, Math.min(1, r.voteShare * (0.45 + 0.55 * Math.exp(-r.avgDist * 0.42)))),
    })),
  };
}

export interface DatasetEnvelope {
  version: number;
  name: string;
  updatedAt: string;
  samples: TrainingSample[];
}

export function exportDatasetJson(samples: TrainingSample[]): string {
  const payload: DatasetEnvelope = {
    version: 1,
    name: 'Sawtak ArSL KNN Dataset',
    updatedAt: new Date().toISOString(),
    samples: samples.map((s) => ({
      id: s.id,
      label: s.label,
      features: s.features,
      source: s.source ?? 'user',
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseDatasetJson(raw: string): TrainingSample[] {
  const parsed: unknown = JSON.parse(raw);
  const list = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { samples?: unknown }).samples)
      ? (parsed as { samples: unknown[] }).samples
      : null;

  if (!list) throw new Error('Invalid dataset format: missing samples array');

  const valid: TrainingSample[] = [];
  list.forEach((item, idx) => {
    if (typeof item !== 'object' || item === null) return;
    const obj = item as Partial<TrainingSample>;
    if (typeof obj.label !== 'string' || !obj.label.trim()) return;
    if (!Array.isArray(obj.features) || obj.features.length !== FEATURE_DIM) return;
    const nums = obj.features.map((v) => Number(v));
    if (!nums.every((n) => Number.isFinite(n))) return;
    valid.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id : `imp-${Date.now()}-${idx}`,
      label: obj.label.trim(),
      features: nums,
      source: obj.source === 'pretrained' ? 'pretrained' : 'user',
    });
  });

  if (valid.length === 0) throw new Error('No valid 63-feature samples found');
  return valid;
}
